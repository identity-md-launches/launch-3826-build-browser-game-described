# Gutter Ball, stage 3 (finish): how it was checked

## Scope

- **Changed:** `src/game/` only.
  - New file: `grade.ts`, the last post-processing pass.
  - Edited: `index.ts`, `world.ts`, `track.ts`, `audio.ts`, `marble.ts` and `particles.ts`.
- **Unchanged:** `src/game/items.json` is still `{ "items": [] }`. No file calls `kit.owns`, the Game
  has no `resume()`, and the definition has no `preview`. Nothing is sold, priced, locked, marked
  premium or promised for later. No dependency, asset file, platform file or config file was added or
  edited. `index.html`, `package.json` and the lockfile are as they were.
- **Also delivered:**
  - `dist/`, rebuilt from the final source and force-added, because the template's `.gitignore`
    ignores it. The ignore file is unchanged.
  - `DESIGN.md`, updated for the final source.
  - This file.
  - The README section on installing, previewing and rebuilding.

## What stage 3 changed

| Area | Change | Where |
| --- | --- | --- |
| Bug, every run's first seconds | The track clamped any distance below 0 m to 0, so at the start of a run the chase camera (5.2 m behind) sat on top of the marble, inside the first neon rib. The marble filled the bottom of the screen and a white arc covered the view (seen in the 390x844 screenshot at 1 m). The pipe now runs straight back behind 0 m, and one chunk is built behind the start. | `track.ts:100`, `world.ts:174` |
| Readability | The near floor and walls blew out to white behind the kit's meters and counters, so on the upright phone "Flood", "Multiplier" and "Score" were hard to read. Fixed with a grade pass and lower glow (next two rows). | `grade.ts` |
| Look: grade pass | Runs after bloom. It adds a vignette, darkens the bottom band and compresses highlights there, shifts to a cold tint as the flood closes in, splits colour at the edges while surging, and adds film grain. Its uniforms are a typed object owned by the game. | `grade.ts`, `index.ts:351-359` |
| Look: contrast | Bloom 0.5 to 0.42, exposure 0.92 to 0.86, neon ribs emissive 2.2 to 1.7, pipe neon strips 0.7 to 0.5, lamps 12 to 9, roof spotlight 30 to 24, marble light 5-17 to 4-14. | `index.ts:79,349`, `world.ts:55-57,81,189`, `marble.ts` |
| Atmosphere: storm | Lightning every 7 to 18 s: the roof grates flare, the light shafts brighten and the whole drain lifts out of the dark, followed by thunder (a crack, then a long low roll). | `world.ts:207` `storm`, `audio.ts:329` |
| Reduced motion | No edge flashes, so no screen flashes. Lightning is a soft swell with no flicker. No surge colour fringe, and the grain stands still. Shake and the field-of-view kick were already off. | `index.ts:358,633`, `world.ts:207`, `grade.ts` |
| Source rule | `particles.ts` set its shader scale through `material.uniforms`, which the rules refuse. The publisher's checker had not flagged it. It now goes through a typed object of its own. | `particles.ts:54` |

Already in place from stages 1 and 2, and checked again in this stage's screenshots:

- shadows from a roof spotlight (marble, grates, barriers)
- fog, rain through the roof grates, dust, sparks and spray
- textured concrete with bump and neon, a swirled glass marble with clearcoat, and animated foam and water
- a continuous music and ambience bed with effects on every event
- `kit.quality`:
  - low: no shadows, no post-processing, fewer particles, shorter draw distance and fewer segments
  - medium: 512 shadow map
  - high: 1024 shadow map and 4x MSAA

## Commands run on the final source

| Command | Result |
| --- | --- |
| `npm ci` | Installed from the lockfile. No change to `package.json` or `package-lock.json` |
| `npx tsc --noEmit -p .` | Exit 0, no output |
| `npm run build` | `source check: src/game is clean (13 files)`, then `vite build`: `dist/index.html`, `dist/assets/index-*.js` (about 786 kB, 213 kB gzip) and `dist/assets/index-*.css`. Asset URLs are relative (`./assets/...`) |
| `node test/scratch/play.mjs` (Playwright 1.x, headless Chromium with SwiftShader software WebGL, serving `dist/`) | See below |
| The design probe (taste@1) | See below |

## Play checks in the browser (headless, software WebGL)

This machine has 2 CPU cores and no GPU. Software WebGL draws only about one frame a second at
1280x720, so a run covers only 20 to 40 m in 45 s of real time. **Frame rate on real hardware was
not measured.** What was measured:

- The scene draws 64,000 to 78,000 triangles in 91 to 112 draw calls (`window.__gameState()`), well
  above "several thousand".
- Shadows are on at the default quality.
- The kit's audio meter reads a peak of 0.05 to 0.13 on the title and in play, so sound is coming out.
  Nothing was listened to.

Every run below started from the title's Play button.

