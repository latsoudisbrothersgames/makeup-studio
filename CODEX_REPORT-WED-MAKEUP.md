# Wednesday makeup studio report

## Summary

Added six Greek transformation stories. Each pairs a scene and a setup starring the chosen model with optional cosmetic shortcuts, free creation, and an ending on the catwalk and its photo. The gallery can reopen a saved story or show a before-and-after comparison for any saved look with layers and a known face, including legacy projects with empty thumbnails.

## Files changed

- `src/App.tsx` registers the stories route.
- `src/components/BeforeAfter/BeforeAfter.css` styles the comparison frame, divider, handle, labels, and compact landscape dialog.
- `src/components/BeforeAfter/BeforeAfter.tsx` renders the two portraits and handles the sweep, dragging, and keyboard input.
- `src/components/FaceStage/FaceStage.css` defines the six reusable gradient scenes.
- `src/components/SaveDialog/SaveDialog.tsx` preserves a supplied default title when it is submitted verbatim.
- `src/components/StoryDialog/StoryDialog.css` styles the opening scene and cosmetic chips.
- `src/components/StoryDialog/StoryDialog.tsx` shows the named setup and available shortcuts.
- `src/data/faces.ts` builds the same model roster from the shared face IDs.
- `src/data/stories.ts` defines the six stories, name substitution, and validation.
- `src/data/strings.ts` adds the twelve requested Greek UI strings.
- `src/dev/testHook.ts` adds the active story ID to the studio API.
- `src/screens/ChooseFaceScreen.tsx` carries a valid story through model selection and redirects invalid IDs.
- `src/screens/GalleryScreen.css` makes the comparison button span both action columns.
- `src/screens/GalleryScreen.tsx` adds story badges, story reopening, and the comparison dialog.
- `src/screens/StartScreen.tsx` adds the stories button after the game button.
- `src/screens/StoriesScreen.css` provides the responsive card grid and mini-scene layout.
- `src/screens/StoriesScreen.tsx` shows the six cards and starts model selection.
- `src/screens/StudioScreen.css` fixes the story hint row height and clips long hints.
- `src/screens/StudioScreen.tsx` opens the story, selects cosmetics, saves the work, and supplies the catwalk ending.
- `src/storage/gallery.ts` imports the asset-independent face ID validator.
- `src/types/face.ts` defines the canonical face IDs and their runtime check.
- `src/types/project.ts` accepts the optional story metadata on version 1 projects.
- `tools/storycheck.ts` checks story data, CSS scene selectors, and project compatibility in Node.
- `tools/storyshot.mjs` defines the Chrome flow, device, and interaction probe.
- `CODEX_REPORT-WED-MAKEUP.md` records the implementation, checks, and handoff.

## Decisions

- A fresh story URL opens one card per studio load. A gallery reopen loads the saved layers directly. A valid story URL without a face goes to model selection for that story. An invalid ID in the story chooser replaces the URL with `/stories`.
- Cosmetic shortcuts select the category, group, color, and variant without applying a layer. The opening card filters both color and variant keys against the current lock set.
- The story's scene comes from the URL or saved story ID. The studio, catwalk stage, and gallery comparison use it without writing it to settings. The existing thumbnail render and standalone Photo action keep their current behavior. The catwalk photo uses the story ending.
- Both completion and ActionBar Save use the existing gallery write and thumbnail fallback. Completion uses the session name as project metadata, while the catwalk names the chosen model. The first ActionBar save still lets the child edit the name fields. Submitting the given story title untouched keeps it whole, including the snow title that exceeds the existing 20-character limit for edited names.
- After the catwalk closes, a clean saved story offers «Άλλη ιστορία». I compare the loaded layers with the saved layers before showing that action because a restored draft can share a project ID while containing later edits. A subsequent save updates the same project ID.
- The specified standalone Rolldown command initially bundled successfully but Node exited 1 because the gallery imported a module that calls Vite's `import.meta.glob`. Sharing the four face IDs in the face types module lets Node exercise the actual gallery validator. The `isProject` body, accepted IDs, storage keys, project version, and draft data remain as shipped.
- The comparison waits for the face and sprites, then copies the bare smile before rendering and copying the saved smile from the compositor's shared output. The comparison uses in-memory canvases.
- Vite's runner config loader allowed both builds to use the checked-in configuration without placing a temporary bundle in the shared dependencies. The requested output directories are local build artifacts and are excluded from the proposed commit.

