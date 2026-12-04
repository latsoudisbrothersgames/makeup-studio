import { playSound } from '../../audio/soundManager';
import { COSMETICS, VARIANT_LABELS } from '../../data/cosmetics';
import { fillName, type Story, type StoryIdea } from '../../data/stories';
import { S } from '../../data/strings';
import { unlockKey } from '../../data/unlocks';
import { Button } from '../Button/Button';
import { Dialog } from '../Dialog/Dialog';
import '../FaceStage/FaceStage.css';
import './StoryDialog.css';

interface Props {
  story: Story;
  name: string;
  locked: ReadonlySet<string>;
  onIdea(idea: StoryIdea): void;
  onClose(): void;
}

export function StoryDialog({ story, name, locked, onIdea, onClose }: Props) {
  return (
    <Dialog
      title={`${story.emoji} ${story.titleEl}`}
      onClose={onClose}
      actions={<Button onClick={onClose} data-action="story-go" data-autofocus>{S.letsGo}</Button>}
    >
      <div className="face-stage__frame story-dialog__scene" data-bg={story.bg} aria-hidden="true">{story.emoji}</div>
      <p>{fillName(story.setupEl, name)}</p>
      <h3 className="story-dialog__heading">{S.storyIdeas}</h3>
      <div className="story-dialog__ideas">
        {story.ideas.map((idea) => {
          const { category, color, variant } = idea;
          if (locked.has(unlockKey(category, color)) || (variant && locked.has(unlockKey(category, variant)))) return null;
          const key = unlockKey(category, variant ?? color);
          return (
            <button
              key={key}
              type="button"
              className="story-idea"
              data-idea={key}
              onClick={() => { playSound('click'); onIdea(idea); }}
            >
              <span className="story-idea__dot" style={{ backgroundColor: color }} aria-hidden="true" />
              {variant ? VARIANT_LABELS[variant] : COSMETICS[category].labelEl}
            </button>
          );
        })}
      </div>
    </Dialog>
  );
}
