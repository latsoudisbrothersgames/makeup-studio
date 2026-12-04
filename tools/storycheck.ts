import { readFileSync } from 'node:fs';
import { fillName, STORIES, storyById, validateStories } from '../src/data/stories';
import { isProject } from '../src/storage/gallery';

let failures = 0;
function check(label: string, pass: boolean) {
  console.log(`${pass ? 'PASS' : 'FAIL'} ${label}`);
  if (!pass) failures++;
}

const problems = validateStories();
check('story text and ideas validate', problems.length === 0);
for (const problem of problems) console.error(`  ${problem}`);
check('exactly six stories', STORIES.length === 6);
check('story ids and order', STORIES.map((story) => story.id).join(' ') === 'sea castle space carnival garden snow');

const css = readFileSync('src/components/FaceStage/FaceStage.css', 'utf8');
for (const story of STORIES) {
  check(`${story.id} has a scene rule`, css.includes(`.face-stage__frame[data-bg='${story.bg}'] {`));
  const texts = [story.titleEl, story.teaserEl, story.setupEl, story.nudgeEl, story.endingEl];
  check(`${story.id} replaces its name placeholders`, texts.every((text) => !fillName(text, 'Μαρία').includes('{name}')));
}
check('fillName replaces repeated placeholders', fillName('Η {name} βλέπει η {name}', 'Μαρία') === 'Η Μαρία βλέπει η Μαρία');
check('unknown and absent stories return undefined', storyById('nope') === undefined && storyById(null) === undefined);

const old = {
  v: 1,
  id: 'legacy',
  faceId: 'f1',
  projectName: 'Δοκιμή',
  modelName: 'Τεστ',
  layers: [{ id: 'lip', category: 'lipstick', color: '#c2185b', regionIds: ['lips'], seed: 1 }],
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  thumb: '',
};
check('version 1 legacy entry loads', isProject(old));
check('version 1 story entry loads', isProject({ ...old, kind: 'story', story: 'sea' }));
check('version 2 is rejected', !isProject({ ...old, v: 2 }));
process.exitCode = failures === 0 ? 0 : 1;
