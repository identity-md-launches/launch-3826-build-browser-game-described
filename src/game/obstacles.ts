// What is in the drain besides the marble: grates that block part of the pipe
// (steer round them), low barriers across it (jump them), gaps in the floor
// (jump them, or roll round a partial one), spinning grate blades (time
// them), rings to thread for the multiplier, and boost pads.
//
// While the marble surges it is wrapped in a ram of light: grates, barriers
// and spinner blades it meets shatter instead of ending the run. Gaps still
// swallow it, surging or not.
//
// Red edges mean danger, gold and white rings mean reward, green means speed.
// Patterns are laid out ahead of the marble from a seeded random source, spaced
// by how fast the marble will be going there, and get denser and nastier
// with distance.
import * as THREE from 'three';
import type { Kit } from '../platform/kit/types';
import { chevronTexture, grateTexture, hazardTexture, seeded } from './textures';
import { GOAL, RADIUS, Track, wrap } from './track';

export type Kind = 'grate' | 'curb' | 'gap' | 'spinner' | 'ring' | 'boost';

export interface Hazard {
  kind: Kind;
  /** Where it starts, in metres down the drain. */
  s: number;
  /** How long it is along the drain (gaps and pads). */
  len: number;
  /** Centre angle around the pipe. */
  a: number;
  /** Half the angle it covers. */
  w: number;
  /** Spinners: radians a second. */
  spin: number;
  /** Spinners: blade count. Rings: height of the centre above the wall. */
  lift: number;
  blades: number;
  object: THREE.Object3D;
  turn: THREE.Object3D | null;
  geometries: THREE.BufferGeometry[];
  done: boolean;
}

export interface Sweep {
  crash: Kind | null;
  threaded: Hazard[];
  missed: number;
  boost: boolean;
  shaves: number;
  /** Grates, barriers and spinners the marble broke through while surging. */
  smashed: Hazard[];
}

export const MARBLE = 0.45;
export const HOOP = 1.1;
const CURB = 0.7;

type Pattern = 'block' | 'trail' | 'gate' | 'slalom' | 'curb' | 'gap' | 'spinner' | 'boost' | 'twin';

export class Obstacles {
  readonly list: Hazard[] = [];
  private next = 140;
  private lastWall = 0;
  private rand: () => number = seeded(1);
  private fierce = false;
  private readonly grateMaterial: THREE.MeshStandardMaterial;
  private readonly edgeMaterial: THREE.MeshStandardMaterial;
  private readonly curbMaterial: THREE.MeshStandardMaterial;
  private readonly holeMaterial: THREE.MeshBasicMaterial;
  private readonly rimMaterial: THREE.MeshBasicMaterial;
  private readonly lowRingMaterial: THREE.MeshStandardMaterial;
  private readonly highRingMaterial: THREE.MeshStandardMaterial;
  private readonly padMaterial: THREE.MeshBasicMaterial;
  private readonly padMap: THREE.CanvasTexture;
  private readonly ringGeometry: THREE.TorusGeometry;
  private readonly hubGeometry: THREE.SphereGeometry;
  private readonly around: number;

