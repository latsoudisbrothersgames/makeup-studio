#!/usr/bin/env node
// Browser review: node tools/storyshot.mjs [baseUrl]
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright-core';

const base = (process.argv[2] || 'http://localhost:5174').replace(/\/$/, '');
const galleryKey = 'makeupStudio:gallery:v1';
const settingsKey = 'makeupStudio:settings:v1';
const settings = { soundEnabled: false, stageBg: 'beach' };
const frameSelector = '.before-after__frame';
const storyDone = '[data-action="story-done"]';
const studioReady = () => window.__studio?.ready && !!document.querySelector('[data-face-ready="1"]');
const url = (route) => `${base}/?test=1#${route}`;
const model = encodeURIComponent('Τεστ');
const legacy = {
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
const empty = { ...legacy, id: 'empty', projectName: 'Άδειο', layers: [] };
const viewports = [
  { name: 'desktop', viewport: { width: 1366, height: 768 } },
  { name: 'ipad', viewport: { width: 1180, height: 820 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
  { name: 'iphone', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3 },
  { name: 'iphone-landscape', viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3 },
];

let failures = 0;
const errors = [];
const shot = (page, name) => page.screenshot({ path: `tools/shots/story-${name}.png` });
const getGallery = (page) => page.evaluate((key) => JSON.parse(localStorage.getItem(key) || '[]'), galleryKey);
const storyCard = (page) => page.locator('[data-project]').filter({ has: page.locator('[data-badge="story"]') });

async function check(label, run) {
  try {
    await run();
    console.log(`PASS ${label}`);
  } catch (error) {
    failures++;
    console.error(`FAIL ${label}\n  ${error.message}`);
  }
}

async function preparePage(context, name) {
  const page = await context.newPage();
  page.setDefaultTimeout(5000);
  page.on('pageerror', (error) => errors.push(`${name} page error: ${error.message}`));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(`${name} console error: ${msg.text()}`);
  });
  return page;
}

async function noHorizontalScroll(page, ...selectors) {
  const overflowing = await page.evaluate((sels) => sels.filter((selector) => {
    const el = document.querySelector(selector);
    return !el || el.scrollWidth > el.clientWidth + 1;
  }), ['html', 'body', ...selectors]);
  assert.deepEqual(overflowing, [], 'horizontal overflow or missing surface');
}

async function realSwipe(cdp, page, from, to) {
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [from] });
  try {
    for (let i = 1; i <= 12; i++) {
      const x = from.x + (to.x - from.x) * i / 12;
      const y = from.y + (to.y - from.y) * i / 12;
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y }] });
      await page.waitForTimeout(16);
    }
  } finally {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  }
}

