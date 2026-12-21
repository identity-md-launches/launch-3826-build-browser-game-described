// The storm drain itself: concrete pipe built a chunk at a time ahead of the
// marble and taken down behind it, steel ribs and neon rings, the stream of
// water along the floor, storm grates in the roof that let the rain and a
// cold light in, lamps that leapfrog down the pipe, and the outfall at the end.
// Every 1.5 kilometres the neon changes colour, so the player can feel the distance.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Kit } from '../platform/kit/types';
import { grateTexture, pipeTextures, waterTexture } from './textures';
import { GOAL, RADIUS, Track, makeFrame } from './track';

export const CHUNK = 24;

/** The neon of each kilometre. */
export const ZONES: number[] = [0x2ef2ff, 0xff3cc8, 0x9dff3a, 0xff8a1f, 0x9b6bff];
export const ZONE_NAMES: string[] = ['Cyan Culvert', 'Magenta Main', 'Acid Overflow', 'Sodium Sewer', 'Ultraviolet Outfall'];

/** Metres of each neon section of the drain. */
export const ZONE_LENGTH = GOAL / ZONES.length;

export function zoneOf(s: number): number {
  return Math.max(0, Math.min(ZONES.length - 1, Math.floor(s / ZONE_LENGTH)));
}

interface Chunk { objects: THREE.Object3D[]; geometries: THREE.BufferGeometry[] }

export class World {
  readonly skylights: number[] = [];
  readonly spot: THREE.SpotLight;
  private readonly chunks = new Map<number, Chunk>();
  private readonly pipeMaterials: THREE.MeshStandardMaterial[];
  private readonly neonMaterials: THREE.MeshStandardMaterial[];
  private readonly ribMaterial: THREE.MeshStandardMaterial;
  private readonly waterMaterial: THREE.MeshBasicMaterial;
  private readonly waterMap: THREE.CanvasTexture;
  private readonly skyMaterial: THREE.MeshStandardMaterial;
  private readonly shaftMaterial: THREE.MeshBasicMaterial;
  private readonly lamps: THREE.PointLight[] = [];
  private readonly hemi: THREE.HemisphereLight;
  private bolt = 0;
  private nextBolt = 5;
  private readonly ribGeometry: THREE.TorusGeometry;
  private readonly shaftGeometry: THREE.CylinderGeometry;
  private readonly outfall: THREE.Group;
  private readonly outfallGlow: THREE.MeshBasicMaterial;
  private readonly dummy = new THREE.Object3D();
  private readonly frame = makeFrame();
  private readonly at = new THREE.Vector3();
  private readonly reach: number;
  private readonly around: number;

