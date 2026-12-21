# Gutter Ball, stage 2 (depth): how it was checked

## Scope

- **Changed:** `src/game/` only.
  - New file: `flood.ts`, the flood that chases the marble.
  - Edited: `index.ts`, `obstacles.ts`, `overlay.ts`, `audio.ts`, `track.ts` and `world.ts`.
  - The other game files are as stage 1 left them.
- **Unchanged:** `src/game/items.json` is still `{ "items": [] }`. Nothing is sold, priced or
  locked, and there is no `kit.owns`, `resume()` or `preview`. No dependency or asset file was added,
  and no platform or config file was edited.
- **Also delivered:**
  - `dist/`, the production export, force-added because the template's `.gitignore` ignores it.
    The ignore file is unchanged.
  - `DESIGN.md`, updated for stage 2.
  - This file.
  - A short section in `README.md` on previewing and rebuilding.

## What stage 2 added

| Mechanic | How it works with the others | Where |
| --- | --- | --- |
| Steering, jumping and rings (stage 1) | Rings raise the multiplier, and every 5 rings charge a Surge | `index.ts`, `obstacles.ts` |
| **Surge smash** (new) | While surging, the marble breaks through grates, barriers and spinners for 150 points times the multiplier, and loses 10% of its speed on each. It never gets past a gap. A charge can go on smashing or on gaining lead on the flood. | `obstacles.ts:357` `hit()`, `index.ts:474` |
| **The flood and its lead** (new) | It is loose from 420 m. Holding back to line up a dodge costs lead, and pushing forward, a Surge or a boost pad wins it back. It pulses at each new section and runs hardest in the last 900 m. If it reaches the marble, the run is over. | `flood.ts`, `index.ts:530-590` |
| **Riding the crest** (new, risk for reward) | With less than 32 m of lead, every point (distance, rings, shaves, smashes) counts double | `index.ts` `crestK` |

- **Hazards that behave differently:**
  - grates, which stand still and must be steered round or smashed
  - spinners, which rotate and must be timed
  - gaps, which must be jumped and cannot be smashed
  - barriers, which must be jumped or smashed
  - the flood, which chases from behind
- **Difficulty:** the option is declared as `difficulty` with the choices Steady and Fierce. The table
  in DESIGN.md lists what Fierce changes: speed, flood speed, pulse length, hazard spacing, and no
  starting Surge.
