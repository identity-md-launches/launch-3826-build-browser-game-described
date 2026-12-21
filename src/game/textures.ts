// Every texture in Gutter Ball is painted here on canvases the kit hands out.
// Nothing is loaded: concrete, neon strips, grate bars, hazard paint, water,
// boost chevrons and the marble's glass swirl are all drawn in code.
import * as THREE from 'three';
import type { Kit } from '../platform/kit/types';

function context(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  return canvas.getContext('2d') as CanvasRenderingContext2D;
}

function finish(canvas: HTMLCanvasElement, colour: boolean, repeat: boolean): THREE.CanvasTexture {
  const texture = new THREE.CanvasTexture(canvas);
  if (repeat) {
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
  }
  if (colour) texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return texture;
}

/** A small seeded random source so textures look the same every time. */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface PipeTextures { map: THREE.CanvasTexture; glow: THREE.CanvasTexture; bump: THREE.CanvasTexture }

/**
 * Wet concrete panels with seams, bolts, rust runs and grime for the drain
 * wall, a matching glow map holding the neon strips, and a bump map. One
 * repeat covers a quarter of the pipe's circumference and 8 m of its length.
 */
export function pipeTextures(kit: Kit): PipeTextures {
  const size = 512;
  const rand = seeded(7);
  const canvas = kit.canvas2d(size, size);
  const ctx = context(canvas);
  const bumpCanvas = kit.canvas2d(size, size);
  const bump = context(bumpCanvas);
  const glowCanvas = kit.canvas2d(size, size);
  const glow = context(glowCanvas);

  ctx.fillStyle = '#2a2f3a';
  ctx.fillRect(0, 0, size, size);
  bump.fillStyle = '#808080';
  bump.fillRect(0, 0, size, size);
  // Speckle of aggregate.
  for (let i = 0; i < 9000; i += 1) {
    const x = rand() * size;
    const y = rand() * size;
    const v = 30 + rand() * 40;
    ctx.fillStyle = `rgba(${v}, ${v + 4}, ${v + 14}, ${(0.2 + rand() * 0.4).toFixed(2)})`;
    ctx.fillRect(x, y, 1 + rand() * 2, 1 + rand() * 2);
    const b = 100 + rand() * 80;
    bump.fillStyle = `rgba(${b}, ${b}, ${b}, 0.5)`;
    bump.fillRect(x, y, 2, 2);
  }
  // Large stains.
  for (let i = 0; i < 26; i += 1) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 20 + rand() * 70;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    const dark = rand() < 0.6;
    g.addColorStop(0, dark ? 'rgba(8, 10, 14, 0.35)' : 'rgba(80, 90, 110, 0.18)');
    g.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // Panel seams: across (u) and along (v).
  const seams = [0, 256];
  for (const y of seams) {
    ctx.fillStyle = '#12141a';
    ctx.fillRect(0, y, size, 5);
    ctx.fillStyle = 'rgba(120, 130, 150, 0.25)';
    ctx.fillRect(0, y + 5, size, 2);
    bump.fillStyle = '#202020';
    bump.fillRect(0, y, size, 6);
  }
  ctx.fillStyle = '#14161c';
  ctx.fillRect(0, 0, 4, size);
  bump.fillStyle = '#202020';
  bump.fillRect(0, 0, 5, size);
  // Bolts along every seam.
  for (const y of seams) {
    for (let x = 24; x < size; x += 64) {
      ctx.fillStyle = '#4a4f5c';
      ctx.beginPath();
      ctx.arc(x, y + 14, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(160, 90, 40, 0.45)';
      ctx.fillRect(x - 1, y + 17, 3, 10 + rand() * 30);
      bump.fillStyle = '#e0e0e0';
      bump.beginPath();
      bump.arc(x, y + 14, 4, 0, Math.PI * 2);
      bump.fill();
    }
  }
  // Grime runs along the flow.
  for (let i = 0; i < 70; i += 1) {
    const x = rand() * size;
    const y = rand() * size;
    ctx.fillStyle = `rgba(10, 14, 18, ${(0.1 + rand() * 0.2).toFixed(2)})`;
    ctx.fillRect(x, y, 1 + rand() * 3, 30 + rand() * 120);
  }

  // Neon: one strip along the pipe per repeat, broken into lit bars, plus a dim guide line.
  glow.fillStyle = '#000000';
  glow.fillRect(0, 0, size, size);
  const stripX = size * 0.5;
  for (let y = 12; y < size; y += 64) {
    glow.fillStyle = '#ffffff';
    glow.fillRect(stripX - 5, y, 10, 44);
    glow.fillStyle = 'rgba(255, 255, 255, 0.35)';
    glow.fillRect(stripX - 12, y - 4, 24, 52);
    ctx.fillStyle = '#d8e8ff';
    ctx.fillRect(stripX - 5, y, 10, 44);
  }
  glow.fillStyle = 'rgba(255, 255, 255, 0.22)';
  glow.fillRect(0, 0, 3, size);

  return { map: finish(canvas, true, true), glow: finish(glowCanvas, true, true), bump: finish(bumpCanvas, false, true) };
}

/** Steel bars in a frame, with a transparent background: grates and skylights. */
export function grateTexture(kit: Kit): THREE.CanvasTexture {
  const size = 256;
  const canvas = kit.canvas2d(size, size);
  const ctx = context(canvas);
  ctx.clearRect(0, 0, size, size);
  const bar = (x: number, y: number, w: number, h: number) => {
    const g = w > h ? ctx.createLinearGradient(0, y, 0, y + h) : ctx.createLinearGradient(x, 0, x + w, 0);
    g.addColorStop(0, '#59606e');
    g.addColorStop(0.5, '#c9d2e0');
    g.addColorStop(1, '#3a3f4a');
    ctx.fillStyle = g;
    ctx.fillRect(x, y, w, h);
  };
  for (let x = 0; x < size; x += 32) bar(x + 4, 0, 10, size);
  for (let y = 0; y < size; y += 64) bar(0, y + 26, size, 12);
  return finish(canvas, true, true);
}

/** Yellow and black hazard paint, scuffed. */
export function hazardTexture(kit: Kit): THREE.CanvasTexture {
  const size = 256;
  const rand = seeded(11);
  const canvas = kit.canvas2d(size, size);
  const ctx = context(canvas);
  ctx.fillStyle = '#16130c';
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = '#ffc21a';
  for (let i = -size; i < size * 2; i += 64) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 32, 0);
    ctx.lineTo(i + 32 + size, size);
    ctx.lineTo(i + size, size);
    ctx.closePath();
    ctx.fill();
  }
  for (let i = 0; i < 600; i += 1) {
    ctx.fillStyle = `rgba(20, 16, 10, ${(rand() * 0.5).toFixed(2)})`;
    ctx.fillRect(rand() * size, rand() * size, 1 + rand() * 4, 1 + rand() * 2);
  }
  return finish(canvas, true, true);
}