  constructor(kit: Kit, private readonly scene: THREE.Scene, private readonly track: Track) {
    const pipe = pipeTextures(kit);
    this.pipeMaterials = ZONES.map((c) => new THREE.MeshStandardMaterial({
      map: pipe.map, bumpMap: pipe.bump, bumpScale: 1.5, emissiveMap: pipe.glow, emissive: new THREE.Color(c), emissiveIntensity: 0.5, roughness: 0.72, metalness: 0.15,
    }));
    this.neonMaterials = ZONES.map((c) => new THREE.MeshStandardMaterial({ color: 0x111111, emissive: new THREE.Color(c), emissiveIntensity: 1.7, roughness: 0.4 }));
    this.ribMaterial = new THREE.MeshStandardMaterial({ color: 0x3a3f4c, roughness: 0.45, metalness: 0.8 });
    this.waterMap = waterTexture(kit);
    this.waterMaterial = new THREE.MeshBasicMaterial({ map: this.waterMap, color: 0x7fd8ff, transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
    const grate = grateTexture(kit);
    grate.repeat.set(2, 1);
    this.skyMaterial = new THREE.MeshStandardMaterial({ map: grate, emissiveMap: grate, emissive: new THREE.Color(0x9fc8ff), emissiveIntensity: 1.6, transparent: true, alphaTest: 0.4, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
    this.shaftMaterial = new THREE.MeshBasicMaterial({ color: 0x6f9cff, transparent: true, opacity: 0.045, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    this.ribGeometry = new THREE.TorusGeometry(RADIUS - 0.02, 0.16, 6, kit.quality === 'low' ? 32 : 48);
    this.shaftGeometry = new THREE.CylinderGeometry(0.8, 2.3, RADIUS * 2, 18, 1, true);
    this.reach = kit.quality === 'low' ? 150 : kit.quality === 'medium' ? 220 : 270;
    this.around = kit.quality === 'low' ? 32 : 48;

    scene.background = new THREE.Color(0x040309);
    scene.fog = new THREE.FogExp2(0x06050f, kit.quality === 'low' ? 0.016 : 0.011);
    this.hemi = new THREE.HemisphereLight(0x5a6a9a, 0x0a0812, 0.08);
    scene.add(this.hemi);

    for (let i = 0; i < 3; i += 1) {
      const lamp = new THREE.PointLight(0xffffff, 22, 30, 1.6);
      scene.add(lamp);
      this.lamps.push(lamp);
    }

    this.spot = new THREE.SpotLight(0xcfe0ff, 24, 30, 0.75, 0.5, 1.2);
    this.spot.castShadow = kit.quality !== 'low';
    const map = kit.quality === 'high' ? 1024 : 512;
    this.spot.shadow.mapSize.set(map, map);
    this.spot.shadow.camera.near = 0.5;
    this.spot.shadow.camera.far = 30;
    this.spot.shadow.bias = -0.0008;
    scene.add(this.spot);
    scene.add(this.spot.target);

    // The outfall: a ring of light where the drain opens to the night.
    this.outfall = new THREE.Group();
    this.outfallGlow = new THREE.MeshBasicMaterial({ color: 0xfff2d0, fog: false });
    const disc = new THREE.Mesh(new THREE.CircleGeometry(RADIUS, 48), this.outfallGlow);
    disc.position.z = -34;
    this.outfall.add(disc);
    const gate = new THREE.Mesh(new THREE.TorusGeometry(RADIUS - 0.25, 0.3, 10, 64), new THREE.MeshStandardMaterial({ color: 0x111111, emissive: new THREE.Color(0xffe9a8), emissiveIntensity: 4 }));
    this.outfall.add(gate);
    const light = new THREE.PointLight(0xffe2a0, 220, 70, 1.4);
    light.position.z = -20;
    this.outfall.add(light);
    scene.add(this.outfall);
  }

  /** Start a new drain: take everything down. */
  reset(): void {
    for (const k of Array.from(this.chunks.keys())) this.drop(k);
    this.skylights.length = 0;
    this.track.orient(this.outfall, GOAL);
  }

  zoneColor(s: number, out: THREE.Color): THREE.Color {
    return out.setHex(ZONES[zoneOf(s)]);
  }

  private drop(k: number): void {
    const chunk = this.chunks.get(k);
    if (!chunk) return;
    for (const o of chunk.objects) this.scene.remove(o);
    for (const g of chunk.geometries) g.dispose();
    this.chunks.delete(k);
    const s = k * CHUNK + CHUNK / 2;
    const i = this.skylights.indexOf(s);
    if (i >= 0) this.skylights.splice(i, 1);
  }

  private build(k: number): void {
    const s0 = k * CHUNK;
    const s1 = s0 + CHUNK;
    const zone = zoneOf(s0);
    const objects: THREE.Object3D[] = [];
    const geometries: THREE.BufferGeometry[] = [];
    const add = (mesh: THREE.Mesh) => {
      objects.push(mesh);
      geometries.push(mesh.geometry);
      this.scene.add(mesh);
    };

    const pipe = new THREE.Mesh(this.track.sector(s0, s1, Math.PI, Math.PI, RADIUS, this.around, 4, 8), this.pipeMaterials[zone]);
    pipe.receiveShadow = true;
    add(pipe);
    add(new THREE.Mesh(this.track.sector(s0, s1, 0, 0.3, RADIUS - 0.03, 6, 1, 6), this.waterMaterial));

    const dark: THREE.BufferGeometry[] = [];
    const neon: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 4; i += 1) {
      const s = s0 + 3 + i * 6;
      this.track.orient(this.dummy, s);
      this.dummy.updateMatrix();
      const g = this.ribGeometry.clone().applyMatrix4(this.dummy.matrix);
      (i === 0 ? neon : dark).push(g);
    }
    const darkMesh = new THREE.Mesh(mergeGeometries(dark), this.ribMaterial);
    darkMesh.receiveShadow = true;
    add(darkMesh);
    add(new THREE.Mesh(mergeGeometries(neon), this.neonMaterials[zone]));
    for (const g of dark) g.dispose();
    for (const g of neon) g.dispose();

    if (k % 2 === 1 && s0 < GOAL) {
      const s = s0 + CHUNK / 2;
      add(new THREE.Mesh(this.track.sector(s - 2, s + 2, Math.PI, 0.42, RADIUS - 0.02, 6, 1, 4, true), this.skyMaterial));
      const shaft = new THREE.Mesh(this.shaftGeometry, this.shaftMaterial);
      this.track.orient(shaft, s);
      objects.push(shaft);
      this.scene.add(shaft);
      this.skylights.push(s);
    }
    this.chunks.set(k, { objects, geometries });
  }

  /** Keep the pipe built around the marble at s, and move the lamps and the shadow light. */
  update(dt: number, s: number, theta: number, time: number): void {
    const first = Math.max(-1, Math.floor((s - 30) / CHUNK));
    const last = Math.min(Math.floor((GOAL + 40) / CHUNK), Math.floor((s + this.reach) / CHUNK));
    for (const k of Array.from(this.chunks.keys())) if (k < first || k > last) this.drop(k);
    for (let k = first; k <= last; k += 1) if (!this.chunks.has(k)) this.build(k);

    this.waterMap.offset.y -= dt * 1.6;

    // Lamps hang under the roof at every neon rib, three ahead of the marble at a time.
    const base = Math.floor(s / CHUNK);
    for (let i = 0; i < this.lamps.length; i += 1) {
      const k = base + i;
      const ls = k * CHUNK + 3;
      const lamp = this.lamps[i];
      this.track.point(ls, Math.PI, RADIUS - 0.8, lamp.position);
      lamp.color.setHex(ZONES[zoneOf(ls)]);
      lamp.intensity = 9 * (0.85 + 0.15 * Math.sin(time * 9 + k * 1.7));
    }

    // The shadow light shines down from the roof opposite the marble, just ahead of it.
    this.track.point(s + 3, theta + Math.PI, RADIUS - 0.5, this.spot.position);
    this.track.point(s + 1, theta, RADIUS - 0.4, this.at);
    this.spot.target.position.copy(this.at);
    this.spot.target.updateMatrixWorld();

    this.outfallGlow.color.setRGB(1, 0.95, 0.82).multiplyScalar(1.6 + 0.3 * Math.sin(time * 2));
  }

  /**
   * The storm overhead. Every so often lightning strikes: the roof grates and
   * the light shafts under them flare, and the whole drain lifts out of the
   * dark for a moment. Returns true on the frame a strike begins, so the
   * thunder can follow. With reduced motion the flare is a soft swell, not a flicker.
   */
  storm(dt: number, reduced: boolean): boolean {
    this.nextBolt -= dt;
    let struck = false;
    if (this.nextBolt <= 0) {
      this.nextBolt = 7 + Math.random() * 11;
      this.bolt = 1;
      struck = true;
    }
    this.bolt = Math.max(0, this.bolt - dt * 1.8);
    const b = this.bolt;
    const flare = reduced ? b * 0.25 : b * (0.5 + 0.5 * Math.abs(Math.sin(b * 31)));
    this.skyMaterial.emissiveIntensity = 1.6 + flare * 5;
    this.shaftMaterial.opacity = 0.045 + flare * 0.11;
    this.hemi.intensity = 0.08 + flare * 0.9;
    return struck;
  }

  /** Where the frame at s is, for anything that needs the raw basis. */
  frameAt(s: number) {
    return this.track.frame(s, this.frame);
  }
}
