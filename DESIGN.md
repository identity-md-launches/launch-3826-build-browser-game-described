# Gutter Ball: design

This file records the design of the code as it is now. It is updated for stage 3 (finish): the final source.
Everything listed here lives in `src/game/`. The platform kit (`src/platform/`, `index.html`) is
protected and is described only where the game relies on it.

## Overview

Gutter Ball is a real-time 3D runner played in the browser. A glass marble rolls down an endless
neon storm drain. The player steers it all the way round the pipe, jumps gaps and barriers, threads
rings to raise a score multiplier, and tries to reach the outfall 7,500 m down. One crash ends the run.

Stage 2 added two mechanics that work with the first ones:

- **Surge smashes** (`obstacles.ts:357` `hit`). Every 5 rings threaded charges a Surge (up to 3). While
  a Surge lasts (1.6 s) the marble goes 1.4 times as fast. It breaks through grates, barriers and
  spinner blades for 150 points times the multiplier, and loses 10% of its speed on each one. It never
  gets past a gap.
- **The flood** (`flood.ts`). From 420 m, a wall of storm water chases the marble. The gap between them
  is the **lead**, at most 120 m. It is the run's health (`snapshot().health = lead / 120`).
  - Holding back costs lead. Pushing forward, a Surge and a boost pad win it back.
  - Under 32 m is **riding the crest**: every point counts double.
  - The flood runs at 0.90 to 1.05 times the marble's cruising speed from start to end (0.94 to 1.11
    on Fierce).
  - It pulses at 1.22 times for 6 s (7 s on Fierce) at each new neon section.
  - It runs 1.1 times harder over the last 900 m (`index.ts:48` `FINALE`).

  If the flood reaches the marble, the run is over.

The run is shaped like this:

1. **Opening, 0 to 420 m.** It teaches by play. The first 200 m hold only ring trails. Then come
   grates, gaps and barriers. A Surge tip appears at 230 m.
2. **The flood breaks loose at 420 m.** A tip says how to stay ahead of it.
3. **Rising pressure.** Each 1.5 km section is faster, twists harder and has more hazards, and the
   flood pulses at the start of each one.
4. **The peak.** In the last 900 m the flood runs harder, so the player has to push and spend saved
   Surges.
5. **The ending.** The marble rolls out of the outfall and the run is won.

A good run takes about 3.9 to 4.6 minutes on Steady and 3.4 to 3.8 on Fierce. These times come from
the pacing model, as recorded in VALIDATION.md.

Difficulty (`options`, `index.ts:685`):

| | Steady | Fierce |
| --- | --- | --- |
| Speed | 17 to 42 m/s | 19 to 48 m/s |
| Flood speed | 0.90 to 1.05 times cruising speed | 0.94 to 1.11 times cruising speed |
| Flood pulse | 6 s | 7 s |
| Hazards | Normal spacing | Tighter spacing, and more full-width walls |
| Surge charges at the start | 1 | 0 |

The look is a dark concrete pipe lit by colour-coded neon. Colour has fixed meanings: red is danger,
gold and white are rewards, green is speed. The neon colour of the pipe changes every 1.5 km (`world.ts:19` `ZONE_LENGTH`). Flood water is
cold white-cyan.
The kit draws all menus and read-outs. The game draws the 3D world, plus a thin progress rail and
short call-outs on the HUD canvas.

## Colors

The kit uses the game's theme for its screens (`src/game/index.ts:693`):

| Token | Value | Job |
| --- | --- | --- |
| `theme.accent` | `#2ef2ff` | Primary buttons, objective bar, focus (kit) |
| `theme.ink` | `#e8f6ff` | Text on kit screens |
| `theme.surface` | `#07060f` | Kit panel background |

Colours in the world (`src/game/world.ts`, `src/game/obstacles.ts`):

| Name | Value | Use |
| --- | --- | --- |
| `ZONES[0..4]` (`world.ts:15`) | `0x2ef2ff` cyan, `0xff3cc8` magenta, `0x9dff3a` acid, `0xff8a1f` sodium, `0x9b6bff` violet | Neon strips, neon ribs, lamps and the marble's trail. One colour per kilometre; the names are in `ZONE_NAMES` |
| Danger | `0xff2a3a` (`obstacles.ts:75`) | Grate edges, spinner hub, gap rims. Never used for anything safe |
| Grate bars | emissive `0xff4455` at 0.5 | Steel bars of grates and spinners |
| Barrier paint | `#ffc21a` on `#16130c` (`textures.ts` `hazardTexture`) | Low barriers that must be jumped |
| Low ring | `0xffd34d` (`obstacles.ts:80`) | Rings at rolling height |
| High ring | `0xc8f6ff` | Rings that need a jump |
| Boost | `0x3dff8a` (`obstacles.ts:83`) | Chevron pads |
| Skylight | `0x9fc8ff`, shaft `0x6f9cff` | Storm grates in the roof and their light |
| Outfall | `0xfff2d0`, ring `0xffe9a8` | The goal |
| Flood | foam `0x6fe8ff`, crest `0xc8fbff`, light `0x5fe6ff` (`flood.ts`) | The water chasing the marble. While it is close, the fog shifts to `0x07304a` (`index.ts:50`) |
| Fog / background | `0x06050f` / `0x040309` (`world.ts:65`) | Atmosphere |

