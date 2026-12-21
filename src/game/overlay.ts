// What Gutter Ball draws on the kit's HUD canvas: a rail showing how far down
// the drain the marble is, with the player's best and the outfall marked, and
// short call-outs ("x4", "Close shave") that rise and fade.
//
// Everything is placed inside the room the kit leaves (hudroom.ts, from
// kit.hud.layout() each frame): a vertical rail at the right of the free area
// in a wide view or a phone on its side, a horizontal rail along the top of
// the free area on an upright phone, and on a short view with little height the
// call-outs are smaller.
import type { HudLayout } from '../platform/kit/types';
import { hudRoom, keepClear } from './hudroom';

export interface Callout { text: string; color: string; age: number; big: boolean }

export interface OverlayState {
  /** 0 to 1 down the drain. */
  progress: number;
  /** The best distance so far, 0 to 1 of the drain, or 0 for none. */
  best: number;
  /** CSS colour of the current kilometre's neon. */
  neon: string;
  callouts: Callout[];
  /** Kilometre marks along the rail. */
  marks: number;
  /** The player asked for less motion: call-outs fade in place instead of rising. */
  reducedMotion: boolean;
}

const FONT_SMALL = '600 12px system-ui, -apple-system, Segoe UI, sans-serif';
const FONT_BIG = '800 26px system-ui, -apple-system, Segoe UI, sans-serif';
const FONT_MID = '800 18px system-ui, -apple-system, Segoe UI, sans-serif';

export function clearOverlay(canvas: HTMLCanvasElement): void {
  const ctx = canvas.getContext('2d');
  if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
}

export function drawOverlay(canvas: HTMLCanvasElement, layout: HudLayout, state: OverlayState): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const room = hudRoom(layout);
  const c = room.clear;
  if (c.r - c.l < 60 || c.b - c.t < 40) return;
  ctx.save();
  keepClear(ctx, layout);

  const vertical = room.shape !== 'upright' && c.b - c.t > 150;
  ctx.lineCap = 'round';
  if (vertical) {
    const x = c.r - 10;
    const top = c.t + 26;
    const bottom = c.b - 10;
    const y = (p: number) => bottom - (bottom - top) * p;
    ctx.strokeStyle = 'rgba(232, 246, 255, 0.22)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(x, top);
    ctx.lineTo(x, bottom);
    ctx.stroke();
    ctx.strokeStyle = state.neon;
    ctx.beginPath();
    ctx.moveTo(x, bottom);
    ctx.lineTo(x, y(state.progress));
    ctx.stroke();
    ctx.fillStyle = 'rgba(232, 246, 255, 0.45)';
    for (let k = 1; k < state.marks; k += 1) ctx.fillRect(x - 6, y(k / state.marks) - 1, 4, 2);
    if (state.best > 0.01 && state.best < 1) {
      ctx.fillStyle = '#ffd34d';
      ctx.fillRect(x - 9, y(state.best) - 1.5, 18, 3);
      ctx.font = FONT_SMALL;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText('Best', x - 14, y(state.best));
    }
    ctx.fillStyle = '#fff2d0';
    ctx.font = FONT_SMALL;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillText('Outfall', x - 10, top - 14);
    ctx.beginPath();
    ctx.arc(x, top, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.shadowColor = state.neon;
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.arc(x, y(state.progress), 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
  } else {
    const yy = c.t + 10;
    const left = c.l + 4;
    const right = c.r - 52;
    const x = (p: number) => left + (right - left) * p;
    ctx.strokeStyle = 'rgba(232, 246, 255, 0.22)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(left, yy);
    ctx.lineTo(right, yy);
    ctx.stroke();
    ctx.strokeStyle = state.neon;
    ctx.beginPath();
    ctx.moveTo(left, yy);
    ctx.lineTo(x(state.progress), yy);
    ctx.stroke();
    if (state.best > 0.01 && state.best < 1) {
      ctx.fillStyle = '#ffd34d';
      ctx.fillRect(x(state.best) - 1.5, yy - 8, 3, 16);
    }
    ctx.fillStyle = '#fff2d0';
    ctx.font = FONT_SMALL;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('Outfall', right + 8, yy);
    ctx.fillStyle = '#ffffff';
    ctx.shadowColor = state.neon;
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.arc(x(state.progress), yy, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
  }

  // Call-outs rise from a third of the way down the free area and fade.
  const cx = (c.l + c.r) / 2 - (vertical ? 20 : 0);
  let baseY = c.t + (c.b - c.t) * 0.3 + (vertical ? 0 : 20);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const call of state.callouts) {
    const life = Math.max(0, 1 - call.age / 1.2);
    if (life <= 0) continue;
    ctx.globalAlpha = Math.min(1, life * 2);
    ctx.font = call.big && !room.tight ? FONT_BIG : FONT_MID;
    ctx.fillStyle = call.color;
    ctx.shadowColor = 'rgba(0, 0, 0, 0.8)';
    ctx.shadowBlur = 6;
    ctx.fillText(call.text, cx, baseY - (state.reducedMotion ? 0 : call.age * 24));
    baseY += call.big && !room.tight ? 32 : 24;
  }
  ctx.globalAlpha = 1;
  ctx.shadowBlur = 0;
  ctx.restore();
}