async function runStoryFlow(browser) {
  const { name, ...options } = viewports[0];
  const context = await browser.newContext({ ...options, locale: 'el-GR' });
  try {
    const page = await preparePage(context, `${name} story flow`);
    const opening = page.getByRole('dialog');
    let savedStory;

    await check('start entry and six themed cards', async () => {
      await page.goto(url('/'));
      await page.evaluate(({ key, value }) => localStorage.setItem(key, JSON.stringify(value)), { key: settingsKey, value: settings });
      await page.reload();
      await page.locator('[data-action="stories"]').click();
      await page.locator('[data-story="sea"]').waitFor();
      const cards = await page.locator('button[data-story]').evaluateAll((buttons) =>
        buttons.map((button) => [button.dataset.story, button.querySelector('.face-stage__frame')?.dataset.bg]));
      assert.equal(cards.length, 6);
      assert.ok(cards.every(([id, bg]) => bg === `story-${id}`));
      await shot(page, 'cards');
    });

    await check('sea opens with Μαρία as heroine and preserves settings', async () => {
      await page.locator('[data-story="sea"]').click();
      assert.equal((await page.locator('[data-story-sub]').innerText()).trim(), '🐠 Γιορτή στον βυθό');
      await page.locator('[data-face="f2"]').click();
      await page.locator('[data-field="child-name"]').fill('Τεστ');
      await page.locator('[data-action="go"]').click();
      await page.waitForFunction(studioReady, undefined, { timeout: 20000 });
      assert.match(await opening.innerText(), /Η Μαρία είναι καλεσμένη/);
      assert.equal(await opening.locator('[data-idea]').count(), 3);
      assert.equal(await page.locator('.studio__stage .face-stage__frame').getAttribute('data-bg'), 'story-sea');
      assert.equal(await page.evaluate(() => window.__studio.story), 'sea');
      assert.deepEqual(await page.evaluate((key) => JSON.parse(localStorage.getItem(key)), settingsKey), settings);
      await shot(page, 'opening');
    });

    await check('idea opens its swatch and restores the story hint', async () => {
      await page.locator('[data-idea="eyeshadow:#26a69a"]').click();
      await opening.waitFor({ state: 'hidden' });
      await page.locator('[data-swatch="eyeshadow:#26a69a"].is-active').waitFor();
      assert.equal(await page.locator('.hintbar').innerText(), 'Τι θα φορέσει η Μαρία στον βυθό;');
      assert.equal(await page.evaluate(() => window.__studio.getLayers().length), 0);
    });

    await check('empty completion shows a hint and saves nothing', async () => {
      await page.locator(storyDone).click();
      assert.equal(await page.locator('.hintbar').innerText(), 'Βάλε κάτι πρώτα!');
      assert.deepEqual(await getGallery(page), []);
      await page.waitForFunction(() => document.querySelector('.hintbar')?.textContent === 'Τι θα φορέσει η Μαρία στον βυθό;');
    });

    await check('story completion saves once and shows the ending and photo', async () => {
      await page.evaluate(() => {
        window.__studio.apply('eyeshadow', '#26a69a');
        window.__studio.apply('lipstick', '#c2185b');
      });
      await page.locator(storyDone).click();
      const catwalk = page.locator('.catwalk');
      assert.match(await catwalk.innerText(), /Τα ψαράκια χόρεψαν γύρω της ως το πρωί!/);
      assert.equal(await catwalk.locator('.catwalk__caption strong').innerText(), 'Μαρία');
      assert.equal(await catwalk.locator('.face-stage__frame').getAttribute('data-bg'), 'story-sea');
      await shot(page, 'catwalk');
      await catwalk.locator('[data-photo]').waitFor({ timeout: 10000 });
      await shot(page, 'photo');
      await page.locator('[data-action="catwalk-done"]').click();
      assert.equal(await page.locator(storyDone).innerText(), 'Άλλη ιστορία');
      const stored = await getGallery(page);
      assert.equal(stored.length, 1);
      [savedStory] = stored;
      assert.equal(savedStory.kind, 'story');
      assert.equal(savedStory.story, 'sea');
      assert.equal(savedStory.modelName, 'Τεστ');
      await page.goto(url('/gallery'));
      assert.equal(await storyCard(page).locator('[data-badge="story"]').innerText(), '📖 Ιστορία');
      await shot(page, 'album');
    });

    await check('reopening and updating a story keeps the same project', async () => {
      assert.ok(savedStory, 'saved story is required');
      await storyCard(page).locator('[data-action="open"]').click();
      await page.waitForFunction(studioReady, undefined, { timeout: 20000 });
      assert.equal(await opening.count(), 0);
      assert.equal(await page.evaluate(() => window.__studio.story), 'sea');
      assert.equal(await page.locator(storyDone).innerText(), 'Άλλη ιστορία');
      await page.evaluate(() => window.__studio.apply('blush', '#ff8fa3'));
      assert.equal(await page.locator(storyDone).innerText(), 'Έτοιμο!');
      await page.locator(storyDone).click();
      await page.locator('[data-action="catwalk-skip"]').click();
      const stored = await getGallery(page);
      assert.equal(stored.length, 1);
      assert.equal(stored[0].id, savedStory.id);
      assert.equal(stored[0].layers.length, 3);
      [savedStory] = stored;
      await page.locator(storyDone).click();
      await page.waitForURL(url('/stories'));
    });

    await check('a story saved again from the plain studio after the game stays a story', async () => {
      assert.ok(savedStory, 'saved story is required');
      await page.goto(url('/gallery'));
      await storyCard(page).locator('[data-action="open"]').click();
      await page.waitForFunction(studioReady, undefined, { timeout: 20000 });
      // The draft is written 250 ms after a change (existing behaviour); a child is slower than that.
      await page.waitForTimeout(400);
      await page.locator('[data-action="game"]').click();
      // The game intro's back button calls nav('/studio'), the same route as the game's exit.
      await page.getByRole('dialog').getByRole('button', { name: 'Πίσω', exact: true }).click();
      await page.waitForURL(url('/studio'));
      await page.waitForFunction(studioReady, undefined, { timeout: 20000 });
      assert.equal(await page.locator('.storyrow').count(), 0, 'the plain studio shows no story row');
      assert.equal(await page.evaluate(() => window.__studio.getLayers().length), 3);
      await page.evaluate(() => window.__studio.apply('gloss', '#ffb3c6'));
      await page.locator('[data-action="save"]').click();
      await page.locator('[data-action="catwalk-skip"]').click();
      const stored = await getGallery(page);
      assert.equal(stored.length, 1);
      assert.equal(stored[0].id, savedStory.id);
      assert.equal(stored[0].kind, 'story');
      assert.equal(stored[0].story, 'sea');
      assert.equal(stored[0].layers.length, 4);
      [savedStory] = stored;
      await page.goto(url('/gallery'));
      assert.equal(await storyCard(page).locator('[data-badge="story"]').innerText(), '📖 Ιστορία');
    });

    await check('ActionBar save keeps the full story title and ending', async () => {
      await page.goto(url('/studio?new=1&story=snow'));
      await page.waitForFunction(studioReady, undefined, { timeout: 20000 });
      await page.locator('[data-action="story-go"]').click();
      await page.evaluate(() => window.__studio.apply('lipstick', '#c2185b'));
      await page.locator('[data-action="save"]').click();
      const title = '❄️ Το χιονισμένο βουνό';
      assert.equal(await page.locator('[data-field="project-name"]').inputValue(), title);
      await page.locator('[data-action="save-confirm"]').click();
      assert.match(await page.locator('.catwalk').innerText(), /Έφτιαξε τον πιο χαρούμενο χιονάνθρωπο του βουνού!/);
      const project = (await getGallery(page)).find((p) => p.story === 'snow');
      assert.equal(project?.kind, 'story');
      assert.equal(project?.projectName, title);
      assert.equal(project?.modelName, 'Τεστ');
      await page.locator('[data-action="catwalk-skip"]').click();
    });

    await check('«Άλλο πρόσωπο» keeps the story and «Πίσω» returns to the stories', async () => {
      await page.goto(url('/studio?new=1&story=castle'));
      await page.waitForFunction(studioReady, undefined, { timeout: 20000 });
      await page.locator('[data-action="story-go"]').click();
      await page.locator('[data-action="change-face"]').click();
      await page.waitForURL(url('/choose?mode=story&story=castle'));
      assert.equal((await page.locator('[data-story-sub]').innerText()).trim(), '👑 Χορός στο κάστρο');
      await page.locator('[data-face="f3"]').click();
      await page.locator('[data-action="go"]').click();
      await page.waitForFunction(studioReady, undefined, { timeout: 20000 });
      assert.equal(await page.evaluate(() => window.__studio.story), 'castle');
      assert.match(await opening.innerText(), /Η Άννα είναι καλεσμένη/);
      assert.equal(await page.locator('.studio__stage .face-stage__frame').getAttribute('data-bg'), 'story-castle');
      await page.locator('[data-action="story-go"]').click();
      await page.locator('[data-action="change-face"]').click();
      await page.locator('.choose__footer button').click();
      await page.waitForURL(url('/stories'));
      await page.goto(url('/choose'));
      assert.equal(await page.locator('[data-story-sub]').count(), 0);
      await page.locator('.choose__footer button').click();
      await page.waitForURL(url('/'));
    });

    const fixture = savedStory ?? { ...legacy, id: 'story-fixture', kind: 'story', story: 'sea' };
    await check('legacy and story cards compare, and the empty card does not', async () => {
      await page.goto(url('/gallery'));
      await page.evaluate(({ key, value }) => localStorage.setItem(key, JSON.stringify(value)), {
        key: galleryKey,
        value: [fixture, legacy, empty],
      });
      await page.reload();
      assert.equal(await page.locator('[data-project]').count(), 3);
      const compare = '[data-action="before-after"]';
      assert.equal(await storyCard(page).locator(compare).count(), 1);
      assert.equal(await page.locator('[data-project="legacy"]').locator(compare).count(), 1);
      assert.equal(await page.locator('[data-project="empty"]').locator(compare).count(), 0);
    });
    return fixture;
  } finally {
    await context.close();
  }
}