/** Bright arrows pointing along the pipe for boost pads. */
export function chevronTexture(kit: Kit): THREE.CanvasTexture {
  const w = 128;
  const h = 128;
  const canvas = kit.canvas2d(w, h);
  const ctx = context(canvas);
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 16;
  ctx.lineJoin = 'miter';
  // v runs along the pipe, so the point of each arrow is toward larger v (further down the drain).
  ctx.beginPath();
  ctx.moveTo(14, 40);
  ctx.lineTo(w / 2, 96);
  ctx.lineTo(w - 14, 40);
  ctx.stroke();
  return finish(canvas, true, true);
}

/** Streaks of moving water for the channel in the floor. */
export function waterTexture(kit: Kit): THREE.CanvasTexture {
  const w = 128;
  const h = 256;
  const rand = seeded(23);
  const canvas = kit.canvas2d(w, h);
  const ctx = context(canvas);
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 160; i += 1) {
    const x = rand() * w;
    const y = rand() * h;
    const len = 10 + rand() * 50;
    const a = 0.15 + rand() * 0.5;
    ctx.fillStyle = `rgba(${Math.floor(120 + rand() * 80)}, ${Math.floor(200 + rand() * 55)}, 255, ${a.toFixed(2)})`;
    ctx.fillRect(x, y, 1 + rand() * 2, len);
    if (y + len > h) ctx.fillRect(x, y - h, 1 + rand() * 2, len);
  }
  return finish(canvas, true, true);
}

/** Swirled glass for the marble: bands of colour wound around a dark core. */
export function marbleTexture(kit: Kit): THREE.CanvasTexture {
  const w = 512;
  const h = 256;
  const canvas = kit.canvas2d(w, h);
  const ctx = context(canvas);
  const base = ctx.createLinearGradient(0, 0, 0, h);
  base.addColorStop(0, '#101a3a');
  base.addColorStop(0.5, '#0b1026');
  base.addColorStop(1, '#101a3a');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, w, h);
  const bands = ['#2ef2ff', '#ff3cc8', '#fff27a'];
  for (let k = 0; k < 3; k += 1) {
    ctx.strokeStyle = bands[k];
    ctx.lineWidth = 16 - k * 3;
    ctx.beginPath();
    for (let x = 0; x <= w; x += 4) {
      const y = h / 2 + Math.sin((x / w) * Math.PI * 4 + k * 2.1) * (h * 0.32) + Math.sin((x / w) * Math.PI * 2 + k) * 10;
      if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
  for (let i = 0; i < 40; i += 1) ctx.fillRect((i * 97) % w, (i * 53) % h, 3, 3);
  return finish(canvas, true, true);
}

/** A soft round glow for halos. */
export function glowTexture(kit: Kit): THREE.CanvasTexture {
  const size = 128;
  const canvas = kit.canvas2d(size, size);
  const ctx = context(canvas);
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255, 255, 255, 1)');
  g.addColorStop(0.25, 'rgba(255, 255, 255, 0.55)');
  g.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return finish(canvas, true, false);
}