  constructor(kit: Kit, private readonly scene: THREE.Scene, private readonly track: Track) {
    const bars = grateTexture(kit);
    bars.repeat.set(6, 6);
    this.grateMaterial = new THREE.MeshStandardMaterial({ map: bars, emissiveMap: bars, emissive: new THREE.Color(0xff4455), emissiveIntensity: 0.5, metalness: 0.7, roughness: 0.35, transparent: true, alphaTest: 0.4, side: THREE.DoubleSide });
    this.edgeMaterial = new THREE.MeshStandardMaterial({ color: 0x220508, emissive: new THREE.Color(0xff2a3a), emissiveIntensity: 3.5, roughness: 0.5 });
    const paint = hazardTexture(kit);
    this.curbMaterial = new THREE.MeshStandardMaterial({ map: paint, emissiveMap: paint, emissive: new THREE.Color(0xffaa22), emissiveIntensity: 0.55, roughness: 0.6, metalness: 0.2 });
    this.holeMaterial = new THREE.MeshBasicMaterial({ color: 0x000000, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
    this.rimMaterial = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff2a3a).multiplyScalar(2.2), polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 });
    this.lowRingMaterial = new THREE.MeshStandardMaterial({ color: 0x221a00, emissive: new THREE.Color(0xffd34d), emissiveIntensity: 3.2, metalness: 0.6, roughness: 0.3 });
    this.highRingMaterial = new THREE.MeshStandardMaterial({ color: 0x0a1a22, emissive: new THREE.Color(0xc8f6ff), emissiveIntensity: 3.6, metalness: 0.6, roughness: 0.3 });
    this.padMap = chevronTexture(kit);
    this.padMaterial = new THREE.MeshBasicMaterial({ map: this.padMap, color: new THREE.Color(0x3dff8a).multiplyScalar(1.6), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
    this.ringGeometry = new THREE.TorusGeometry(HOOP, 0.085, 8, kit.quality === 'low' ? 28 : 44);
    this.hubGeometry = new THREE.SphereGeometry(0.4, 16, 12);
    this.around = kit.quality === 'low' ? 12 : 20;
  }

  reset(seed: number, fierce: boolean): void {
    for (const h of this.list) this.remove(h);
    this.list.length = 0;
    this.rand = seeded(seed * 7 + 3);
    this.fierce = fierce;
    this.next = 140;
    this.lastWall = 0;
  }

  private remove(h: Hazard): void {
    this.scene.remove(h.object);
    for (const g of h.geometries) g.dispose();
  }

  private push(h: Hazard): void {
    this.list.push(h);
    this.scene.add(h.object);
  }

  private hazard(kind: Kind, s: number, a: number, w: number): Hazard {
    return { kind, s, len: 0, a: wrap(a), w, spin: 0, lift: 0, blades: 0, object: new THREE.Group(), turn: null, geometries: [], done: false };
  }

  // ---- builders --------------------------------------------------------------

  /** A plate of bars over part of the pipe's cross-section, with red edges, centred on theta = centre. */
  private plate(into: THREE.Object3D, h: Hazard, inner: number, centre: number, half: number): void {
    const segs = Math.max(6, Math.ceil(half * 10));
    const ring = new THREE.RingGeometry(inner, RADIUS - 0.02, segs, 1, centre - half - Math.PI / 2, half * 2);
    const plate = new THREE.Mesh(ring, this.grateMaterial);
    plate.castShadow = true;
    into.add(plate);
    h.geometries.push(ring);
    for (const e of [centre - half, centre + half]) {
      const box = new THREE.BoxGeometry(0.16, RADIUS - inner, 0.24);
      const bar = new THREE.Mesh(box, this.edgeMaterial);
      const mid = inner + (RADIUS - inner) / 2;
      bar.position.set(Math.sin(e) * mid, -Math.cos(e) * mid, 0);
      bar.rotation.z = e + Math.PI;
      into.add(bar);
      h.geometries.push(box);
    }
    const arc = new THREE.TorusGeometry(inner, 0.07, 4, segs, half * 2);
    const rim = new THREE.Mesh(arc, this.edgeMaterial);
    rim.rotation.z = centre - half - Math.PI / 2;
    into.add(rim);
    h.geometries.push(arc);
  }

  private grate(s: number, a: number, w: number): void {
    const h = this.hazard('grate', s, a, w);
    this.track.orient(h.object, s);
    this.plate(h.object, h, w > 2 ? 0.45 : 0.9, h.a, w);
    this.push(h);
  }

  private spinner(s: number, a: number, w: number, spin: number, blades: number): void {
    const h = this.hazard('spinner', s, a, w);
    h.spin = spin;
    h.blades = blades;
    this.track.orient(h.object, s);
    const turn = new THREE.Group();
    for (let i = 0; i < blades; i += 1) this.plate(turn, h, 0.3, (i * Math.PI * 2) / blades, w);
    turn.add(new THREE.Mesh(this.hubGeometry, this.edgeMaterial));
    h.object.add(turn);
    h.turn = turn;
    this.push(h);
  }

  private curb(s: number, a: number, w: number): void {
    const h = this.hazard('curb', s, a, w);
    this.track.orient(h.object, s);
    const torus = new THREE.TorusGeometry(RADIUS, CURB, 8, Math.max(12, Math.ceil(w * 16)), w * 2);
    const uv = torus.getAttribute('uv');
    for (let i = 0; i < uv.count; i += 1) uv.setX(i, uv.getX(i) * ((w * 2 * RADIUS) / 1.4));
    const mesh = new THREE.Mesh(torus, this.curbMaterial);
    mesh.rotation.z = h.a - w - Math.PI / 2;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    h.object.add(mesh);
    h.geometries.push(torus);
    this.push(h);
  }

  private gap(s: number, len: number, a: number, w: number): void {
    const h = this.hazard('gap', s, a, w);
    h.len = len;
    const full = w >= Math.PI;
    const add = (g: THREE.BufferGeometry, m: THREE.Material) => {
      h.object.add(new THREE.Mesh(g, m));
      h.geometries.push(g);
    };
    add(this.track.sector(s, s + len, h.a, w, RADIUS - 0.05, this.around, 1, 1), this.holeMaterial);
    add(this.track.sector(s - 0.35, s, h.a, w, RADIUS - 0.06, this.around, 1, 1), this.rimMaterial);
    add(this.track.sector(s + len, s + len + 0.35, h.a, w, RADIUS - 0.06, this.around, 1, 1), this.rimMaterial);
    if (!full) {
      add(this.track.sector(s, s + len, h.a - w, 0.035, RADIUS - 0.06, 1, 1, 1), this.rimMaterial);
      add(this.track.sector(s, s + len, h.a + w, 0.035, RADIUS - 0.06, 1, 1, 1), this.rimMaterial);
    }
    this.push(h);
  }

  private ring(s: number, a: number, lift: number): void {
    const h = this.hazard('ring', s, a, 0);
    h.lift = lift;
    this.track.orient(h.object, s);
    const mesh = new THREE.Mesh(this.ringGeometry, lift > 1.4 ? this.highRingMaterial : this.lowRingMaterial);
    const r = RADIUS - lift;
    mesh.position.set(Math.sin(h.a) * r, -Math.cos(h.a) * r, 0);
    h.object.add(mesh);
    this.push(h);
  }

  private boost(s: number, a: number): void {
    const h = this.hazard('boost', s, a, 0.42);
    h.len = 5;
    const g = this.track.sector(s, s + 5, h.a, 0.42, RADIUS - 0.07, 4, 1, 1.25, true);
    h.object.add(new THREE.Mesh(g, this.padMaterial));
    h.geometries.push(g);
    this.push(h);
  }

  // ---- patterns --------------------------------------------------------------

  private pick(s: number): Pattern {
    // The first stretch teaches: rings to thread, then the first grate.
    if (s < 200) return 'trail';
    const table: Array<[Pattern, number]> = [
      ['block', 3],
      ['trail', 3],
      ['gate', s > 200 ? 2 : 0],
      ['slalom', s > 500 ? 2 : 0],
      ['curb', 1.5],
      ['gap', s > 260 ? 1.6 : 0],
      ['spinner', s > 1100 ? 2.2 : 0],
      ['boost', 1],
      ['twin', s > 800 ? 1.5 : 0],
    ];
    let total = 0;
    for (const row of table) total += row[1];
    let roll = this.rand() * total;
    for (const row of table) {
      roll -= row[1];
      if (roll <= 0) return row[0];
    }
    return 'block';
  }

  private trail(s: number, count: number): number {
    const r = this.rand;
    let a = (r() - 0.5) * Math.PI * 2;
    const step = (r() < 0.5 ? -1 : 1) * (0.15 + r() * 0.25);
    for (let i = 0; i < count; i += 1) {
      this.ring(s + i * 8, a, HOOP + 0.05);
      a += step;
    }
    return (count - 1) * 8;
  }

  /** Something across the whole pipe that has to be jumped. */
  private wall(s: number, v: number): number {
    const r = this.rand;
    if (r() < 0.5) {
      this.curb(s, 0, Math.PI);
      this.ring(s + v * 0.12, (r() - 0.5) * 1.2, 1.75);
      return 2;
    }
    const len = Math.max(6, Math.min(13, v * 0.36));
    this.gap(s, len, r() * Math.PI * 2, Math.PI);
    this.ring(s + len / 2, (r() - 0.5) * 1.2, 1.7);
    return len;
  }

  /** Lay patterns down the drain up to `upTo`, spaced by the speed expected at each place. */
  fill(upTo: number, speedAt: (s: number) => number): void {
    const r = this.rand;
    while (this.next < upTo && this.next < GOAL - 60) {
      const s = this.next;
      const v = speedAt(s);
      const t = Math.min(1, s / GOAL);
      const gapTime = (1.5 - 0.55 * t) * (this.fierce ? 0.85 : 1);
      const wallEvery = (this.fierce ? 430 : 520) - 220 * t;
      let used = 0;
      const a = (r() - 0.5) * Math.PI * 2;
      if (s > 300 && s - this.lastWall > wallEvery) {
        used = this.wall(s, v);
        this.lastWall = s;
      } else {
        const p = this.pick(s);
        if (p === 'block') this.grate(s, a, 0.55 + r() * (0.45 + 0.6 * t));
        else if (p === 'trail') used = this.trail(s, 4 + Math.floor(r() * 3));
        else if (p === 'gate') this.grate(s, a + Math.PI, Math.PI - (1.0 - 0.35 * t) - r() * 0.2);
        else if (p === 'slalom') {
          const gap = v * (0.75 - 0.15 * t);
          for (let i = 0; i < 3; i += 1) this.grate(s + i * gap, a + (i % 2) * (1.4 + r() * 0.5), 0.75 + 0.35 * t);
          used = gap * 2;
        } else if (p === 'curb') {
          const w = 0.9 + r() * 1.2;
          this.curb(s, a, w);
          this.ring(s + v * 0.12, a, 1.75);
        } else if (p === 'gap') {
          const len = Math.max(5, Math.min(12, v * 0.36));
          this.gap(s, len, a, 0.9 + r() * (0.8 + t));
          used = len;
        } else if (p === 'spinner') {
          const blades = r() < 0.45 + t * 0.3 ? 2 : 1;
          this.spinner(s, a, 0.5 + r() * 0.25, (r() < 0.5 ? -1 : 1) * (1.0 + r() * (0.8 + t)), blades);
        } else if (p === 'boost') {
          this.boost(s, a);
          used = 5 + this.trail(s + 12, 3);
        } else {
          const w = 0.7 + r() * 0.4;
          this.grate(s, a, w);
          this.grate(s, a + Math.PI, w);
        }
        // Rings in the space before the next hazard, often lined up with the way round it.
        if (p !== 'trail' && p !== 'boost' && r() < 0.55) {
          const room = v * gapTime * 0.5;
          const ra = p === 'block' ? a + Math.PI : p === 'gate' ? a : a + (r() - 0.5) * 2;
          this.ring(s + used + room, ra, HOOP + 0.05);
        }
      }
      this.next = s + used + v * gapTime;
    }
  }

  /** Take down everything the marble has left behind. */
  prune(behind: number): void {
    for (let i = this.list.length - 1; i >= 0; i -= 1) {
      const h = this.list[i];
      if (h.s + h.len < behind) {
        this.remove(h);
        this.list.splice(i, 1);
      }
    }
  }

  animate(dt: number, time: number): void {
    this.padMap.offset.y -= dt * 2.5;
    const pulse = 3 + Math.sin(time * 6) * 0.8;
    this.lowRingMaterial.emissiveIntensity = pulse;
    this.highRingMaterial.emissiveIntensity = pulse + 0.6;
    for (const h of this.list) {
      if (h.turn) h.turn.rotation.z = h.a + h.spin * time;
      if (h.kind === 'ring' && !h.done) h.object.children[0].rotation.z = time * 1.5;
    }
  }

  /** How far theta is from the nearest bar of a grate or a spinner, in radians (negative inside it). */
  private clearance(h: Hazard, theta: number, time: number): number {
    if (h.kind === 'spinner') {
      let best = Math.PI;
      for (let i = 0; i < h.blades; i += 1) {
        const c = h.a + h.spin * time + (i * Math.PI * 2) / h.blades;
        best = Math.min(best, Math.abs(wrap(theta - c)) - h.w);
      }
      return best;
    }
    return Math.abs(wrap(theta - h.a)) - h.w;
  }

  /** The marble met something solid: it breaks through if surging, and crashes if not. */
  private hit(h: Hazard, ram: boolean, out: Sweep): void {
    if (ram) {
      out.smashed.push(h);
      h.object.visible = false;
    } else {
      out.crash = h.kind;
    }
  }

  /** What the marble ran into while moving from prev to now. */
  sweep(prev: number, now: number, theta: number, height: number, time: number, ram: boolean, out: Sweep): void {
    out.crash = null;
    out.smashed.length = 0;
    out.threaded.length = 0;
    out.missed = 0;
    out.boost = false;
    out.shaves = 0;
    const front = now + MARBLE * 0.6;
    const frontBefore = prev + MARBLE * 0.6;
    for (const h of this.list) {
      if (h.done) continue;
      if (h.s > front + 1) continue;
      if (h.kind === 'grate' || h.kind === 'spinner') {
        if (frontBefore <= h.s && front > h.s) {
          h.done = true;
          const c = this.clearance(h, theta, time);
          if (c < 0.07) this.hit(h, ram, out);
          else if (c < 0.4) out.shaves += 1;
        }
      } else if (h.kind === 'curb') {
        if (frontBefore <= h.s && front > h.s) {
          h.done = true;
          if (Math.abs(wrap(theta - h.a)) < h.w + 0.08 && height < CURB - 0.12) this.hit(h, ram, out);
        }
      } else if (h.kind === 'ring') {
        if (prev <= h.s && now > h.s) {
          h.done = true;
          const side = wrap(theta - h.a) * (RADIUS - h.lift);
          const up = height + MARBLE - h.lift;
          if (Math.hypot(side, up) < HOOP - 0.12) {
            out.threaded.push(h);
            h.object.visible = false;
          } else {
            out.missed += 1;
          }
        }
      } else if (h.kind === 'gap') {
        if (now > h.s + h.len) h.done = true;
        else if (now > h.s + 0.35 && now < h.s + h.len - 0.35 && height <= 0.0001 && Math.abs(wrap(theta - h.a)) < h.w) out.crash = 'gap';
      } else if (h.kind === 'boost') {
        if (now > h.s + h.len) h.done = true;
        else if (now > h.s && height < 0.05 && Math.abs(wrap(theta - h.a)) < h.w + 0.1) {
          h.done = true;
          out.boost = true;
        }
      }
    }
  }
}
