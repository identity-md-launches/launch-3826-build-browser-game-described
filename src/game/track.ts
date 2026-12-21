// The drain's centre line. A run's pipe is a smooth 3D curve that bends left
// and right and dips up and down, its bends tightening the further it goes.
// It is sampled once a metre with a frame that is carried along it without
// twisting (tangent t, up n, side b), and everything in the game is placed
// by (distance s, angle around the pipe theta, distance from the axis).
//
// theta = 0 is the bottom of the pipe (along -n); positive theta turns toward
// +b, which is the right of the screen for a camera looking down the drain.
import * as THREE from 'three';
import { seeded } from './textures';

/** Inner radius of the pipe in metres. */
export const RADIUS = 4;
/** Where the run is won: the outfall, this many metres down the drain. */
export const GOAL = 7500;

const STRIDE = 12;

export interface Frame { p: THREE.Vector3; t: THREE.Vector3; n: THREE.Vector3; b: THREE.Vector3 }

export function makeFrame(): Frame {
  return { p: new THREE.Vector3(), t: new THREE.Vector3(0, 0, -1), n: new THREE.Vector3(0, 1, 0), b: new THREE.Vector3(1, 0, 0) };
}

/** Wrap an angle into -PI..PI. */
export function wrap(a: number): number {
  let x = a;
  while (x > Math.PI) x -= Math.PI * 2;
  while (x < -Math.PI) x += Math.PI * 2;
  return x;
}

function smooth(x: number): number {
  const t = Math.max(0, Math.min(1, x));
  return t * t * (3 - 2 * t);
}

const negT = new THREE.Vector3();
const basis = new THREE.Matrix4();

export class Track {
  private data: number[] = [];
  private count = 0;
  private yaw = 0;
  private readonly pos = new THREE.Vector3();
  private readonly n = new THREE.Vector3(0, 1, 0);
  private readonly t = new THREE.Vector3(0, 0, -1);
  private readonly tPrev = new THREE.Vector3(0, 0, -1);
  private readonly b = new THREE.Vector3();
  private phase: number[] = [0, 0, 0, 0, 0];
  private readonly scratch = makeFrame();

  reset(seed: number): void {
    this.data = [];
    this.count = 0;
    this.yaw = 0;
    this.pos.set(0, 0, 0);
    this.n.set(0, 1, 0);
    this.tPrev.set(0, 0, -1);
    const rand = seeded(seed);
    this.phase = [rand() * 6.283, rand() * 6.283, rand() * 6.283, rand() * 6.283, rand() * 6.283];
  }

  /** How sharply the pipe turns at s, in radians a metre. Grows with distance: the drain twists harder. */
  private yawRate(s: number): number {
    const ramp = smooth((s - 30) / 90) * smooth((GOAL - 40 - s) / 80);
    const twist = 0.55 + Math.min(1, s / (GOAL * 0.84)) * 0.9;
    const ph = this.phase;
    return ramp * twist * (0.014 * Math.sin(s / 61 + ph[0]) + 0.009 * Math.sin(s / 27 + ph[1]) + 0.004 * Math.sin(s / 11.3 + ph[4]));
  }

  private pitch(s: number): number {
    const ramp = smooth((s - 30) / 90) * smooth((GOAL - 40 - s) / 80);
    const ph = this.phase;
    return ramp * (-0.05 + 0.08 * Math.sin(s / 113 + ph[2]) + 0.035 * Math.sin(s / 41 + ph[3]));
  }

  private push(): void {
    const s = this.count;
    if (s > 0) this.yaw += this.yawRate(s - 0.5);
    const p = this.pitch(s);
    this.t.set(Math.sin(this.yaw) * Math.cos(p), Math.sin(p), -Math.cos(this.yaw) * Math.cos(p)).normalize();
    if (s > 0) this.pos.addScaledVector(this.tPrev, 0.5).addScaledVector(this.t, 0.5);
    this.n.addScaledVector(this.t, -this.t.dot(this.n)).normalize();
    this.b.crossVectors(this.t, this.n).normalize();
    this.tPrev.copy(this.t);
    const d = this.data;
    d.push(this.pos.x, this.pos.y, this.pos.z, this.t.x, this.t.y, this.t.z, this.n.x, this.n.y, this.n.z, this.b.x, this.b.y, this.b.z);
    this.count += 1;
  }

  ensure(s: number): void {
    const need = Math.ceil(Math.max(0, s)) + 2;
    while (this.count < need) this.push();
  }

