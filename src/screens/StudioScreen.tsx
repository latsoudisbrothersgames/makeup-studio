import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { playSound } from '../audio/soundManager';
import { ActionBar } from '../components/ActionBar/ActionBar';
import { CosmeticsPanel, defaultSelection, paletteFor, type PanelSelection } from '../components/CosmeticsPanel/CosmeticsPanel';
import { ConfirmDialog } from '../components/Dialog/Dialog';
import { DragGhost } from '../components/DragGhost/DragGhost';
import { FaceStage, type FaceStageHandle } from '../components/FaceStage/FaceStage';
import { SaveDialog } from '../components/SaveDialog/SaveDialog';
import { PhotoDialog } from '../components/PhotoDialog/PhotoDialog';
import { StoryDialog } from '../components/StoryDialog/StoryDialog';
import { Button } from '../components/Button/Button';
import { renderPhoto, type PhotoBg, type ShareResult } from '../engine/exportImage';
import { makeCanvas, ctx2d } from '../engine/canvas';
import { Toast } from '../components/Toast/Toast';
import { Catwalk } from '../components/Catwalk/Catwalk';
import { COSMETICS } from '../data/cosmetics';
import { faceById } from '../data/faces';
import { S } from '../data/strings';
import { fillName, storyById, type Story, type StoryIdea } from '../data/stories';
import { lockedMessage } from '../data/shop';
import { loadSprites } from '../assets/sprites';
import { FaceAnimator, type Particle } from '../engine/animator';
import { Compositor, type SpriteMap } from '../engine/compositor';
import { layerAt } from '../engine/layerAt';
import { decorateAccessory, isAccessorySlot } from '../data/accessories';
import { centroid } from '../engine/geometry';
import type { DropResolution } from '../engine/hitTest';
import { hairCentroid } from '../engine/hairMask';
import { getRegion } from '../engine/regions';
import { makeThumbnail } from '../engine/thumbnail';
import { installTestHook, testHooksEnabled } from '../dev/testHook';
import { useDragCosmetic, type DragPayload } from '../hooks/useDragCosmetic';
import { useFaceImages } from '../hooks/useFaceImages';
import { usePlayerStars } from '../hooks/usePlayerStars';
import { loadDraft, loadGallery, newProjectId, sanitizeName, saveDraft, saveProject } from '../storage/gallery';
import { useSession } from '../state/SessionContext';
import { initialStudioState, newLayerId, studioReducer } from '../state/studioReducer';
import type { AppliedLayer, CosmeticCategory } from '../types/cosmetic';
import { REGION_IDS, type Expression, type Pt, type RegionId } from '../types/face';
import type { Project } from '../types/project';
import '../styles/layout.css';
import './StudioScreen.css';

type DialogKind = 'none' | 'confirmClear' | 'save' | 'leave' | 'photo' | 'story';
type HintMood = 'idle' | 'good' | 'bad';
type StorySave = { kind: 'story'; story: string; sub: string };

export function StudioScreen() {
  const [params] = useSearchParams();
  const story = storyById(params.get('story'));
  const key = story && [story.id, params.get('face'), params.get('new'), params.get('project')].join('|');
  return <Studio key={key} params={params} story={story} />;
}