async function testTouchComparison(page, context) {
  const frame = page.locator(frameSelector);
  const pos = async () => Number(await frame.getAttribute('data-ba-pos'));
  assert.equal(await frame.locator('canvas').count(), 2);
  const lipsDiffer = await frame.evaluate((el) => {
    const patches = [...el.querySelectorAll('canvas')].map((canvas) =>
      canvas.getContext('2d').getImageData(246, 303, 44, 21).data);
    return patches[0].some((value, i) => value !== patches[1][i]);
  });
  assert.ok(lipsDiffer, 'before and after have different lip pixels');
  await page.waitForTimeout(2200);
  assert.ok(Math.abs(await pos() - 50) <= 2, 'sweep settles at the centre');
  const box = await frame.boundingBox();
  assert.ok(box);
  const at = (x, y) => ({ x: box.x + box.width * x, y: box.y + box.height * y });
  const cdp = await context.newCDPSession(page);
  try {
    await realSwipe(cdp, page, at(0.5, 0.5), at(0.8, 0.5));
    const dragged = await pos();
    assert.ok(Math.abs(dragged - 80) <= 4, `horizontal touch ended at ${dragged}%`);
    await realSwipe(cdp, page, at(0.62, 0.65), at(0.62, 0.22));
    assert.equal(await pos(), dragged, 'vertical touch preserves the split');
    const slider = frame.getByRole('slider');
    await slider.press('ArrowLeft');
    assert.equal(await pos(), dragged - 5);
    assert.equal(await slider.getAttribute('aria-valuenow'), String(dragged - 5));
    await slider.press('Home');
    assert.equal(await pos(), 0);
    await slider.press('End');
    assert.equal(await pos(), 100);
  } finally {
    await cdp.detach();
  }
  await page.getByRole('button', { name: 'Εντάξει', exact: true }).click();
  await page.getByRole('dialog').waitFor({ state: 'hidden' });
}