  /** The frame at distance s, interpolated between samples. */
  frame(s: number, out: Frame): Frame {
    // Behind the start the pipe runs straight back, so the chase camera has room at 0 m.
    if (s < 0) {
      this.frame(0, out);
      out.p.addScaledVector(out.t, s);
      return out;
    }
    const at = s;
    this.ensure(at + 1);
    const i = Math.floor(at);
    const f = at - i;
    const d = this.data;
    const o = i * STRIDE;
    const q = o + STRIDE;
    out.p.set(d[o] + (d[q] - d[o]) * f, d[o + 1] + (d[q + 1] - d[o + 1]) * f, d[o + 2] + (d[q + 2] - d[o + 2]) * f);
    out.t.set(d[o + 3] + (d[q + 3] - d[o + 3]) * f, d[o + 4] + (d[q + 4] - d[o + 4]) * f, d[o + 5] + (d[q + 5] - d[o + 5]) * f).normalize();
    out.n.set(d[o + 6] + (d[q + 6] - d[o + 6]) * f, d[o + 7] + (d[q + 7] - d[o + 7]) * f, d[o + 8] + (d[q + 8] - d[o + 8]) * f);
    out.n.addScaledVector(out.t, -out.t.dot(out.n)).normalize();
    out.b.crossVectors(out.t, out.n).normalize();
    return out;
  }

  /** The point at angle theta, `radial` metres from the axis, in frame f. */
  static place(f: Frame, theta: number, radial: number, out: THREE.Vector3): THREE.Vector3 {
    const c = Math.cos(theta);
    const s = Math.sin(theta);
    return out.set(
      f.p.x + (-f.n.x * c + f.b.x * s) * radial,
      f.p.y + (-f.n.y * c + f.b.y * s) * radial,
      f.p.z + (-f.n.z * c + f.b.z * s) * radial,
    );
  }

  /** The direction from the axis toward the wall at theta. */
  static outward(f: Frame, theta: number, out: THREE.Vector3): THREE.Vector3 {
    const c = Math.cos(theta);
    const s = Math.sin(theta);
    return out.set(-f.n.x * c + f.b.x * s, -f.n.y * c + f.b.y * s, -f.n.z * c + f.b.z * s);
  }

  point(s: number, theta: number, radial: number, out: THREE.Vector3): THREE.Vector3 {
    return Track.place(this.frame(s, this.scratch), theta, radial, out);
  }

  /**
   * Put an object on the frame at s. In its own space x is the pipe's side,
   * y its up, and it faces along -z, down the drain. A direction around the
   * pipe at theta is (sin theta, -cos theta, 0) there.
   */
  orient(object: THREE.Object3D, s: number): void {
    const f = this.frame(s, this.scratch);
    negT.copy(f.t).negate();
    basis.makeBasis(f.b, f.n, negT);
    object.position.copy(f.p);
    object.quaternion.setFromRotationMatrix(basis);
  }

  /**
   * A patch of the pipe's inner surface, built in world space so it follows
   * the bends: from s0 to s1, theta from centre - half to centre + half, at
   * `radial` from the axis, facing the axis. u runs across (0 to uScale),
   * v along (in metres divided by vScale, offset by where the patch starts).
   */
  sector(s0: number, s1: number, centre: number, half: number, radial: number, around: number, uScale: number, vScale: number, vFromZero = false): THREE.BufferGeometry {
    const along = Math.max(1, Math.ceil(s1 - s0));
    const positions = new Float32Array((along + 1) * (around + 1) * 3);
    const normals = new Float32Array((along + 1) * (around + 1) * 3);
    const uvs = new Float32Array((along + 1) * (around + 1) * 2);
    const f = makeFrame();
    const v = new THREE.Vector3();
    const o = new THREE.Vector3();
    let k = 0;
    for (let i = 0; i <= along; i += 1) {
      const s = s0 + ((s1 - s0) * i) / along;
      this.frame(s, f);
      for (let j = 0; j <= around; j += 1) {
        const theta = centre - half + (2 * half * j) / around;
        Track.place(f, theta, radial, v);
        Track.outward(f, theta, o);
        positions[k * 3] = v.x;
        positions[k * 3 + 1] = v.y;
        positions[k * 3 + 2] = v.z;
        normals[k * 3] = -o.x;
        normals[k * 3 + 1] = -o.y;
        normals[k * 3 + 2] = -o.z;
        uvs[k * 2] = (j / around) * uScale;
        uvs[k * 2 + 1] = (vFromZero ? s - s0 : s) / vScale;
        k += 1;
      }
    }
    const index: number[] = [];
    for (let i = 0; i < along; i += 1) {
      for (let j = 0; j < around; j += 1) {
        const a = i * (around + 1) + j;
        const b = a + 1;
        const c = a + around + 1;
        const d = c + 1;
        index.push(a, b, c, b, d, c);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
    geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geometry.setIndex(index);
    geometry.computeBoundingSphere();
    return geometry;
  }
}
