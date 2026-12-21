// Gutter Ball: steer a glass marble down a neon storm drain that twists
// tighter and runs faster the deeper it goes. Roll round the grates, jump the
// gaps and barriers, thread the rings to raise the multiplier, and reach the
// outfall seven and a half kilometres down. One crash ends the run; beat your
// best distance.
//
// Three things pull on each other. Rings raise the multiplier and every fifth
// one charges a Surge. A Surge is speed, and while it lasts the marble smashes
// through grates, barriers and spinner blades (never gaps). And from 420 m a
// flood chases the marble down the drain: holding back to line up a dodge
// costs lead, pushing forward, Surges and boost pads win it back, riding close
// to its crest doubles the points, and if it reaches the marble the run is over.
// The flood surges at every new neon section and runs hardest in the last
// stretch, so the run builds to its peak just before the outfall.
//
// This file is the rules of the run. The pipe's shape is in track.ts, the
// drain's look in world.ts, what is in the way in obstacles.ts, the marble in
// marble.ts, sound in audio.ts, the HUD drawing in overlay.ts and every
// texture in textures.ts.
//
// The game has no items: src/game/items.json is an empty list, nothing here
// asks kit.owns, and there is no resume() and no preview.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import type { Game, GameDefinition, InputState, Kit, RunOptions } from '../platform/kit/types';
import { createSound } from './audio';
import { makeGrade } from './grade';
import { buildMarble } from './marble';
import { CREST, Flood, MAX_LEAD, RELEASE_AT } from './flood';
import { MARBLE, Obstacles, type Kind, type Sweep } from './obstacles';
import { clearOverlay, drawOverlay, type Callout } from './overlay';
import { Particles } from './particles';
import { GOAL, RADIUS, Track, makeFrame, wrap } from './track';
import { World, ZONES, ZONE_LENGTH, ZONE_NAMES, zoneOf } from './world';

type Ending = Kind | 'flood';

const GRAVITY = 24;
const JUMP = 7.8;
const STEER = 2.7;
const SURGE_TIME = 1.6;
const MAX_CHARGES = 3;
const RINGS_PER_CHARGE = 5;
const MAX_MULT = 8;
/** Where the last, hardest stretch begins: the flood runs harder from here to the outfall. */
const FINALE = GOAL - 900;
const FOG = new THREE.Color(0x06050f);
const FOG_FLOOD = new THREE.Color(0x07304a);
const GOLD = '255, 211, 77';
const RED = '255, 80, 90';
const CYAN = '120, 240, 255';
const GREEN = '93, 255, 154';

function commas(n: number): string {
  const text = String(Math.floor(Math.max(0, n)));
  let outText = '';
  for (let i = 0; i < text.length; i += 1) {
    if (i > 0 && (text.length - i) % 3 === 0) outText += ',';
    outText += text.charAt(i);
  }
  return outText;
}

function clock(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
}

function cssColor(hex: number): string {
  return `#${hex.toString(16).padStart(6, '0')}`;
}