The HUD canvas (`src/game/overlay.ts`, `src/game/index.ts`) uses these colours: the rail track is
`rgba(232, 246, 255, 0.22)`, the rail fill is the current zone's neon, the best mark is `#ffd34d`, the
outfall label is `#fff2d0`, and each call-out has its own colour (ring `#ffd34d`/`#c8f6ff`, surge
`#9ff8ff`, close shave `#ff8fa0`, boost `#5dff9a`, smash `#ff8f9a`, flood and crest `#5fe6ff`,
neutral or negative `#9aa3b5`). The flood is drawn on the rail as an 8 px `#5fe6ff` line under the
marble's dot (`overlay.ts:94`).

The free area also gets two kinds of edge glow (`overlay.ts:40` `edgeGlow`, `overlay.ts:72-73`):

- **Danger:** `rgb(60, 215, 255)`, which grows as the flood closes in on a crest.
- **A short flash** in the colour of what just happened: rings `255, 211, 77`, smash or crash
  `255, 80, 90`, Surge, pulse or flood `120, 240, 255`, boost `93, 255, 154` (`index.ts:51-55`).
  With reduced motion the flash is off (`index.ts:633`); the call-out and the sound still mark the event.

## Typography

The kit's screens use the kit's own type (`src/platform/shell.css`, protected): the system UI sans,
uppercase and letter-spaced. The game cannot change it.

