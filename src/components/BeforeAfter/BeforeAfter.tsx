import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { loadSprites } from '../../assets/sprites';
import { COSMETICS } from '../../data/cosmetics';
import { S } from '../../data/strings';
import { Compositor, type SpriteMap } from '../../engine/compositor';
import { useFaceImages } from '../../hooks/useFaceImages';
import type { AppliedLayer } from '../../types/cosmetic';
import type { Face } from '../../types/face';
import '../FaceStage/FaceStage.css';
import './BeforeAfter.css';

interface Props {
  face: Face;
  layers: AppliedLayer[];
  bg: string;
}

interface Drag {
  id: number;
  x: number;
  y: number;
  startValue: number;
  axis: 'pending' | 'horizontal' | 'vertical';
}

const SWEEP_MS = 1800;
const ease = (n: number) => (1 - Math.cos(Math.PI * n)) / 2;

export function BeforeAfter({ face, layers, bg }: Props) {
  const images = useFaceImages(face);
  const [sprites, setSprites] = useState<SpriteMap | null>(null);
  useEffect(() => {
    let active = true;
    void loadSprites().then((loaded) => { if (active) setSprites(loaded); });
    return () => { active = false; };
  }, []);
  const compositor = useMemo(
    () => images && sprites ? new Compositor(face, images, COSMETICS, sprites, false) : null,
    [face, images, sprites],
  );

  const frame = useRef<HTMLDivElement>(null);
  const handle = useRef<HTMLDivElement>(null);
  const before = useRef<HTMLCanvasElement>(null);
  const after = useRef<HTMLCanvasElement>(null);
  const position = useRef(50);
  const raf = useRef<number | null>(null);
  const drag = useRef<Drag | null>(null);

  const setPosition = useCallback((value: number) => {
    const el = frame.current;
    if (!el) return;
    const next = Math.max(0, Math.min(100, value));
    const rounded = String(Math.round(next));
    position.current = next;
    el.style.setProperty('--ba', `${next}%`);
    el.dataset.baPos = rounded;
    el.toggleAttribute('data-hide-before', next < 15);
    el.toggleAttribute('data-hide-after', next > 85);
    handle.current?.setAttribute('aria-valuenow', rounded);
  }, []);

  const cancelSweep = useCallback(() => {
    if (raf.current === null) return;
    window.cancelAnimationFrame(raf.current);
    raf.current = null;
  }, []);

  useLayoutEffect(() => {
    if (!compositor) return;
    const beforeContext = before.current?.getContext('2d');
    const afterContext = after.current?.getContext('2d');
    if (!beforeContext || !afterContext) return;
    beforeContext.clearRect(0, 0, 512, 512);
    beforeContext.drawImage(compositor.render('smile', []), 0, 0);
    afterContext.clearRect(0, 0, 512, 512);
    afterContext.drawImage(compositor.render('smile', layers), 0, 0);
  }, [compositor, layers]);

  useLayoutEffect(() => {
    if (!compositor) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    setPosition(reduced ? 50 : 100);
    if (reduced) return;
    const start = performance.now();
    const step = (now: number) => {
      const progress = Math.max(0, Math.min(1, (now - start) / SWEEP_MS));
      setPosition(progress < 0.5 ? 100 * (1 - ease(progress * 2)) : 50 * ease(progress * 2 - 1));
      raf.current = progress < 1 ? window.requestAnimationFrame(step) : null;
    };
    raf.current = window.requestAnimationFrame(step);
    window.addEventListener('keydown', cancelSweep);
    return () => {
      cancelSweep();
      window.removeEventListener('keydown', cancelSweep);
    };
  }, [compositor, cancelSweep, setPosition]);

  const followPointer = (e: PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    setPosition((e.clientX - rect.left) / rect.width * 100);
  };

  const startDrag = (e: PointerEvent<HTMLDivElement>) => {
    if (drag.current || e.button !== 0) return;
    cancelSweep();
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      startValue: position.current,
      axis: e.pointerType === 'touch' ? 'pending' : 'horizontal',
    };
    followPointer(e);
  };

  const moveDrag = (e: PointerEvent<HTMLDivElement>) => {
    const current = drag.current;
    if (!current || e.pointerId !== current.id) return;
    if (current.axis === 'pending') {
      const dx = Math.abs(e.clientX - current.x);
      const dy = Math.abs(e.clientY - current.y);
      if (Math.max(dx, dy) < 6) return;
      current.axis = dx > dy ? 'horizontal' : 'vertical';
      if (current.axis === 'vertical') setPosition(current.startValue);
    }
    if (current.axis === 'horizontal') followPointer(e);
  };

  const endDrag = (e: PointerEvent<HTMLDivElement>) => {
    const current = drag.current;
    if (!current || e.pointerId !== current.id) return;
    if (e.type !== 'pointerup' && current.axis === 'pending') setPosition(current.startValue);
    drag.current = null;
  };

  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const value = Math.round(position.current);
    let next: number;
    switch (e.key) {
      case 'ArrowLeft': next = value - 5; break;
      case 'ArrowRight': next = value + 5; break;
      case 'Home': next = 0; break;
      case 'End': next = 100; break;
      default: return;
    }
    e.preventDefault();
    cancelSweep();
    setPosition(next);
  };

  return (
    <div className="before-after">
      {compositor ? (
        <div
          ref={frame}
          className="face-stage__frame before-after__frame"
          data-bg={bg}
          onPointerDown={startDrag}
          onPointerMove={moveDrag}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          onLostPointerCapture={endDrag}
        >
          <canvas ref={after} className="before-after__after pixelated" width={512} height={512} aria-hidden="true" />
          <canvas ref={before} className="before-after__before pixelated" width={512} height={512} aria-hidden="true" />
          <span className="before-after__label before-after__label--before">{S.before}</span>
          <span className="before-after__label before-after__label--after">{S.after}</span>
          <div className="before-after__divider" aria-hidden="true" />
          <div
            ref={handle}
            className="before-after__handle"
            role="slider"
            tabIndex={0}
            aria-label={S.beforeAfter}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={50}
            onKeyDown={onKey}
          />
        </div>
      ) : <p role="status">{S.loading}</p>}
      <p className="before-after__help">{S.beforeAfterHelp}</p>
    </div>
  );
}