## How the stories differ from the 09.09 cards and from the Salon

The 09.09 cards tracked two requirements. The new idea chips simply bring a color or variant into view, and the child can use any cosmetics.  
The Salon matches a customer request and awards stars and coins. A story ends with a line of narration and a catwalk photo for the child's chosen look.

## Checks

- `mkdir -p /tmp/ms-w27` exited 0.
- `npx tsc -p tsconfig.app.json --noEmit --incremental --tsBuildInfoFile /tmp/ms-w27/app.tsbuildinfo` exited 0 before and after, with no diagnostics.
- `npx oxlint src` exited 0 before and after, with 14 warnings and 0 errors each time. The warning sets were identical.
- `npx rolldown tools/storycheck.ts --file /tmp/ms-w27/storycheck.mjs --format esm --platform node && node /tmp/ms-w27/storycheck.mjs` exited 0 after the face ID import change. Rolldown 1.2.7 produced the bundle, and Node 24.12.0 printed 20 PASS lines and 0 FAIL lines.
- `npx vite build --outDir dist-before --base / --emptyOutDir` and `npx vite build --outDir dist-check --base / --emptyOutDir` each exited 1 with `EPERM` while the default loader tried to open a file under `node_modules/.vite-temp`.
- `npx vite build --configLoader runner --outDir dist-before --base / --emptyOutDir` exited 0 on the untouched `cceac8b` source. Vite 8.2.2 transformed 163 modules. The main JS chunk was 494.28 kB (494,281 bytes), or 190.13 kB gzip.
- `npx vite build --configLoader runner --outDir dist-check --base / --emptyOutDir` exited 0 after implementation. Vite transformed 171 modules. The main JS chunk was 506.41 kB (506,412 bytes), or 195.51 kB gzip. That is an increase of 12,131 bytes and 5.38 kB gzip. Vite emitted its 500 kB chunk-size warning.
- `node --check tools/storyshot.mjs` and `git diff --check` exited 0. The browser probe was authored for Claude's browser review.
- A byte-for-byte comparison against the spec passed for all 30 Greek story texts and 12 new UI strings. The strings diff contains additions only. The protected-path diff was empty.
- The source grep and added-line review found no new `text-transform`, `localStorage.setItem`, `Date.now`, `setInterval`, or writes to stars, coins, or player records. The browser probe seeds test fixtures in isolated browser contexts.

## Touch and layout

- The story row uses the current hint height of 58 px in phone portrait and the 56 px tap token at the other target sizes. It clips its text and keeps that height when the hint or completion label changes. New buttons and chips have 44 px minimum targets, and the story cards stack below 601 px.
- The comparison uses `touch-action: pan-y` and captures the active pointer. Pointer-up, cancellation, and capture loss all end the gesture. A vertical swipe restores the split from before touch-down. The round handle stays fully reachable at the ends of the scale.
- The divider uses refs for the CSS position, probe data, and ARIA value. Arrow keys move it by five points, and Home and End take it to the limits. The frame uses the requested viewport-based square with a dialog-width cap.
- Dialog close callbacks are stable. Studio feedback timers and the comparison animation frame are cleared on unmount. The sweep also stops on direct input and starts at 50% when reduced motion is enabled.

## Known limits / what the browser review should check first

Browser execution, real touch behavior, and visual layout are pending Claude's review. The built review target is `dist-check/`. To review it, run `npx vite preview --outDir dist-check --port 5199 --strictPort` and then `node tools/storyshot.mjs http://localhost:5199` in the browser-enabled environment. The probe uses «Τεστ» and writes `tools/shots/story-*.png`.

Check the 844×390 comparison first, including its initial focus, all visible edges of the frame, and the dismissal button. On iPhone and iPad, verify that a horizontal swipe moves the divider, a vertical swipe scrolls where the dialog can scroll, and the split survives that vertical gesture. Check that the portrait hint row stays at 58 px, and inspect the catwalk photo's ending, particularly the longer garden line.

## Proposed commits

One commit, `Add transformation stories and gallery before-and-after comparison`. Include the 25 paths listed in Files changed. The provided spec and the two local build directories are excluded.

`git add` exited 128 with `.git/index.lock: Operation not permitted`. The implementation and this report are in the working tree for Claude's review and commit.
