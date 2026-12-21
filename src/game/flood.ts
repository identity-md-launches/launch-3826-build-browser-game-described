// The flood: a wall of churning neon storm water that breaks loose behind the
// marble a few hundred metres in and chases it to the outfall.
//
// It is the run's clock and its health. The gap between the flood's front and
// the marble is the player's lead. The flood runs a little slower than the
// marble's cruising pace in the first kilometres and a little faster in the
// last, and every new kilometre it surges for a few seconds. Holding back to
// time a spinner costs lead; pushing forward, a Surge and a boost pad win it
// back. Riding close to the crest doubles the points. If the front reaches the
// marble, the run is over.
import * as THREE from 'three';
import type { Kit } from '../platform/kit/types';
import { seeded } from './textures';
import { RADIUS, Track } from './track';

/** The flood never falls further behind than this. */
export const MAX_LEAD = 120;
/** Closer than this, the player is riding the crest: double points. */
export const CREST = 32;
/** Where the flood breaks loose, and how far behind it starts. */
export const RELEASE_AT = 420;
const START_LEAD = 100;

/** Foam: rings and streaks of white-cyan churn on black, for additive blending. */
function foamTexture(kit: Kit): THREE.CanvasTexture {
  const size = 256;
  const canvas = kit.canvas2d(size, size);
  const ctx = canvas.getContext('2d');
  const rand = seeded(91);
  if (ctx) {
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, size, size);
    const c = size / 2;
    for (let i = 0; i < 220; i += 1) {
      const r = Math.sqrt(rand()) * c * 0.98;
      const a0 = rand() * Math.PI * 2;
      const len = 0.2 + rand() * 0.9;
      const g = Math.floor(170 + rand() * 85);
      ctx.strokeStyle = `rgba(${Math.floor(g * 0.6)}, ${g}, 255, ${(0.15 + rand() * 0.5).toFixed(2)})`;
      ctx.lineWidth = 1 + rand() * 4;
      ctx.beginPath();
      ctx.arc(c, c, r, a0, a0 + len);
      ctx.stroke();
    }
    for (let i = 0; i < 90; i += 1) {
      const r = rand() * c;
      const a = rand() * Math.PI * 2;
      ctx.fillStyle = `rgba(230, 250, 255, ${(0.3 + rand() * 0.6).toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(c + Math.cos(a) * r, c + Math.sin(a) * r, 1 + rand() * 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

interface Layer { holder: THREE.Group; spin: THREE.Mesh; back: number; turn: number }

export class Flood {
  /** Where the front of the water is, in metres down the drain. */
  front = -1000;
  released = false;
  /** Seconds of storm pulse left: the flood runs faster while it lasts. */
  pulse = 0;
  /** The last stretch: the flood runs harder all the way to the outfall. */
  finale = false;
  private readonly layers: Layer[] = [];
  private readonly crest: THREE.Group;
  private readonly crestMaterial: THREE.MeshBasicMaterial;
  private readonly materials: THREE.MeshBasicMaterial[] = [];
  private readonly light: THREE.PointLight;
  private readonly at = new THREE.Vector3();

  constructor(kit: Kit, private readonly scene: THREE.Scene, private readonly track: Track) {
    const foam = foamTexture(kit);
    const disc = new THREE.CircleGeometry(RADIUS - 0.04, kit.quality === 'low' ? 24 : 40);
    const backs = [0, 1.4, 3.6, 7, 12];
    for (let i = 0; i < backs.length; i += 1) {
      const material = new THREE.MeshBasicMaterial({
        map: foam, color: new THREE.Color(0x6fe8ff).multiplyScalar(1.5 - i * 0.2), transparent: true, opacity: 0.75 - i * 0.12,
        blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
      });
      this.materials.push(material);
      const holder = new THREE.Group();
      const spin = new THREE.Mesh(disc, material);
      spin.scale.setScalar(1 - i * 0.03);
      holder.add(spin);
      holder.visible = false;
      scene.add(holder);
      this.layers.push({ holder, spin, back: backs[i], turn: (i % 2 === 0 ? 1 : -1) * (0.8 + i * 0.35) });
    }
    this.crestMaterial = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xc8fbff).multiplyScalar(2.6), transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false });
    this.crest = new THREE.Group();
    const lip = new THREE.Mesh(new THREE.TorusGeometry(RADIUS - 0.35, 0.32, 8, kit.quality === 'low' ? 32 : 56), this.crestMaterial);
    this.crest.add(lip);
    this.crest.visible = false;
    scene.add(this.crest);
    this.light = new THREE.PointLight(0x5fe6ff, 0, 40, 1.4);
    scene.add(this.light);
  }

  reset(): void {
    this.front = -1000;
    this.released = false;
    this.pulse = 0;
    this.finale = false;
    this.show(false);
  }

  release(s: number): void {
    this.released = true;
    this.front = s - START_LEAD;
    this.show(true);
  }

  private show(on: boolean): void {
    for (const l of this.layers) l.holder.visible = on;
    this.crest.visible = on;
    this.light.intensity = 0;
  }

  /** How fast the water runs at this point of the run, metres a second. */
  speed(cruise: number, t: number, fierce: boolean): number {
    const k = fierce ? 0.94 + 0.17 * t : 0.9 + 0.15 * t;
    return cruise * k * (this.pulse > 0 ? 1.22 : 1) * (this.finale ? 1.1 : 1);
  }

  /** Move the front on. Returns the lead after the move. */
  advance(dt: number, marble: number, rate: number): number {
    if (!this.released) return MAX_LEAD;
    this.pulse = Math.max(0, this.pulse - dt);
    this.front = Math.max(this.front + rate * dt, marble - MAX_LEAD);
    return marble - this.front;
  }

  /** Keep the water drawn where it is, churning. */
  draw(time: number, lead: number): void {
    if (!this.released) return;
    for (const l of this.layers) {
      this.track.orient(l.holder, Math.max(0, this.front - l.back));
      l.spin.rotation.z = time * l.turn;
    }
    this.track.orient(this.crest, Math.max(0, this.front));
    const close = 1 - Math.min(1, Math.max(0, lead) / CREST);
    this.crestMaterial.opacity = 0.7 + 0.3 * Math.sin(time * 14);
    this.track.point(this.front + 3, Math.PI / 2, RADIUS * 0.4, this.at);
    this.light.position.copy(this.at);
    this.light.intensity = 20 + 50 * close;
  }

  /** A point on the flood's face, for spray. */
  spot(out: THREE.Vector3): THREE.Vector3 {
    return this.track.point(this.front, Math.random() * Math.PI * 2, Math.random() * (RADIUS - 0.4), out);
  }

  remove(): void {
    for (const l of this.layers) this.scene.remove(l.holder);
    this.scene.remove(this.crest);
    this.scene.remove(this.light);
  }
}