function Studio({ params, story }: { params: URLSearchParams; story?: Story }) {
  const nav = useNavigate();
  const session = useSession();
  const debug = params.has('debug');

  // Το πρόσωπο έρχεται από τη συνεδρία ή από το ?face= (για δοκιμές/επανάληψη).
  const face = useMemo(() => faceById(session.faceId ?? params.get('face')), [session.faceId, params]);
  useEffect(() => {
    if (!face) nav(story ? `/choose?mode=story&story=${story.id}` : '/choose', { replace: true });
    else if (!session.faceId) session.setFace(face.id);
    const m = params.get('model');
    if (m && !session.modelName) session.setModelName(sanitizeName(m));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [face]);

  const images = useFaceImages(face ?? null);
  const { locked } = usePlayerStars(session.modelName);
  const [sprites, setSprites] = useState<SpriteMap>({});
  useEffect(() => { void loadSprites().then(setSprites); }, []);
  const compositor = useMemo(
    () => (face && images ? new Compositor(face, images, COSMETICS, sprites) : null),
    [face, images, sprites],
  );

  const [state, dispatch] = useReducer(studioReducer, initialStudioState);
  const layersRef = useRef(state.layers);
  layersRef.current = state.layers;

  const [expr, setExpr] = useState<Expression>('neutral');
  const exprRef = useRef<Expression>('neutral');
  exprRef.current = expr;

  const stageRef = useRef<FaceStageHandle>(null);
  const overlayRef = useRef<{ hints: RegionId[]; glow: RegionId[]; marker?: Pt }>({ hints: [], glow: [] });
  const particlesRef = useRef<Particle[]>([]);
  const idleHint = story && face ? fillName(story.nudgeEl, face.nameEl) : S.hintIdle;
  const [hint, setHint] = useState<{ text: string; mood: HintMood }>({ text: idleHint, mood: 'idle' });
  const [dialog, setDialog] = useState<DialogKind>(() => story && params.get('new') === '1' && !params.has('project') ? 'story' : 'none');
  const closeDialog = useCallback(() => setDialog('none'), []);
  const closeStory = useCallback(() => {
    setHint({ text: idleHint, mood: 'idle' });
    closeDialog();
  }, [idleHint, closeDialog]);
  /** Πασαρέλα μετά από κάθε αποθήκευση. */
  const [catwalk, setCatwalk] = useState<{ caption: string; sub: string } | null>(null);
  const closeCatwalk = useCallback(() => setCatwalk(null), []);
  const [pendingNav, setPendingNav] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [sel, setSel] = useState<PanelSelection>(() => defaultSelection('lipstick', face ?? faceById('f1')!));
  const enabledRef = useRef(true);
  enabledRef.current = dialog === 'none';

  // ── Φόρτωση έργου / πρόχειρου ─────────────────────────────────────
  const loadedFor = useRef<string | null>(null);
  useEffect(() => {
    if (!face) return;
    const key = `${face.id}|${params.get('project') ?? ''}|${params.get('new') ?? ''}`;
    if (loadedFor.current === key) return;
    loadedFor.current = key;
    const pid = params.get('project');
    if (pid) {
      const p = loadGallery().find((x) => x.id === pid);
      if (p && p.faceId === face.id) {
        dispatch({ type: 'load', layers: p.layers });
        session.setProjectId(p.id);
        return;
      }
    }
    if (!params.has('new')) {
      const d = loadDraft();
      if (d && d.faceId === face.id) {
        dispatch({ type: 'load', layers: d.layers });
        session.setProjectId(d.projectId);
        return;
      }
    }
    if (story) session.setProjectId(null);
    dispatch({ type: 'load', layers: [] });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [face, params]);

  // Πρόχειρο: ό,τι αλλάζει σώζεται ώστε ένα reload να μη χάνει τη δουλειά.
  useEffect(() => {
    if (!face) return;
    const t = window.setTimeout(() => {
      saveDraft({ faceId: face.id, modelName: session.modelName, projectId: session.projectId, layers: state.layers });
    }, 250);
    return () => window.clearTimeout(t);
  }, [face, state.layers, session.modelName, session.projectId]);

  // ── Απόδοση ───────────────────────────────────────────────────────
  const drawOverlayNow = useCallback(() => {
    const st = stageRef.current;
    if (!st) return;
    const o = overlayRef.current;
    st.overlay(exprRef.current, {
      hints: debug ? REGION_IDS : o.hints,
      glow: o.glow,
      marker: o.marker,
      particles: particlesRef.current,
    });
  }, [debug]);

  useEffect(() => {
    stageRef.current?.render(expr, state.layers);
    drawOverlayNow();
  }, [compositor, expr, state.layers, drawOverlayNow]);

  const animator = useMemo(
    () =>
      new FaceAnimator({
        onExpression: (e) => setExpr(e),
        onFrame: (pulse, particles) => {
          particlesRef.current = particles;
          stageRef.current?.render(exprRef.current, layersRef.current, pulse);
          drawOverlayNow();
        },
      }),
    [drawOverlayNow],
  );
  useEffect(() => {
    animator.start();
    return () => animator.stop();
  }, [animator]);

  const pendingTimers = useRef(new Set<number>());
  const schedule = useCallback((delay: number, run: () => void) => {
    const timer = window.setTimeout(() => {
      pendingTimers.current.delete(timer);
      run();
    }, delay);
    pendingTimers.current.add(timer);
  }, []);
  useEffect(() => {
    const timers = pendingTimers.current;
    return () => {
      for (const timer of timers) window.clearTimeout(timer);
      timers.clear();
    };
  }, []);

  // ── Εφαρμογή καλλυντικού ──────────────────────────────────────────
  const applyLayer = useCallback((layer: AppliedLayer, anchor?: Pt) => {
    dispatch({ type: 'apply', layer });
    compositor?.prewarm(layer, ['neutral', 'blink', 'smile', 'wow'].filter((e) => e !== exprRef.current) as Expression[]);
    const def = COSMETICS[layer.category];
    animator.trigger(def.anim, anchor);
    playSound(def.anim === 'wow' ? 'wow' : 'pop');
    schedule(90, () => playSound('sparkle'));
    stageRef.current?.bounce();
  }, [animator, compositor, schedule]);

  const onDrop = useCallback((p: DragPayload, res: Extract<DropResolution, { ok: true }>) => {
    if (p.cosmetic.category === 'remover') {
      const target = face ? layerAt(face, exprRef.current, layersRef.current, res.anchor) : undefined;
      if (target) {
        dispatch({ type: 'remove', id: target.id });
        playSound('clear');
        stageRef.current?.bounce();
        setHint({ text: S.hintRemoved, mood: 'good' });
      } else {
        playSound('boing');
        setHint({ text: S.hintNothingToRemove, mood: 'bad' });
      }
      schedule(1600, () => setHint((h) => (h.text === S.hintRemoved || h.text === S.hintNothingToRemove ? { text: idleHint, mood: 'idle' } : h)));
      return;
    }
    if (p.cosmetic.category === 'sticker' && isAccessorySlot(res.regionIds[0])) {
      const deco = decorateAccessory(layersRef.current, res.regionIds[0], p.variant ?? 'heart', p.color, newLayerId());
      if (deco) { applyLayer(deco, res.anchor); setHint({ text: S.hintDone, mood: 'good' }); }
      else { playSound('boing'); setHint({ text: S.hintNoAccessory, mood: 'bad' }); }
      schedule(1400, () => setHint((h) => (h.mood === 'idle' || h.text === S.salonEmpty ? h : { text: idleHint, mood: 'idle' })));
      return;
    }
    const layer: AppliedLayer = {
      id: newLayerId(),
      category: p.cosmetic.category,
      color: p.color,
      variant: p.variant,
      regionIds: res.regionIds,
      at: p.cosmetic.target.kind === 'free' ? res.anchor : undefined,
      seed: Math.floor(Math.random() * 1e9),
    };
    applyLayer(layer, res.anchor);
    setHint({ text: S.hintDone, mood: 'good' });
    schedule(1400, () => setHint((h) => (h.text === S.hintDone ? { text: idleHint, mood: 'idle' } : h)));
  }, [applyLayer, face, idleHint, schedule]);

  const drag = useDragCosmetic({
    face: face ?? faceById('f1')!,
    stageRef,
    exprRef,
    enabledRef,
    onHover: (p, hints, res) => {
      overlayRef.current = { hints, glow: res && res.ok ? res.regionIds : [], marker: res && res.ok && res.regionIds.length === 0 ? res.anchor : undefined };
      drawOverlayNow();
      if (res === null) setHint({ text: p.cosmetic.hintEl, mood: 'idle' });
      else if (res.ok) setHint({ text: S.hintDropHere, mood: 'good' });
      else setHint({ text: p.cosmetic.hintEl, mood: 'idle' });
    },
    onDrop,
    onEnd: () => {
      overlayRef.current = { hints: [], glow: [] };
      drawOverlayNow();
      setHint((h) => (h.mood === 'good' ? h : { text: idleHint, mood: 'idle' }));
    },
  });

  // ── Φωτογραφία ────────────────────────────────────────────────────
  const renderPhotoFor = useCallback((bg: PhotoBg): HTMLCanvasElement => {
    const blank = makeCanvas(512, 512);
    if (!compositor || !face) return renderPhoto(blank, bg, '', '');
    // Το compositor.out είναι κοινός καμβάς → αντίγραφο πριν αποδοθεί ξανά το στάδιο.
    const src = compositor.render('smile', layersRef.current);
    const copy = makeCanvas(512, 512);
    ctx2d(copy).drawImage(src, 0, 0);
    stageRef.current?.render(exprRef.current, layersRef.current);
    const who = session.modelName ? `${face.nameEl} · ${session.modelName}` : face.nameEl;
    return renderPhoto(copy, bg, who, S.appTitle);
  }, [compositor, face, session.modelName]);

  const onPhotoDone = (r: ShareResult) => {
    if (r === 'shared') setToast(S.photoShared);
    else if (r === 'downloaded') setToast(S.photoDownloaded);
    else if (r === 'failed') setToast(S.photoFailed);
    if (r !== 'cancelled') setDialog('none');
  };

  // ── Ενέργειες ─────────────────────────────────────────────────────
  const doUndo = () => { dispatch({ type: 'undo' }); playSound('undo'); };
  const doClear = () => {
    dispatch({ type: 'clear' });
    playSound('clear');
    setDialog('none');
    setHint({ text: S.hintCleared, mood: 'good' });
  };

  const storySave = useMemo<StorySave | undefined>(() => story && face
    ? { kind: 'story', story: story.id, sub: fillName(story.endingEl, face.nameEl) }
    : undefined, [story, face]);
  const persist = useCallback((projectName: string, modelName: string, storyInfo?: StorySave): boolean => {
    if (!face || !compositor) return false;
    // Thumbnail πάντα με ουδέτερη έκφραση.
    const neutral = compositor.render('neutral', layersRef.current);
    const thumb = makeThumbnail(neutral);
    stageRef.current?.render(exprRef.current, layersRef.current);
    const existing = session.projectId ? loadGallery().find((p) => p.id === session.projectId) : undefined;
    // Μια εγγραφή ιστορίας που ξανασώζεται από το απλό στούντιο (π.χ. μετά το «Παιχνίδι») μένει ιστορία.
    const keptStory = existing?.kind === 'story' ? existing.story : undefined;
    const storyId = storyInfo?.story ?? keptStory;
    const now = new Date().toISOString();
    const project: Project = {
      v: 1,
      id: existing?.id ?? newProjectId(),
      faceId: face.id,
      projectName,
      modelName,
      layers: layersRef.current,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
      thumb,
      kind: storyInfo?.kind ?? (existing?.kind === 'story' ? 'story' : 'studio'),
      ...(storyId !== undefined && { story: storyId }),
    };
    const r = saveProject(project);
    if (r === 'full') { setToast(S.galleryFull); return false; }
    if (r === 'unavailable') { setToast(S.storageUnavailable); return false; }
    session.setProjectId(project.id);
    session.setModelName(modelName);
    dispatch({ type: 'markSaved' });
    playSound('save');
    setToast(r === 'ok-no-thumb' ? S.savedNoThumb : S.saved);
    setCatwalk({
      caption: storyInfo ? face.nameEl : modelName || face.nameEl,
      sub: storyInfo?.sub ?? projectName,
    });
    return true;
  }, [face, compositor, session]);

  const onSaveClick = () => {
    if (session.projectId) {
      const existing = loadGallery().find((p) => p.id === session.projectId);
      if (existing) { persist(existing.projectName, session.modelName, storySave); return; }
    }
    setDialog('save');
  };

  const guardedNav = (to: string) => {
    if (state.dirty && state.layers.length > 0) {
      setPendingNav(to);
      setDialog('leave');
    } else {
      nav(to);
    }
  };

  // ── Test hook ─────────────────────────────────────────────────────
  useEffect(() => {
    if (!face || !testHooksEnabled()) return;
    const api = {
      ready: !!compositor,
      story: story?.id ?? null,
      apply(category: CosmeticCategory, color: string, opts?: { variant?: string; regionId?: RegionId; at?: Pt }) {
        const c = COSMETICS[category];
        let regionIds: RegionId[] = [];
        let at: Pt | undefined;
        if (c.target.kind === 'regions') {
          regionIds = opts?.regionId ? [opts.regionId] : c.target.regions.filter((r) => !r.startsWith('eyeHole') && !r.startsWith('lid') || category !== 'eyeliner' && category !== 'mascara');
          if (category === 'eyeliner' || category === 'mascara') regionIds = ['lashL', 'lashR'];
        } else if (c.target.kind === 'face') {
          regionIds = ['skin'];
        } else if (c.target.kind === 'hair') {
          regionIds = ['hair'];
          at = undefined;
        } else if (c.target.kind === 'any') {
          at = opts?.at ?? centroid(getRegion(face.regions, 'neutral', 'cheekL').points);
          const target = layerAt(face, exprRef.current, layersRef.current, at);
          if (target) dispatch({ type: 'remove', id: target.id });
          return;
        } else {
          at = opts?.at ?? centroid(getRegion(face.regions, 'neutral', 'cheekL').points);
        }
        const layer: AppliedLayer = {
          id: newLayerId(), category, color, variant: opts?.variant ?? c.variants?.[0], regionIds, at, seed: 12345,
        };
        applyLayer(layer, at ?? (c.target.kind === 'hair' ? hairCentroid(face.id) : centroid(getRegion(face.regions, 'neutral', regionIds[0] ?? 'skin').points)));
      },
      setExpression: (e: Expression | null) => animator.setExpression(e),
      freeze: (on: boolean) => animator.freeze(on),
      getLayers: () => layersRef.current,
      undo: doUndo,
      clear: () => dispatch({ type: 'clear' }),
      regionCenterClient(id: RegionId) {
        const c = centroid(getRegion(face.regions, exprRef.current, id).points);
        return stageRef.current?.faceToClient(c) ?? { x: 0, y: 0 };
      },
      swatchCenterClient(category: CosmeticCategory, color: string) {
        setSel(defaultSelection(category, face));
        const el = document.querySelector<HTMLElement>(`[data-swatch="${category}:${color}"]`);
        if (!el) return null;
        const r = el.getBoundingClientRect();
        return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      },
      saveAs: (projectName: string, modelName: string) => { persist(projectName, modelName, storySave); },
    };
    installTestHook(api);
    return () => installTestHook(null);
  }, [face, compositor, animator, applyLayer, persist, story, storySave]);

  if (!face) return null;

  const projects = loadGallery();
  const defaultProjectName = story ? `${story.emoji} ${story.titleEl}` : S.defaultProjectName(projects.length + 1);
  const bg = story?.bg ?? session.stageBg;
  const existingProject = story ? projects.find((p) => p.id === session.projectId) : undefined;
  // Το πρόχειρο μπορεί να έχει νεότερες αλλαγές στο ίδιο έργο.
  const anotherStory = !catwalk && !state.dirty && existingProject?.kind === 'story'
    && existingProject.story === story?.id
    && JSON.stringify(state.layers) === JSON.stringify(existingProject.layers);

  const onStoryDone = () => {
    if (anotherStory) {
      guardedNav('/stories');
      return;
    }
    if (state.layers.length === 0) {
      const emptyHint = { text: S.salonEmpty, mood: 'bad' } as const;
      setHint(emptyHint);
      schedule(1400, () => setHint((h) => h === emptyHint ? { text: idleHint, mood: 'idle' } : h));
      return;
    }
    persist(existingProject?.projectName ?? defaultProjectName, session.modelName, storySave);
  };

  const pickIdea = (idea: StoryIdea) => {
    setSel({ ...idea, group: COSMETICS[idea.category].group });
    closeStory();
  };

  return (
    <main className="screen studio" data-expr={expr}>
      <div className="studio__bar">
        <ActionBar
          faceName={face.nameEl}
          modelName={session.modelName}
          canUndo={state.history.length > 0}
          canClear={state.layers.length > 0}
          onUndo={doUndo}
          onClear={() => setDialog('confirmClear')}
          onSave={onSaveClick}
          onGallery={() => guardedNav('/gallery')}
          onChangeFace={() => guardedNav(story ? `/choose?mode=story&story=${story.id}` : '/choose')}
          onPhoto={() => setDialog('photo')}
          onGame={() => guardedNav('/game')}
        />
      </div>
      {story ? (
        <div className="studio__hint storyrow">
          <Button className="storyrow__open" variant="ghost" onClick={() => setDialog('story')} data-action="story-open" aria-label={S.storyOpen}>{story.emoji}</Button>
          <div className={`hintbar hintbar--${hint.mood}`} aria-live="polite"><span>{hint.text}</span></div>
          <Button className="storyrow__done" variant="mint" onClick={onStoryDone} data-action="story-done">{anotherStory ? S.storyAnother : S.storyDone}</Button>
        </div>
      ) : (
        <div className={`hintbar studio__hint hintbar--${hint.mood}`} aria-live="polite">{hint.text}</div>
      )}
      <div className="studio__stage">
        <FaceStage face={face} compositor={compositor} ref={stageRef} bg={bg} />
      </div>
      <div className="studio__panel">
        <CosmeticsPanel
          face={face}
          sel={sel}
          onSel={setSel}
          onStartDrag={(e, p) => drag.startDrag(e, p)}
          locked={locked}
          onLocked={(k) => { playSound('boing'); setToast(lockedMessage(k)); }}
        />
      </div>
      <DragGhost ghost={drag.ghost} ref={drag.ghostRef} />

      {dialog === 'confirmClear' && (
        <ConfirmDialog title={S.confirmClearTitle} body={S.confirmClearBody} yesLabel={S.yesClear} onYes={doClear} onNo={closeDialog} />
      )}
      {dialog === 'leave' && (
        <ConfirmDialog
          title={S.leaveUnsavedTitle}
          body={S.leaveUnsavedBody}
          yesLabel={S.yesLeave}
          onYes={() => { setDialog('none'); if (pendingNav) nav(pendingNav); }}
          onNo={closeDialog}
        />
      )}
      {dialog === 'save' && (
        <SaveDialog
          defaultProjectName={defaultProjectName}
          defaultModelName={session.modelName}
          onSave={(p, m) => { if (persist(p, m, storySave)) closeDialog(); }}
          onCancel={closeDialog}
        />
      )}
      {dialog === 'photo' && (
        <PhotoDialog
          render={renderPhotoFor}
          filename={`${(session.modelName || face.nameEl).replace(/\s+/g, '-')}-makeup.png`}
          onDone={onPhotoDone}
          onClose={closeDialog}
        />
      )}
      {dialog === 'story' && story && (
        <StoryDialog story={story} name={face.nameEl} locked={locked} onIdea={pickIdea} onClose={closeStory} />
      )}
      {catwalk && face && (
        <Catwalk face={face} layers={state.layers} bg={bg} caption={catwalk.caption} subcaption={catwalk.sub} onClose={closeCatwalk} />
      )}
      <Toast message={toast} onDone={() => setToast(null)} />
      {/* Κρατά την παλέτα της βάσης ενημερωμένη αν αλλάξει πρόσωπο */}
      <span className="visually-hidden">{paletteFor(COSMETICS[sel.category], face).length}</span>
    </main>
  );
}