async function runViewport(browser, { name, ...options }, savedStory) {
  const context = await browser.newContext({ ...options, locale: 'el-GR' });
  try {
    const page = await preparePage(context, name);
    await check(`${name} start screen top and bottom are reachable`, async () => {
      await page.goto(url('/'));
      await page.locator('[data-action="stories"]').waitFor();
      await page.waitForTimeout(300);
      const start = await page.evaluate(() => {
        const main = document.querySelector('main.start');
        main.scrollTop = 0;
        const top = main.firstElementChild.getBoundingClientRect().top;
        main.scrollTop = main.scrollHeight;
        const bottom = main.lastElementChild.getBoundingClientRect().bottom;
        main.scrollTop = 0;
        return { top: Math.round(top), bottom: Math.round(bottom), height: main.clientHeight };
      });
      assert.ok(start.top >= 0, `start screen top is clipped (${start.top})`);
      assert.ok(start.bottom <= start.height + 1, `start screen bottom is clipped (${start.bottom} > ${start.height})`);
      await noHorizontalScroll(page, '.start');
      await shot(page, `${name}-start`);
    });

    await check(`${name} layout across stories, studio, gallery and comparison`, async () => {
      await page.goto(url('/stories'));
      await page.locator('[data-story="sea"]').waitFor();
      await noHorizontalScroll(page, '.stories');
      await shot(page, `${name}-stories`);

      const plainStudio = `/studio?face=f1&model=${model}&new=1`;
      let plainHeight;
      if (name === 'iphone') {
        await page.goto(url(plainStudio));
        await page.waitForFunction(studioReady, undefined, { timeout: 20000 });
        plainHeight = (await page.locator('.studio__hint').boundingBox()).height;
      }

      await page.goto(url(`${plainStudio}&story=sea`));
      await page.waitForFunction(studioReady, undefined, { timeout: 20000 });
      await noHorizontalScroll(page, '.studio', '.dialog');
      await page.waitForTimeout(300);
      const card = await page.evaluate(() => {
        const dialog = document.querySelector('.dialog');
        const box = dialog.getBoundingClientRect();
        const shown = (el) => {
          const r = el.getBoundingClientRect();
          return r.top >= Math.max(0, box.top) - 1 && r.bottom <= Math.min(innerHeight, box.bottom) + 1;
        };
        return {
          scrolls: dialog.scrollHeight > dialog.clientHeight + 1,
          title: shown(dialog.querySelector('.dialog__title')),
          go: shown(dialog.querySelector('[data-action="story-go"]')),
        };
      });
      assert.deepEqual(card, { scrolls: false, title: true, go: true }, 'the opening card fits without scrolling');
      await shot(page, `${name}-card`);
      await page.locator('[data-action="story-go"]').click();
      await noHorizontalScroll(page, '.studio');
      if (name === 'iphone') {
        const storyHeight = (await page.locator('.studio__hint').boundingBox()).height;
        assert.equal(storyHeight, plainHeight, 'plain and story hint rows have equal heights');
        assert.equal(storyHeight, 58, 'iPhone portrait hint row is 58 px');
      }
      await shot(page, `${name}-studio`);

      await page.goto(url('/gallery'));
      await page.evaluate(({ key, value }) => localStorage.setItem(key, JSON.stringify(value)), {
        key: galleryKey,
        value: [savedStory, legacy, empty],
      });
      await page.reload();
      await page.locator('[data-project="legacy"]').waitFor();
      await noHorizontalScroll(page, '.gallery');
      await shot(page, `${name}-gallery`);
      await page.locator('[data-project="legacy"] [data-action="before-after"]').click();
      const frame = page.locator(frameSelector);
      await frame.waitFor({ timeout: 20000 });
      assert.equal(await frame.getAttribute('data-bg'), 'classic');
      await noHorizontalScroll(page, '.gallery', '.dialog');
      const box = await frame.boundingBox();
      const { width, height } = options.viewport;
      assert.ok(box && box.x >= 0 && box.y >= 0 && box.x + box.width <= width + 1 && box.y + box.height <= height + 1,
        'comparison frame fits inside the viewport');
      await shot(page, `${name}-comparison`);
    });

    if (name === 'iphone') {
      await check('legacy canvases, sweep, real touch, keyboard and dismissal', () => testTouchComparison(page, context));
      await check('reduced motion opens the story comparison in the centre', async () => {
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await storyCard(page).locator('[data-action="before-after"]').click();
        const frame = page.locator(frameSelector);
        assert.equal(await frame.getAttribute('data-bg'), 'story-sea');
        assert.equal(await frame.getAttribute('data-ba-pos'), '50');
        await page.waitForTimeout(250);
        assert.equal(await frame.getAttribute('data-ba-pos'), '50');
        await page.getByRole('button', { name: 'Εντάξει', exact: true }).click();
      });
    }
  } finally {
    await context.close();
  }
}

mkdirSync('tools/shots', { recursive: true });
let browserCompleted = false;
await check('browser probe completed', async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  try {
    const story = await runStoryFlow(browser);
    for (const viewport of viewports) await runViewport(browser, viewport, story);
    browserCompleted = true;
  } finally {
    await browser.close();
  }
});
if (errors.length) {
  failures += errors.length;
  for (const error of errors) console.error(`FAIL ${error}`);
} else if (browserCompleted) {
  console.log('PASS no page or console errors');
}
process.exitCode = failures;
