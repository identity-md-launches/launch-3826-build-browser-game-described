# Gutter Ball, stage 1: how it was checked

## Scope

- **Changed:** `src/game/` only. These files are new or rewritten: `index.ts`, `track.ts`, `world.ts`,
  `obstacles.ts`, `marble.ts`, `audio.ts`, `overlay.ts` and `textures.ts`. `hudroom.ts` and
  `particles.ts` are kept from the template. The sample's `robot.ts` and `wisps.ts` were removed.
- **Unchanged:** `src/game/items.json` is still `{ "items": [] }`. No dependency or asset file was
  added, and no platform or config file was edited.
- **Added for this delivery:**
  - `dist/`: the production export. It is force-added because the template's `.gitignore` ignores
    it, and the ignore file is left unchanged.
  - `DESIGN.md` and this file.
  - The README is left as it was, because the brief forbids editing other files. It already covers
    the steps:
    - install: `npm install`
    - run locally: `npm run dev`
    - rebuild: `npm run build`

    To preview the export, run `npx vite preview` after `npm run build`.

## Commands run (final source)

| Command | Result |
| --- | --- |
| `npm run build` (the publisher's source check, then `vite build`) | `source check: src/game is clean (11 files)`; built `dist/index.html`, `dist/assets/index-*.js` (775 kB, 210 kB gzip), `dist/assets/index-*.css` |
| `npx tsc --noEmit -p .` | Exit 0, no type errors |
| `test/scratch/play.mjs` (Playwright 1.x, headless Chromium with SwiftShader WebGL, serving `dist/`) | See below |
| `node .imd/reads/skills/design-critic/scripts/taste.mjs --out test/scratch/taste` | 13 checks pass and 3 fail; see the next section |

## Checks in the browser (headless Chromium, software WebGL)

- **1280x720, desktop, keyboard:**
  1. Title screen → Play.
  2. Arrow keys steer, Space jumps and Shift surges. The "Surge" call-out and the meter respond.
  3. The run continues with no input until the end screen. It ended with "Down the gap" at 420 m,
     23 s of game time, in one run, and "Caught on a grate" at 139 m and at 273 m in two others.
     This shows that a player who does nothing loses well within 120 s.
  4. The end screen shows distance, best distance, rings, top multiplier, close shaves and time.
  5. Play again starts a fresh run.

  The console had no errors. Its only warnings were the browser's autoplay notice from before the
  first click, and three.js noting that the kit's `PCFSoftShadowMap` is now `PCFShadowMap`.
- **Win path:** a scratch copy of the project, with `GOAL` set to 260 m and built in
  `test/scratch/proj`, was run with no input. It reached the outfall and called `kit.end({ won: true })`,
  showing "Out through the outfall" and "Run complete". The real game uses `GOAL = 5000`.
- **Phones, with touch emulation:**
  - Upright phone, 390x844: Play was tapped and a run started.
  - Phone on its side, 844x390: Play was tapped and a run started.

  On both, the kit's Jump and Surge buttons, the pause button, the counters and the meter showed.
  The game's rail and call-outs stayed inside the free area: along the top when upright, at the right
  when on its side. Screenshots were viewed.
- **Seen in screenshots:**
  - the pipe, neon ribs, skylight shafts and rain
  - gold rings, and red grates casting shadows on the floor
  - the marble, its trail and the HUD rail

## Design probe (taste@1) on the export

- **Passed (13):** render, layout (no overflow at 320, 390 or 1440), targets, contrast, eyebrows,
  type sizes, type faces, glyphs, slogans, repetition, copy budget (60 prose words at 390, bar 60),
  chrome, motion.
- **Failed (3), none fixable inside the allowed scope:**
  - `casing` and `tracking`: the kit's title, tagline, labels and buttons use `text-transform:
    uppercase` and wide letter-spacing from `src/platform/shell.css`, which is protected.
  - `share`: `index.html` is a protected platform file. Its title is the kit's, and it has no favicon,
    description, `og:title` or `og:image`. The game cannot reach the document, because page globals
    are refused by the publisher's source check.
- **First screen at 390 wide** (`test/scratch/taste/shots/390.png`, viewed): the game title, tagline,
  briefing, the Steady/Fierce choice and the Play button all fit on the first screen, over the
  drain's live title flythrough.

## Better Interface review (six areas)

| Area | Status | What was checked |
| --- | --- | --- |
| Accessibility | Checked (partly) | `kit.reducedMotion` turns off camera shake, fixes the field of view and stops call-outs moving (`overlay.ts:138`, `index.ts:149`). Danger and reward differ by shape as well as colour: bars vs hoops, and gaps have a black void and a rim. Keyboard, touch and controller input all come through the kit's `InputState`. Not done: screen-reader testing and a real controller. |
| Layout | Checked | The HUD drawing is placed from `kit.hud.layout()` in all three of the kit's layouts, and screenshots at 1280x720, 390x844 and 844x390 show no overlap with the kit's pieces. |
| Writing | Checked | The same words are used everywhere; every crash has its own end-screen title and a reason that says how to avoid it. |
| Typography | Checked | Canvas text uses one family and three sizes. The kit's own type is outside scope. |
| Colors | Checked (partly) | Each colour has one job (see DESIGN.md). Contrast of canvas text over the 3D scene was not measured, because the background is moving 3D. |
| UI | Checked | There are no panels on the HUD canvas, only a rail and dots. Every action gives feedback through motion, light and sound. |

### Findings and fixes

1. **MEDIUM**, fixed: the scene was overexposed. The first screenshots were washed out to teal and
   white, so the dark storm drain and the hazards read poorly. The hemisphere light, lamps, spotlight,
   emissive strength, bloom and exposure were all lowered (`world.ts:66,74`, `index.ts:56,282`).
   Checked again in the later screenshots.
2. **MEDIUM**, fixed: on an upright phone the view was too narrow to see the walls. A minimum
   horizontal field of view was added for narrow views (`index.ts:151`). Checked again at 390x844.
3. **MEDIUM**, fixed: the end of the drain bent away from the outfall disc. The pipe is now straight
   for the last 120 m (`track.ts`, `yawRate` and `pitch`).
4. **LOW**, fixed: the meter label "Surge x1" could be confused with the multiplier "x1". It now
   reads "Surge: 1 of 3 ready" (`index.ts:471`).
5. **LOW**, fixed: pressing Surge with no charge gave no reason. It now says "No surge ready: thread
   rings" (`index.ts:357`).
6. **LOW**, fixed: call-outs rose even with reduced motion on. They now stay in place
   (`overlay.ts:138`).
7. **LOW**, fixed: a new player could meet a grate first. The first 200 m now hold only ring trails
   (`obstacles.ts:215`).
8. **Open, protected file:** the kit's uppercase and tracked type, and the missing share metadata.
   These are covered under the design probe above.

## Limits

- All browser checks used headless Chromium with software WebGL, which runs at a low frame rate.
  Frame rate on real hardware, physical devices, a real controller and the sound were not checked:
  the audio graph was built, but nothing was listened to.
- A full 5,000 m run by a human player was not played. The win was checked with a shortened goal in
  a scratch copy.
- The verifier's "none" profile does not rebuild or run the game. These results are the worker's
  own.

Status: complete for stage 1, with the protected-file limits stated above.