The game's canvas text (`overlay.ts:29-31`) uses one family, `system-ui, -apple-system, Segoe UI,
sans-serif`, in three sizes:

| Role | Font |
| --- | --- |
| Rail labels ("Outfall", "Best") | 600 12px |
| Call-outs | 800 18px |
| Big call-outs (multiplier, Surge, Boost) | 800 26px, or 18px where the view is short (`room.tight`) |

Copy is sentence case and short. The same words are used throughout: grate, barrier, gap, ring,
multiplier, surge, boost, outfall.

## Layout and responsive behavior

- The kit places the objective (top left), two meters (bottom left: "Flood lead" and "Surge"), three
  counters (Flood, Multiplier, Score; `index.ts:609-613`) and, on touch screens, the pause button and
  the Jump and Surge buttons.
- The kit fixes a meter's label the first time it is shown, so the labels never change. Values that
  change go in counters, for example the Flood counter reads "Not loose", "84 m" or "22 m x2".
- The game places its own drawing from `kit.hud.layout()` on every frame, through `hudroom.ts`,
  inside `room.clear`, the free area with a margin. It clips to that area (`keepClear`), so nothing
  it draws can cover the kit's pieces.
- In a wide view, and on a phone on its side when the free area is more than 150 px tall
  (`overlay.ts:48`), the progress rail is vertical at the right of the free area. The outfall is at
  the top, there is a tick at every kilometre, and a gold mark shows the best distance.
- On an upright phone the rail runs along the top of the free area, with "Outfall" at its right end.
- Call-outs are centred in the free area, a third of the way down, and stack under one another.
- Camera: the vertical field of view is 66 to 80 degrees depending on speed, plus 7 while surging.
  On a view narrower than it is tall, the camera keeps at least 60 degrees across, up to 98 degrees
  vertical (`index.ts:149-151`), so the walls of the pipe stay in sight on an upright phone.

## Elevation and depth

All depth is in 3D. There is fog (`FogExp2`, density 0.011, or 0.016 on low quality). Tone-mapping
exposure is 0.86 (`index.ts:79`). On medium and high quality the picture goes through
`RenderPass`, bloom (`UnrealBloomPass` 0.42 / 0.4 / 0.95, `index.ts:349`), `OutputPass` and the
game's own grade pass (`grade.ts`, `index.ts:351`):

| Grade effect | Value |
| --- | --- |
| Vignette | up to 55% darker at the corners |
| Bottom band | up to 32% darker over the lowest 28% of the view, where the kit's meters and counters sit. Bright highlights there and at the edges are compressed, so the read-outs stay legible |
| Flood tint | a cold blue-green shift, up to 60%, as the flood closes in |
| Surge fringe | red and blue split at the edges while surging. Off with reduced motion |
| Film grain | 0.035, moving; 0.02 and still with reduced motion |

The uniforms are a typed object owned by `grade.ts` (`GradeUniforms`). The particle shader's scale is
set the same way (`particles.ts:54`).

**Weather.** The storm overhead strikes lightning every 7 to 18 s (`world.ts:207` `storm`). The roof
grates flare (emissive 1.6 to 6.6), their light shafts brighten, and the hemisphere light lifts from 0.08
to about 1, with a flicker. Thunder follows (`audio.ts:329`). With reduced motion, the flare is a soft
swell at a quarter of the strength and does not flicker. Rain falls through each roof grate, dust hangs
in the air ahead, and the floor's stream of water scrolls.

**Lights.** Neon ribs use emissive 1.7 and the pipe's neon strips 0.5 (`world.ts:55-57`). Three lamps
at the next neon ribs flicker around 9 (`world.ts:189`). A spotlight (intensity 24, `world.ts:81`) in
the roof opposite the marble casts the shadows of the marble, grates and barriers. Point lamps sit at
every neon rib, and the marble has its own light. The HUD canvas has no panels or cards, only lines,
dots and text with a soft shadow.

## Shapes

- The pipe is a 4 m radius tube, built from the centre line in `track.ts`. Steel ribs are placed every
  6 m, and a neon rib every 24 m.
- Danger has hard edges: grates are flat sectors with bar edges. Rewards are round: rings are
  tori 1.1 m across.
- Barriers are half-buried tori around the pipe.
- Gaps are black patches outlined with a red rim.

## Components

| Component | Source | Notes |
| --- | --- | --- |
| Track and frames | `track.ts` `Track` | `frame(s)`, `point(s, theta, radial)`, `orient(object, s)`, `sector(...)`. Place everything by distance and angle. Behind 0 m the pipe runs straight back (`track.ts:100`), so the chase camera has room at the start |
| Drain chunks | `world.ts` `World` | 24 m chunks are built ahead of the marble and taken down behind it, from one chunk behind the start (`world.ts:174`). Also handles lamps, skylights, the shadow spotlight, lightning (`storm`) and the outfall |
| Grade pass | `grade.ts` `makeGrade` | Vignette, bottom band, flood tint, surge fringe and grain after bloom. Typed uniforms |
| Obstacles | `obstacles.ts` `Obstacles` | Kinds: `grate`, `curb` (barrier), `gap`, `spinner`, `ring`, `boost`. Patterns get harder with distance. `sweep()` checks collisions, and `hit()` turns a collision during a Surge into a smash |
| Flood | `flood.ts` `Flood` | Five spinning foam discs, a glowing crest torus and a point light at the front. `speed()`, `advance()`, `draw()`, and `spot()` for spray |
| Marble | `marble.ts` `buildMarble` | Glass swirl, halo, light and rolling |
| Sound | `audio.ts` `createSound` | Sequenced music (tempo 118 to 160 with depth and Surge), continuous beds (roll, wind, rain, rumble, pad, flood roar) and an effect for every event, thunder included. All routed through a compressor to `kit.audio.out` |
| Overlay | `overlay.ts` `drawOverlay` | Progress rail with the flood line, call-outs, danger glow and flash. Handles reduced motion: the glow does not pulse |
| Particles | `particles.ts` `Particles` | One pool for the trail, rain, sparks, dust and bursts |

## Do's and don'ts

- Do place new things by (distance, angle, radial) through `Track`. Never place them by world x/y/z.
- Do keep the colour meanings: red is danger, gold or white is reward, green is speed.
- Do draw HUD canvas content only inside `hudRoom(layout).clear`, and read the layout every frame.
- Do honour `kit.reducedMotion`: no camera shake, no screen flash, no lightning flicker, no surge
  fringe or moving grain, a fixed field of view, and call-outs that do not move.
- Don't add a fourth canvas font size or a second font family.
- Don't change a meter's label after it is created, because the kit ignores the change. Use a counter.
- Do give every new action or hit a sound, a burst of particles, an edge flash and, if it is big, a
  camera shake (none with reduced motion).
- Don't add items, prices or locked content. `items.json` stays `{ "items": [] }`.
- To add an obstacle: add a `Kind`, a builder in `Obstacles`, a branch in `sweep()`, a pattern in
  `pick()`, and the crash title and reason in `finish()` in `index.ts`.
