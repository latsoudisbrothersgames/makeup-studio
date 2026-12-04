import { useNavigate } from 'react-router-dom';
import { playSound } from '../audio/soundManager';
import { Button } from '../components/Button/Button';
import { STORIES } from '../data/stories';
import { S } from '../data/strings';
import '../components/FaceStage/FaceStage.css';
import '../styles/layout.css';
import './StoriesScreen.css';

export function StoriesScreen() {
  const nav = useNavigate();

  return (
    <main className="screen screen--scroll stories">
      <header className="stories__head">
        <Button variant="ghost" icon="←" onClick={() => nav('/')}>{S.back}</Button>
        <h1 className="screen__title">{S.storiesTitle}</h1>
      </header>
      <p className="screen__sub">{S.storiesIntro}</p>
      <div className="stories__grid">
        {STORIES.map((story) => (
          <button
            type="button"
            className="story-card"
            data-story={story.id}
            key={story.id}
            onClick={() => {
              playSound('click');
              nav(`/choose?mode=story&story=${story.id}`);
            }}
          >
            <span className="face-stage__frame story-card__scene" data-bg={story.bg} aria-hidden="true">{story.emoji}</span>
            <span className="story-card__title">{story.titleEl}</span>
            <span className="story-card__teaser">{story.teaserEl}</span>
          </button>
        ))}
      </div>
    </main>
  );
}