function setup(kit: Kit): Game {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(70, 16 / 9, 0.1, 420);
  kit.renderer.toneMappingExposure = 0.86;

  const track = new Track();
  track.reset(1);
  const world = new World(kit, scene, track);
  world.reset();
  const obstacles = new Obstacles(kit, scene, track);
  const particles = new Particles(kit.quality === 'low' ? 700 : 1800);
  scene.add(particles.points);
  const flood = new Flood(kit, scene, track);
  const marble = buildMarble(kit);
  scene.add(marble.group);
  const sound = createSound(kit);

  // ---- the run ---------------------------------------------------------------
  let fierce = false;
  let s = 0;
  let prevS = 0;
  let theta = 0;
  let omega = 0;
  let height = 0;
  let vh = 0;
  let grounded = true;
  let speed = 0;
  let surgeT = 0;
  let boostT = 0;
  let charges = 1;
  let towardCharge = 0;
  let rings = 0;
  let mult = 1;
  let bestMult = 1;
  let score = 0;
  let shaves = 0;
  let jumps = 0;
  let time = 0;
  let crashT = -1;
  let crashKind: Ending | null = null;
  let over = false;
  let won = false;
  let started = false;
  let progress = 0;
  let health = 1;
  let jumpBuffer = 0;
  let camTheta = 0;
  let lookY = 0;
  let shake = 0;
  let zone = 0;
  let bestDistance = 0;
  let warnedEnd = false;
  let fov = 70;
  let lead = MAX_LEAD;
  let crest = false;
  let crestTime = 0;
  let closest = MAX_LEAD;
  let smashes = 0;
  let flash = 0;
  let flashColor = GOLD;
  let taughtSurge = false;
  let taughtCrest = false;
  let finale = false;
  const callouts: Callout[] = [];
  const sweep: Sweep = { crash: null, threaded: [], missed: 0, boost: false, shaves: 0, smashed: [] };

  const frame = makeFrame();
  const at = new THREE.Vector3();
  const look = new THREE.Vector3();
  const up = new THREE.Vector3();
  const axis = new THREE.Vector3();
  const side = new THREE.Vector3();
  const tmp = new THREE.Vector3();
  const neon = new THREE.Color();
  const viewSize = new THREE.Vector2();

  const topSpeed = (): number => (fierce ? 48 : 42);
  const baseSpeed = (where: number): number => {
    const t = Math.min(1, Math.max(0, where / GOAL));
    return fierce ? 19 + 29 * t : 17 + 25 * t;
  };
  const lit = (rgb: string, amount = 1) => {
    flash = Math.max(flash, amount);
    flashColor = rgb;
  };
  const closeness = (): number => (flood.released && crashKind !== 'flood' ? 1 - Math.min(1, Math.max(0, lead) / MAX_LEAD) : crashKind === 'flood' ? 1 : 0);
  const bestKey = (): string => (fierce ? 'bestFierce' : 'bestSteady');

  const callout = (text: string, color: string, big = false) => {
    callouts.unshift({ text, color, age: 0, big });
    if (callouts.length > 4) callouts.length = 4;
  };

  const placeCamera = (dt: number, snap: boolean) => {
    const k = snap ? 1 : Math.min(1, dt * 7);
    camTheta = wrap(camTheta + wrap(theta - camTheta) * k);
    const lift = Math.max(0, height) * 0.45;
    track.point(s - 5.2, camTheta, RADIUS - 2.6 - lift - lookY * 0.9, camera.position);
    track.point(s + 8, camTheta, RADIUS - 1.5 - lift * 0.5 - lookY * 1.6, look);
    track.frame(s, frame);
    Track.outward(frame, camTheta, up).negate();
    camera.up.copy(up);
    if (shake > 0.001) {
      if (!kit.reducedMotion) {
        camera.position.x += (Math.random() - 0.5) * shake;
        camera.position.y += (Math.random() - 0.5) * shake;
        camera.position.z += (Math.random() - 0.5) * shake;
      }
      shake *= Math.max(0, 1 - dt * 6);
    }
    camera.lookAt(look);
    const frac = Math.min(1, speed / topSpeed());
    let want = kit.reducedMotion ? 72 : 66 + frac * 14 + (surgeT > 0 ? 7 : 0);
    // On a tall, narrow view keep at least about 60 degrees across, so the pipe's walls stay in sight.
    if (camera.aspect < 1) want = Math.min(98, Math.max(want, (2 * Math.atan(Math.tan((30 * Math.PI) / 180) / camera.aspect) * 180) / Math.PI));
    fov += (want - fov) * (snap ? 1 : Math.min(1, dt * 4));
    camera.fov = fov;
    camera.updateProjectionMatrix();
  };

  /** Put the marble where the run says, roll it, and keep the drain built around it. */
  const placeMarble = (dt: number, ds: number) => {
    track.frame(s, frame);
    Track.place(frame, theta, RADIUS - MARBLE - height, marble.group.position);
    Track.outward(frame, theta, tmp).negate();
    axis.crossVectors(tmp, frame.t).normalize();
    marble.roll(axis, ds);
    side.set(frame.n.x * Math.sin(theta) + frame.b.x * Math.cos(theta), frame.n.y * Math.sin(theta) + frame.b.y * Math.cos(theta), frame.n.z * Math.sin(theta) + frame.b.z * Math.cos(theta));
    axis.crossVectors(tmp, side).normalize();
    marble.roll(axis, omega * (RADIUS - MARBLE) * dt);
    world.zoneColor(s, neon);
    marble.setGlow(surgeT > 0 ? 2 : boostT > 0 ? 1.6 : 1, neon);
  };

  const ambient = (dt: number) => {
    // A short neon trail behind the marble.
    const trail = surgeT > 0 ? 4 : 2;
    for (let i = 0; i < trail; i += 1) {
      particles.emit({
        x: marble.group.position.x + (Math.random() - 0.5) * 0.3, y: marble.group.position.y + (Math.random() - 0.5) * 0.3, z: marble.group.position.z + (Math.random() - 0.5) * 0.3,
        vx: 0, vy: 0, vz: 0, life: 0.3 + Math.random() * 0.2, size: surgeT > 0 ? 0.42 : 0.28, r: neon.r * 1.6, g: neon.g * 1.6, b: neon.b * 1.6,
      });
    }
    // Rain through the storm grates in the roof.
    for (const sl of world.skylights) {
      if (sl < s - 6 || sl > s + 80) continue;
      if (Math.random() > dt * 40) continue;
      track.frame(sl + (Math.random() - 0.5) * 3.5, frame);
      Track.place(frame, Math.PI + (Math.random() - 0.5) * 0.7, RADIUS - 0.1, at);
      particles.emit({ x: at.x, y: at.y, z: at.z, vx: -frame.n.x * 12, vy: -frame.n.y * 12, vz: -frame.n.z * 12, life: 0.62, size: 0.08, r: 0.55, g: 0.75, b: 1.1 });
    }
    // Motes hanging in the air ahead, for the sense of speed.
    if (Math.random() < dt * 30) {
      track.point(s + 25 + Math.random() * 40, Math.random() * Math.PI * 2, 0.5 + Math.random() * 3, at);
      particles.emit({ x: at.x, y: at.y, z: at.z, vx: 0, vy: 0, vz: 0, life: 2, size: 0.07, r: neon.r * 0.6, g: neon.g * 0.6, b: neon.b * 0.6 });
    }
    // Sparks where the marble grinds as it carves hard.
    if (grounded && crashT < 0 && Math.abs(omega) > 2.1 && Math.random() < dt * 40) {
      track.frame(s, frame);
      Track.place(frame, theta, RADIUS - 0.05, at);
      particles.emit({
        x: at.x, y: at.y, z: at.z,
        vx: -frame.t.x * speed * 0.15 + (Math.random() - 0.5) * 2, vy: -frame.t.y * speed * 0.15 + (Math.random() - 0.5) * 2, vz: -frame.t.z * speed * 0.15 + (Math.random() - 0.5) * 2,
        life: 0.35, size: 0.12, r: 2.4, g: 1.4, b: 0.5, drag: 2,
      });
    }
  };

  const common = (dt: number, playing: boolean) => {
    world.update(dt, s, theta, time);
    if (world.storm(dt, kit.reducedMotion)) sound.play('thunder');
    flood.draw(time, lead);
    const near = closeness();
    if (scene.fog instanceof THREE.FogExp2) scene.fog.color.copy(FOG).lerp(FOG_FLOOD, near * near);
    // Spray thrown ahead of the flood: it overtakes the marble when the water is close.
    if (flood.released && lead < 60 && Math.random() < dt * 90 * (1 - Math.max(0, lead) / 60)) {
      track.frame(Math.max(0, flood.front), frame);
      flood.spot(at);
      const v = speed + 12 + Math.random() * 10;
      particles.emit({
        x: at.x, y: at.y, z: at.z, vx: frame.t.x * v, vy: frame.t.y * v, vz: frame.t.z * v,
        life: 1.4 + Math.random() * 0.8, size: 0.12 + Math.random() * 0.16, r: 0.6, g: 1.7, b: 2.4,
      });
    }
    flash = Math.max(0, flash - dt * 3);
    obstacles.animate(dt, time);
    ambient(dt);
    kit.renderer.getDrawingBufferSize(viewSize);
    particles.update(dt, viewSize.y, camera.fov);
    sound.update(dt, { speed: Math.min(1, speed / topSpeed()), grounded, surging: surgeT > 0, playing, depth: Math.min(1, s / GOAL), flood: near });
    for (const c of callouts) c.age += dt;
    while (callouts.length > 0 && callouts[callouts.length - 1].age > 1.3) callouts.pop();
  };

  const finish = (win: boolean) => {
    over = true;
    won = win;
    const distance = Math.floor(Math.min(s, GOAL));
    const previous = Number(kit.store.get(bestKey())) || 0;
    const record = distance > previous;
    bestDistance = Math.max(previous, distance);
    kit.store.set(bestKey(), bestDistance);
    const titles: Record<Ending, string> = {
      flood: 'Swept away by the flood',
      grate: 'Caught on a grate', curb: 'Clipped a barrier', gap: 'Down the gap', spinner: 'Chopped by a spinner', ring: 'Run over', boost: 'Run over',
    };
    const reasons: Record<Ending, string> = {
      flood: 'The storm water caught the marble. Push forward, Surge and hit the green pads to keep your lead.',
      grate: 'The marble hit the bars of a storm grate and shattered.',
      curb: 'The marble hit a barrier across the drain. Jump the yellow and black.',
      gap: 'The floor fell away and the marble dropped into the dark. Jump the red-rimmed gaps.',
      spinner: 'A spinning grate blade caught the marble. Time the gap between the blades.',
      ring: 'The run is over.',
      boost: 'The run is over.',
    };
    const results = [
      { label: 'Distance', value: `${commas(distance)} m${record ? ' (new best)' : ''}` },
      { label: 'Best distance', value: `${commas(bestDistance)} m` },
      { label: 'Rings threaded', value: String(rings) },
      { label: 'Top multiplier', value: `x${bestMult}` },
      { label: 'Grates smashed', value: String(smashes) },
      { label: 'Close shaves', value: String(shaves) },
      { label: 'Closest the flood came', value: flood.released ? `${Math.max(0, Math.round(closest))} m` : 'Not loose yet' },
      { label: 'Time', value: clock(time) },
    ];
    if (win) {
      kit.end({ won: true, title: 'Out through the outfall', reason: `Seven and a half kilometres of storm drain, ahead of the flood all the way, at up to ${Math.round(topSpeed() * 3.6 * 1.4)} km/h.`, results });
    } else {
      const kind = crashKind ?? 'grate';
      kit.end({ won: false, title: titles[kind], reason: reasons[kind], results });
    }
  };

  const crash = (kind: Ending) => {
    crashT = 0;
    crashKind = kind;
    health = 0;
    surgeT = 0;
    if (kind === 'flood') {
      sound.play('caught');
      const p = marble.group.position;
      particles.burst(p.x, p.y, p.z, 90, 10, 1.2, 0.3, 0.6, 1.8, 2.6, 0);
      marble.group.visible = false;
      shake = kit.reducedMotion ? 0 : 0.5;
      lit(CYAN, 1);
    } else if (kind === 'gap') {
      sound.play('fall');
      grounded = false;
      vh = -2;
    } else {
      sound.play('crash');
      marble.group.visible = false;
      const p = marble.group.position;
      particles.burst(p.x, p.y, p.z, 60, 9, 1.1, 0.28, 0.4, 2.2, 2.4, 0);
      particles.burst(p.x, p.y, p.z, 40, 7, 0.9, 0.22, 2.4, 0.5, 2, 0);
      particles.burst(p.x, p.y, p.z, 30, 11, 0.7, 0.16, 2.4, 2.4, 2.4, 0);
      shake = kit.reducedMotion ? 0 : 0.7;
      lit(RED, 1);
    }
  };

  // ---- drawing, with bloom on everything that glows ----------------------------
  let composer: EffectComposer | null = null;
  const grade = makeGrade();
  const sized = new THREE.Vector2();
  let composedAt = '';
  const render = (renderer: THREE.WebGLRenderer) => {
    if (kit.quality === 'low') { renderer.render(scene, camera); return; }
    renderer.getDrawingBufferSize(sized);
    if (!composer) {
      const target = new THREE.WebGLRenderTarget(sized.x, sized.y, { type: THREE.HalfFloatType, samples: kit.quality === 'high' ? 4 : 0 });
      composer = new EffectComposer(renderer, target);
      composer.addPass(new RenderPass(scene, camera));
      composer.addPass(new UnrealBloomPass(new THREE.Vector2(sized.x / 2, sized.y / 2), 0.42, 0.4, 0.95));
      composer.addPass(new OutputPass());
      composer.addPass(new ShaderPass(grade.material));
    }
    const key = `${sized.x}x${sized.y}`;
    if (key !== composedAt) { composedAt = key; composer.setSize(sized.x, sized.y); }
    grade.uniforms.time.value = kit.reducedMotion ? 0 : time;
    grade.uniforms.grain.value = kit.reducedMotion ? 0.02 : 0.035;
    grade.uniforms.flood.value = closeness();
    grade.uniforms.fringe.value = kit.reducedMotion || surgeT <= 0 ? 0 : Math.min(1, surgeT / SURGE_TIME + 0.3);
    composer.render();
  };

  const game: Game = {
    scene,
    camera,
    render,
    start(options: RunOptions) {
      fierce = options.difficulty === 'fierce';
      const seed = 1 + Math.floor(Math.random() * 1000000);
      track.reset(seed);
      world.reset();
      obstacles.reset(seed, fierce);
      flood.reset();
      particles.clear();
      s = 0; prevS = 0; theta = 0; omega = 0; height = 0; vh = 0; grounded = true;
      speed = baseSpeed(0) * 0.6; surgeT = 0; boostT = 0; charges = fierce ? 0 : 1; towardCharge = 0;
      rings = 0; mult = 1; bestMult = 1; score = 0; shaves = 0; jumps = 0; time = 0;
      crashT = -1; crashKind = null; over = false; won = false; started = true;
      progress = 0; health = 1; jumpBuffer = 0; camTheta = 0; lookY = 0; shake = 0; zone = 0; warnedEnd = false;
      lead = MAX_LEAD; crest = false; crestTime = 0; closest = MAX_LEAD; smashes = 0; flash = 0;
      taughtSurge = false; taughtCrest = false; finale = false;
      callouts.length = 0;
      marble.group.visible = true;
      bestDistance = Number(kit.store.get(bestKey())) || 0;
      obstacles.fill(260, baseSpeed);
      placeMarble(0, 0);
      placeCamera(0, true);
      sound.play('start');
      kit.hud.crosshair(false);
      kit.hud.say(bestDistance > 0
        ? `Steer round red grates, jump gaps and barriers, thread gold rings. Best: ${commas(bestDistance)} m.`
        : 'Steer round red grates, jump gaps and barriers, thread gold rings for a multiplier.', 6);
    },
    update(dt: number, input: InputState) {
      time += dt;
      if (crashT >= 0) {
        crashT += dt;
        if (crashKind === 'flood') {
          lead = flood.advance(dt, s, speed + 25);
          speed *= Math.max(0, 1 - dt * 2);
          s += speed * dt;
        } else if (crashKind === 'gap') {
          vh -= GRAVITY * dt;
          height += vh * dt;
          speed *= Math.max(0, 1 - dt * 2);
          s += speed * dt;
          placeMarble(dt, speed * dt);
        } else {
          speed *= Math.max(0, 1 - dt * 6);
        }
        placeCamera(dt, false);
        common(dt, true);
        clearOverlay(kit.hud.canvas);
        if (crashT > 1.2 && !over) finish(false);
        return;
      }

      // Steering: the stick or keys carve round the pipe; looking turns it directly.
      const air = grounded ? 1 : 0.7;
      const frac = Math.min(1, speed / topSpeed());
      const steer = Math.max(-1, Math.min(1, input.move.x));
      omega += (steer * STEER * (1 + 0.3 * frac) * air - omega) * Math.min(1, dt * 12);
      theta = wrap(theta + omega * dt + input.look.x * 1.1);
      lookY = Math.max(-0.6, Math.min(0.6, lookY + input.look.y * 0.8));
      lookY *= Math.max(0, 1 - dt * 0.8);

      // Pace: forward pushes, back holds off. Surge and boost pads add on top.
      const throttle = 1 + (input.move.y > 0 ? 0.15 : 0.3) * input.move.y;
      if (input.pressed('dash')) {
        if (charges > 0 && surgeT <= 0) {
          charges -= 1;
          surgeT = SURGE_TIME;
          sound.play('surge');
          callout('Surge: smash through', '#9ff8ff', true);
          lit(CYAN, 0.8);
          shake = Math.max(shake, kit.reducedMotion ? 0 : 0.15);
          const p = marble.group.position;
          particles.burst(p.x, p.y, p.z, 40, 8, 0.5, 0.22, 0.8, 2.2, 2.6, 0);
        } else {
          sound.play('miss');
          callout(surgeT > 0 ? 'Already surging' : 'No surge ready: thread rings', '#9aa3b5');
        }
      }
      surgeT = Math.max(0, surgeT - dt);
      boostT = Math.max(0, boostT - dt);
      const target = baseSpeed(s) * throttle * (surgeT > 0 ? 1.4 : 1) * (boostT > 0 ? 1.2 : 1);
      speed += (target - speed) * Math.min(1, dt * (target > speed ? 2.2 : 3));
      prevS = s;
      s += speed * dt;

      // Jumping, with a short buffer so a press just before landing still counts.
      if (input.pressed('jump')) jumpBuffer = 0.14;
      jumpBuffer -= dt;
      if (grounded && jumpBuffer > 0) {
        vh = JUMP;
        grounded = false;
        jumpBuffer = 0;
        jumps += 1;
        sound.play('jump');
        track.frame(s, frame);
        Track.place(frame, theta, RADIUS - 0.05, at);
        particles.burst(at.x, at.y, at.z, 12, 3, 0.4, 0.14, neon.r * 2, neon.g * 2, neon.b * 2, 0);
      }
      if (!grounded) {
        vh -= GRAVITY * dt;
        height += vh * dt;
        if (height <= 0) {
          height = 0;
          grounded = true;
          if (vh < -3) {
            sound.play('land');
            track.frame(s, frame);
            Track.place(frame, theta, RADIUS - 0.05, at);
            particles.burst(at.x, at.y, at.z, 16, 4, 0.35, 0.12, 2.2, 1.6, 0.8, 0);
          }
          vh = 0;
        }
      }

      // What the marble met.
      obstacles.fill(s + 260, baseSpeed);
      obstacles.sweep(prevS, s, theta, height, time, surgeT > 0, sweep);
      const crestK = crest ? 2 : 1;
      for (const h of sweep.smashed) {
        smashes += 1;
        score += 150 * mult * crestK;
        speed *= 0.9;
        sound.play('smash');
        callout(`Smashed +${150 * mult * crestK}`, '#ff8f9a', true);
        lit(RED, 0.9);
        shake = Math.max(shake, kit.reducedMotion ? 0 : 0.35);
        const p = marble.group.position;
        particles.burst(p.x, p.y, p.z, 50, 9, 0.8, 0.2, 2.6, 0.5, 0.6, -6);
        particles.burst(p.x, p.y, p.z, 24, 6, 0.6, 0.14, 2.6, 2.4, 2.4, -6);
        if (h.kind === 'curb') particles.burst(p.x, p.y, p.z, 30, 7, 0.7, 0.18, 2.6, 1.8, 0.3, -6);
      }
      for (const h of sweep.threaded) {
        mult = Math.min(MAX_MULT, mult + 1);
        bestMult = Math.max(bestMult, mult);
        rings += 1;
        towardCharge += 1;
        score += 50 * mult * crestK;
        sound.play('ring', mult);
        lit(GOLD, 0.45);
        callout(`x${mult}`, h.lift > 1.4 ? '#c8f6ff' : '#ffd34d', true);
        track.point(h.s, h.a, RADIUS - h.lift, at);
        particles.burst(at.x, at.y, at.z, 30, 6, 0.6, 0.2, 2.4, 2.0, 0.6, 0);
        if (towardCharge >= RINGS_PER_CHARGE) {
          towardCharge = 0;
          if (charges < MAX_CHARGES) {
            charges += 1;
            sound.play('charge');
            callout('Surge charged', '#9ff8ff');
          }
        }
      }
      if (sweep.missed > 0) {
        const before = mult;
        mult = Math.max(1, mult - sweep.missed);
        if (before > 1) {
          sound.play('miss');
          callout(`Ring missed: x${mult}`, '#9aa3b5');
        }
      }
      if (sweep.shaves > 0) {
        shaves += sweep.shaves;
        score += 30 * mult * crestK * sweep.shaves;
        sound.play('shave');
        callout('Close shave', '#ff8fa0');
      }
      if (sweep.boost) {
        boostT = 1.6;
        score += 100;
        sound.play('boost');
        callout('Boost', '#5dff9a', true);
        lit(GREEN, 0.7);
      }
      score += (s - prevS) * mult * crestK;
      obstacles.prune(s - 20);

      // The flood: loose from RELEASE_AT, faster in pulses and in the finale.
      if (!taughtSurge && s > 230) {
        taughtSurge = true;
        kit.hud.say(charges > 0
          ? 'You have a Surge: it smashes through grates and barriers, never gaps. Every 5 rings charges another.'
          : 'Every 5 rings charges a Surge: it smashes through grates and barriers, never gaps.', 5);
      }
      if (!flood.released && s >= RELEASE_AT) {
        flood.release(s);
        sound.play('flood');
        shake = Math.max(shake, kit.reducedMotion ? 0 : 0.4);
        lit(CYAN, 1);
        callout('The flood is loose', '#5fe6ff', true);
        kit.hud.say('The storm broke behind you. Stay ahead of the flood: push forward, Surge, ride the green pads.', 5.5);
      }
      if (flood.released) {
        if (!finale && s > FINALE) {
          finale = true;
          flood.finale = true;
          sound.play('pulse');
          lit(CYAN, 1);
          kit.hud.say('The last stretch: the whole storm is behind you. Push for the outfall.', 4.5);
        }
        lead = flood.advance(dt, s, flood.speed(baseSpeed(s), Math.min(1, s / GOAL), fierce));
        closest = Math.min(closest, lead);
        const nowCrest = lead < CREST;
        if (nowCrest) crestTime += dt;
        if (nowCrest && !crest) {
          sound.play('crest');
          callout('Riding the crest: x2', '#5fe6ff', true);
          if (!taughtCrest) {
            taughtCrest = true;
            kit.hud.say('Riding the crest: every point counts double while the flood is this close.', 4.5);
          }
        }
        crest = nowCrest;
        health = Math.max(0, Math.min(1, lead / MAX_LEAD));
      }

      // Kilometres and the end.
      const z = zoneOf(s);
      if (z !== zone) {
        zone = z;
        sound.play('zone');
        if (flood.released) {
          flood.pulse = fierce ? 7 : 6;
          sound.play('pulse');
          lit(CYAN, 0.8);
          callout('Storm pulse', '#5fe6ff', true);
        }
        kit.hud.say(`${commas(z * ZONE_LENGTH)} m down: ${ZONE_NAMES[z]}. Faster, and the flood surges.`, 3.5);
      }
      if (!warnedEnd && s > GOAL - 300) {
        warnedEnd = true;
        kit.hud.say('The outfall is in sight. Hold your line.', 3.5);
      }
      progress = Math.max(progress, Math.min(1, s / GOAL));

      placeMarble(dt, s - prevS);
      placeCamera(dt, false);
      common(dt, true);

      if (flood.released && lead <= 0) {
        crash('flood');
      } else if (sweep.crash) {
        crash(sweep.crash);
      } else if (s >= GOAL) {
        progress = 1;
        score += 2000;
        sound.play('win');
        finish(true);
        return;
      }

      // The HUD.
      const hud = kit.hud;
      hud.objective(`Reach the outfall: ${commas(Math.min(s, GOAL))} of ${commas(GOAL)} m`);
      // The kit keeps a meter's label from its first call, so labels stay fixed and the figures go in counters.
      hud.meter('lead', 'Flood lead', health);
      hud.meter('surge', 'Surge', surgeT > 0 ? surgeT / SURGE_TIME : charges / MAX_CHARGES);
      hud.counter('flood', 'Flood', !flood.released ? 'Not loose' : crest ? `${Math.max(0, Math.round(lead))} m x2` : `${Math.round(lead)} m`);
      hud.counter('mult', 'Multiplier', `x${mult}`);
      hud.counter('score', 'Score', commas(score));
      drawOverlay(hud.canvas, hud.layout(), {
        progress: Math.min(1, s / GOAL),
        best: bestDistance / GOAL,
        neon: cssColor(ZONES[zone]),
        callouts,
        marks: ZONES.length,
        reducedMotion: kit.reducedMotion,
        flood: flood.released ? Math.max(0, flood.front) / GOAL : -1,
        danger: crest ? 0.35 + 0.65 * (1 - Math.max(0, lead) / CREST) : 0,
        // Reduced motion: no screen flashes; the call-outs and sounds still mark each event.
        flash: kit.reducedMotion ? 0 : flash,
        flashColor,
      });
    },
    idle(dt: number) {
      time += dt;
      if (!started) {
        // The title: a slow ride down an empty drain.
        speed = 12;
        prevS = s;
        s += speed * dt;
        theta = wrap(Math.sin(time * 0.3) * 0.6);
        omega = Math.cos(time * 0.3) * 0.18;
        placeMarble(dt, s - prevS);
      } else if (won) {
        // Past the outfall: roll on out into the light.
        speed *= Math.max(0, 1 - dt * 0.6);
        const step = Math.min(speed * dt, Math.max(0, GOAL + 26 - s));
        s += step;
        placeMarble(dt, step);
      } else if (crashKind === 'gap' && height > -20) {
        vh -= GRAVITY * dt;
        height += vh * dt;
        placeMarble(dt, 0);
      }
      placeCamera(dt, false);
      common(dt, false);
      clearOverlay(kit.hud.canvas);
    },
    snapshot() {
      return {
        score: Math.max(0, Math.floor(score)),
        progress,
        health,
        stats: {
          speed: Math.round(speed * 3.6),
          multiplier: mult,
          surgeCharges: charges,
          maxSurgeCharges: MAX_CHARGES,
          jumpHeight: Math.round(((JUMP * JUMP) / (2 * GRAVITY)) * 100) / 100,
          distance: Math.floor(Math.min(s, GOAL)),
          rings,
          jumps,
          floodLead: Math.max(0, Math.round(lead)),
          maxFloodLead: MAX_LEAD,
          smashes,
          crestSeconds: Math.round(crestTime),
        },
      };
    },
  };
  placeMarble(0, 0);
  placeCamera(0, true);
  return game;
}

export const gameDefinition: GameDefinition = {
  title: 'Gutter Ball',
  tagline: 'Neon storm drain. One marble. A flood behind it.',
  briefing: 'Steer a glass marble down a twisting neon storm drain. Dodge grates, jump gaps, thread rings for a multiplier and Surge to smash through. Stay ahead of the flood: one crash ends the run.',
  theme: { accent: '#2ef2ff', ink: '#e8f6ff', surface: '#07060f' },
  actions: { jump: 'Jump', dash: 'Surge' },
  options: [
    { id: 'difficulty', label: 'Difficulty', choices: [{ id: 'steady', label: 'Steady' }, { id: 'fierce', label: 'Fierce' }] },
  ],
  setup,
};