- **HUD, always shown during a run:**
  - the objective "Reach the outfall: N of 7,500 m"
  - the meters "Flood lead" (the run's health) and "Surge"
  - the counters Flood ("Not loose", "84 m" or "22 m x2"), Multiplier and Score
  - the progress rail, with the flood drawn as a blue line
- **Feedback for each action and hit:**

  | What happened | Feedback |
  | --- | --- |
  | Jump | Particle burst, sound |
  | Ring | Gold edge flash, burst, rising chime, call-out |
  | Surge | Cyan flash, burst, camera kick, wider field of view, faster music |
  | Smash | Red flash, shards, camera shake, sound, call-out |
  | Boost | Green flash |
  | Flood release or pulse | Cyan flash, shake, roar |
  | Flood close | Blue edge glow, fog shift, spray past the marble, roar that swells |
  | Crash or caught | Burst, shake, end screen with a reason |

  Camera shake and pulsing are off with reduced motion.
- **Fixed from stage 1:** the kit fixes a meter's label when it is first shown, so stage 1's
  "Surge: n of 3 ready" label never updated. Meter labels are now fixed, and the changing figures
  are in counters (`index.ts:609-613`).

## Commands run on the final source

| Command | Result |
| --- | --- |
| `npm install` | Installed from the lockfile. No change to `package.json` or `package-lock.json` |
| `npm run build` (the publisher's source check, then `vite build`) | `source check: src/game is clean (12 files)`. Built `dist/index.html`, `dist/assets/index-*.js` (783 kB, 212 kB gzip) and `dist/assets/index-*.css` |
| `npx tsc --noEmit -p .` | Exit 0 |
| `node test/scratch/pace.mjs` (pacing model, see below) | Steady and Fierce runs win in 3.4 to 4.6 min. A player who holds back is caught |
| `test/scratch/play.mjs` (Playwright 1.x, headless Chromium with SwiftShader WebGL, serving the build) | See below |
| `node .imd/reads/skills/design-critic/scripts/taste.mjs --out test/scratch/taste` | 13 checks pass and 3 fail. The 3 fails are in protected files; see below |

The first build of stage 2 failed the source check. A comment in `obstacles.ts` had `` `from` and `to` ``
in it, which the check read as an import. The comment was reworded.

## Pacing model (run length, pressure, can it be won)

`test/scratch/pace.mjs` repeats the speed, throttle, Surge, boost, flood speed, pulse and finale
formulas from `index.ts` and `flood.ts`. The model assumes about one Surge charge every 600 m and one
boost pad every 500 m.

| Policy | Steady | Fierce |
| --- | --- | --- |
| Always push forward | Won, 3.9 min, closest lead 100 m | Won, 3.4 min, closest lead 75 m |
| Push when lead < 70 m, Surge when < 45 m | Won, 4.4 min, closest 58 m | Won, 3.8 min, closest 44 m |
| Hold back every third 150 m stretch, push otherwise, Surge when low | Won, 4.6 min, closest 22 m | Caught at 6,354 m |
| Never touch the throttle | Caught at 6,942 m, in the finale | Caught at 4,730 m |
| Hold back the whole time | Caught at 765 m | Caught at 711 m |

Pressure rises through the run. The flood starts slower than the marble and ends faster. Cruising is
enough early on, and the last stretch must be pushed. Fierce is clearly harder. This is a model of
the formulas, not a player: dodging skill is not simulated.

## Checks in the browser (headless Chromium, software WebGL)

Software WebGL runs slowly, so about 2.5 s of real time make up 1 s of game time. Scratch copies of
the project, built in `test/scratch/`, were used to reach each ending quickly. The real game was not
changed for them.

| Run | What was done | What was seen |
| --- | --- | --- |
| Real export, 1280x720, keyboard | Arrows, Space and Shift | Objective, the "Flood lead" and "Surge" meters, the Flood counter "Not loose", the Surge tip at 230 m. Ended "Caught on a grate" at 359 m, then Play again started a new run |
| Real export, Fierce chosen on the title | Same input | The run started on Fierce. Ended "Clipped a barrier" at 377 m with 3 rings and a top multiplier of x4 |
| Real export, 390x844 touch | Tap Play | Jump and Surge buttons, the two meters, three counters and the rail along the top, without overlap (screenshot viewed). Ended "Down the gap" at 379 m |
| Copy: flood loose at 60 m, no obstacles, hold back | Hold ArrowDown | The counter went "65 m", then "45 m", then "22 m x2". The crest tip showed, the cyan edge glow and spray were visible (screenshot viewed), and the score doubled. Ended "Swept away by the flood" at 404 m |
| Copy: a Surge that never ends, no flood, no steering | Hold ArrowUp | "Grates smashed 1" on the end screen, and the score jumped by the bonus. A gap still ended the run ("Down the gap"), as designed |
| Copy: goal 900 m, no obstacles, no flood | Hold ArrowUp | "Out through the outfall" with "Run complete" |

- The console had no errors or warnings in any run. The kit's shadow-map notice and the autoplay
  notice are filtered out.
- A 900 m copy with the flood still on was also tried. It was caught at 883 m, because squeezing the
  finale and the pulses into 900 m makes them far denser than in the real run. That is why the win
  was checked with the flood off, and the flood's balance over the full length comes from the
  pacing model.

## Design probe (taste@1) on the export

- **Passed (13):**
  - render, layout (no overflow at 320, 390 or 1440) and targets
  - contrast, eyebrows, type sizes, type faces and glyphs
  - slogans, repetition and chrome
  - copy budget: it failed at first, with 67 prose words at 390 against a limit of 60. The tagline and
    briefing were shortened (`index.ts:681-682`), and it now passes at 43 words.
  - motion
- **Failed (3), all in protected files:**
  - `casing` and `tracking`: the kit's uppercase, letter-spaced type, from `src/platform/shell.css`.
  - `share`: no favicon, description, `og:title` or `og:image`. `index.html` is a protected platform
    file. The game cannot reach the document, because the publisher's source check refuses page
    globals. These meta tags can only be added by the platform.
- **First screen at 390 wide** (`test/scratch/taste/shots/390.png`, viewed): the title, a one-line
  tagline, the briefing, the Steady/Fierce choice and the Play button are all on the first screen.

## Better Interface review (six domains)

| Domain | Status | What was checked and found |
| --- | --- | --- |
| Accessibility | Checked (partly) | Reduced motion turns off the new shakes (`index.ts:426,481,541`) and the pulsing danger glow (`overlay.ts:72`). The flood's closeness is shown three ways besides colour: the meter, the counter text ("22 m x2") and the rail line. Every action works from keyboard, touch and controller through the kit. Not done: a screen reader and a real controller. |
| Layout | Checked | Everything the game draws is placed from `kit.hud.layout()` every frame and clipped to the free area, including the new edge glows. Screenshots at 1280x720 and 390x844 show no overlap. |
| Writing | Checked | The same words are used everywhere: flood, lead, crest, Surge, smash. Each new ending has its own reason that says what to do ("Push forward, Surge and hit the green pads"). Tips appear when they become relevant: Surge at 230 m, the flood at 420 m, the crest the first time it happens. |
| Typography | Checked | No new canvas font sizes. The game still uses 12, 18 and 26 px in one family. |
| Colors | Checked | The new colours keep one job each: cyan-white for the flood, red for smashing, which is a red thing breaking. Contrast over the moving 3D scene was not measured. |
| UI | Checked | One finding, fixed: meter labels the kit never updated (below). |

### Findings and fixes

1. **HIGH**, fixed: a meter label that changes during a run never showed. The kit keeps the first
   label, so stage 1's surge label always read "1 of 3 ready", and the first stage 2 flood label
   always read "not loose yet". This was seen in the browser text. Labels are now fixed and the
   figures are in counters (`index.ts:609-613`).
2. **MEDIUM**, fixed: the first screen had 67 prose words. The tagline and briefing were shortened
   (`index.ts:681-682`).
3. **LOW**, fixed: the flood's light washed out the scene on the crest (screenshot). Its brightness
   was lowered from 30-120 to 20-70 (`flood.ts:150`).
4. **Open, protected files:** the kit's uppercase and tracked type, and the missing share metadata.

## Limits

- All browser checks used headless Chromium with software WebGL. Frame rate on real hardware, real
  phones, a real controller and the sound were not checked: the audio graph is built, but nothing
  was listened to.
- No human played a full 7,500 m run. Run length and whether it can be won come from the pacing
  model plus the shortened copies above.
- The flood's front is behind the camera until it is within about 5 m, so the player feels it
  through the HUD, the edge glow, the spray, the fog and the roar, not by seeing the wall.
- The verifier's "none" profile does not rebuild or run the game. These results are the worker's
  own.

Status: stage 2 complete, with the limits above.
