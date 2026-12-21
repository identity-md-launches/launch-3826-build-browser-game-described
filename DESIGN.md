# Gutter Ball: design

This file records the design of the code as it is now, so that later work (stage 2 and 3) fits with it.
Everything listed here lives in `src/game/`. The platform kit (`src/platform/`, `index.html`) is
protected and is described only where the game relies on it.

## Overview

Gutter Ball is a real-time 3D runner played in the browser. A glass marble rolls down an endless
neon storm drain. The player steers it all the way round the pipe, jumps gaps and barriers, threads
rings to raise a score multiplier, and tries to reach the outfall 5,000 m down. One crash ends the run.

The look is a dark concrete pipe lit by colour-coded neon. Colour has fixed meanings: red is danger,
gold and white are rewards, green is speed. The neon colour of the pipe changes every kilometre.
The kit draws all menus and read-outs. The game draws the 3D world, plus a thin progress rail and
short call-outs on the HUD canvas.

## Colors

The kit uses the game's theme for its screens (`src/game/index.ts:536`):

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
| Fog / background | `0x06050f` / `0x040309` (`world.ts:65`) | Atmosphere |

The HUD canvas (`src/game/overlay.ts`, `src/game/index.ts`) uses these colours: the rail track is
`rgba(232, 246, 255, 0.22)`, the rail fill is the current zone's neon, the best mark is `#ffd34d`, the
outfall label is `#fff2d0`, and each call-out has its own colour (ring `#ffd34d`/`#c8f6ff`, surge
`#9ff8ff`, close shave `#ff8fa0`, boost `#5dff9a`, neutral or negative `#9aa3b5`).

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

## Layout

- The kit places the objective (top left), the surge meter (bottom left), the counters (multiplier,
  speed, score) and, on touch screens, the pause and action buttons.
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

All depth is in 3D. There is fog (`FogExp2`, density 0.011, or 0.016 on low quality). Bloom
(`UnrealBloomPass` 0.5 / 0.45 / 0.95, `index.ts:282`) runs on medium and high quality. A spotlight in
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
| Track and frames | `track.ts` `Track` | `frame(s)`, `point(s, theta, radial)`, `orient(object, s)`, `sector(...)`. Place everything by distance and angle |
| Drain chunks | `world.ts` `World` | 24 m chunks are built ahead of the marble and taken down behind it. Also handles lamps, skylights, the shadow spotlight and the outfall |
| Obstacles | `obstacles.ts` `Obstacles` | Kinds: `grate`, `curb` (barrier), `gap`, `spinner`, `ring`, `boost`. Patterns get harder with distance; `sweep()` checks collisions |
| Marble | `marble.ts` `buildMarble` | Glass swirl, halo, light and rolling |
| Sound | `audio.ts` `createSound` | Sequenced music, ambience beds and effects, all routed to `kit.audio.out` |
| Overlay | `overlay.ts` `drawOverlay` | Progress rail and call-outs; handles reduced motion |
| Particles | `particles.ts` `Particles` | One pool for the trail, rain, sparks, dust and bursts |

## Do's and don'ts

- Do place new things by (distance, angle, radial) through `Track`. Never place them by world x/y/z.
- Do keep the colour meanings: red is danger, gold or white is reward, green is speed.
- Do draw HUD canvas content only inside `hudRoom(layout).clear`, and read the layout every frame.
- Do honour `kit.reducedMotion`: no camera shake, a fixed field of view, and call-outs that do not move.
- Don't add a fourth canvas font size or a second font family.
- Don't add items, prices or locked content. `items.json` stays `{ "items": [] }`.
- To add an obstacle: add a `Kind`, a builder in `Obstacles`, a branch in `sweep()`, a pattern in
  `pick()`, and the crash title and reason in `finish()` in `index.ts`.