| Size and input | What was done | What was seen (screenshots viewed) |
| --- | --- | --- |
| 1280x720, keyboard | Arrows, Space and Shift in turn | Objective at the top left, rail at the right, meters at the bottom left, counters at the bottom right, and the start notice at the bottom centre. Nothing overlaps or is cut off. After the fixes, the floor under the counters is dark enough to read them |
| 390x844, touch | Tap Play | Objective, pause, the rail along the top, then Jump and Surge, the meters and the counters along the bottom. No overlap. Before the fix the counters' labels were lost against a white floor. After it, every label reads |
| 844x390, touch | Tap Play | Counters in the top row, the rail vertical at the right above the buttons, meters at the bottom left. No overlap. A lightning flare showed under a roof grate |

- **Console:** the only message in any run was the kit's own warning that `PCFSoftShadowMap` is
  replaced by `PCFShadowMap`. It comes from `src/platform/kit/kit.ts:104`, which is protected. There
  were no errors.
- **Network:** no request left `localhost` in any run.
- **Endings:** the endings, the win, the flood, Surge smashing and Fierce were played through in stage 2
  (recorded in git history, commit `e09d4ca`). Stage 3 did not change those rules. They were not played
  again here, because software rendering is too slow to reach them.

## Design probe (taste@1) on the export

The pinned probe stopped at its own 3-minute limit on this machine ("the measurement did not finish
within three minutes"). It was run again from a copy in `test/scratch/`, with the limit raised to
560 s and Playwright's default timeouts lengthened. Nothing else in the copy was changed.

- **Passed (13):**
  - render, layout (no horizontal scroll at 320, 390 or 1440, no overlaps, nothing cut off)
  - targets
  - contrast (18 text boxes over the canvas could not be measured)
  - eyebrows, type sizes, type faces and glyphs
  - slogans, repetition and chrome
  - copy budget (43 prose words on the first screen)
  - motion
- **Failed (3), all in protected files:**
  - `casing` and `tracking`: the kit's uppercase, letter-spaced type, from `src/platform/shell.css`.
  - `share`: no favicon, description, `og:title` or `og:image`. `index.html` is protected platform
    code (TEMPLATE_RULES.md line 33), and the game rules forbid editing any file outside `src/game`.
    The game cannot reach the document either. The title is the kit's. These tags have to come from
    the platform.
- **First screen at 390 wide** (`390.png`, viewed) shows:
  - the title "Gutter Ball" and the tagline
  - the three-sentence briefing
  - the Steady and Fierce choice
  - the Play button

## Better Interface review (six domains)

| Domain | Status | What was checked and found |
| --- | --- | --- |
| Accessibility | Checked (partly) | Reduced motion now turns off the edge flashes, the lightning flicker, the surge fringe and the moving grain. The kit asks for "no screen flashes", and stage 2 still flashed. The flood's closeness is shown by the meter, the counter text and the rail, not by colour alone. Not done: a screen reader and a real controller. |
| Layout | Checked | Everything the game draws is placed from `kit.hud.layout()` each frame and clipped to the free area. Screenshots at all three sizes show no overlap and nothing cut off. The probe found no overflow at 320, 390 or 1440. |
| Writing | Checked | Title, tagline and briefing are final (`index.ts:690-692`). The tagline is one line and the briefing is three sentences with the goal and the rule "one crash ends the run". The new thunder needs no words. |
| Typography | Checked | No new canvas sizes: the game still draws 12, 18 and 26 px in one family. The kit's casing and tracking are protected. |
| Colors | Checked | Finding below: read-outs over a blown-out floor. The colour meanings are unchanged. Lightning uses the skylight's existing cold blue. |
| UI | Checked | Finding below: the camera inside the first rib at the start of every run. |

### Findings and fixes

1. **HIGH**, fixed: at the start of every run the camera sat on the marble, inside the first neon rib
   (`track.ts` clamped negative distances). Seen in the 390x844 and 1280x720 screenshots. Fixed at
   `track.ts:100` and `world.ts:174`. The new screenshots show the marble at its normal size.
2. **HIGH**, fixed: counters and meters were hard to read over a white floor on the upright phone. Fixed
   by the grade pass's bottom band and highlight compression (`grade.ts`), and by lower bloom, glow and
   light (table above). Checked in a new 390x844 screenshot. On low quality there is no grade pass;
   the lower glow still applies there, and low quality has no bloom.
3. **MEDIUM**, fixed: screen flashes were still drawn with reduced motion (`index.ts:633`).
4. **MEDIUM**, fixed: `material.uniforms` was used in `particles.ts`, which the source rules refuse.
5. **Open, protected files:** the kit's uppercase, tracked type and the missing share metadata.

## Limits

- **Frame rate:** 30 fps at 1280x720 on a mid-range laptop could not be measured here, because there
  is no GPU. The budget the scene was held to:
  - about 75,000 triangles and about 110 draw calls
  - one 512 or 1024 shadow map
  - bloom at half resolution, plus one full-screen grade pass
  - up to 1,800 particles in one draw

  The kit also lowers the resolution by itself when frames are slow. The low setting turns off shadows
  and post-processing.
- **Not checked by hand:** real phones, a real controller and the sound itself.
- **Not played again:** no full 7,500 m run was played in this stage. Run length and the win come from
  stage 2's pacing model and shortened copies.
- **Verifier:** the "none" profile does not rebuild or run the game. These results are the worker's own.

Status: stage 3 complete, with the limits above.
