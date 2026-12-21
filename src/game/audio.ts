// All of Gutter Ball's sound, made from oscillators and noise and sent to the
// kit's output: a driving synth track whose tempo and layers follow the
// marble's speed, the roll of glass on wet concrete, wind, rain, a tunnel
// echo, and an effect for every jump, landing, ring, near miss and crash.
import type { Kit } from '../platform/kit/types';

export type SoundName = 'jump' | 'land' | 'ring' | 'miss' | 'surge' | 'boost' | 'shave' | 'crash' | 'fall' | 'win' | 'charge' | 'start' | 'zone' | 'smash' | 'flood' | 'pulse' | 'crest' | 'caught' | 'thunder';

export interface SoundState {
  /** 0 to 1 of the run's top speed. */
  speed: number;
  grounded: boolean;
  surging: boolean;
  /** True while a run is being played (drums in), false on the menus. */
  playing: boolean;
  /** 0 to 1: how far down the drain, for the music's intensity. */
  depth: number;
  /** 0 to 1: how close the flood is behind (0 far or not yet loose, 1 at the marble). */
  flood: number;
}

export interface Sound {
  update(dt: number, state: SoundState): void;
  /** Play an effect. `level` shifts the pitch of rings (the multiplier). */
  play(name: SoundName, level?: number): void;
}

const A = 55;
const note = (n: number): number => A * Math.pow(2, n / 12);
// Four chords, two bars each: A minor, F, C, G.
const ROOTS: number[] = [0, -4, 3, -2];
const CHORDS: number[][] = [[12, 15, 19, 24], [8, 12, 15, 20], [15, 19, 22, 27], [10, 14, 17, 22]];
const BASS: number[] = [0, 0, 12, 0, 0, 12, 0, 7, 0, 0, 12, 0, 10, 0, 7, 5];
const ARP: number[] = [24, 27, 31, 36, 31, 27, 24, 19];

export function createSound(kit: Kit): Sound {
  const { ctx, out } = kit.audio;
  const master = ctx.createGain();
  master.gain.value = 0.9;
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -16;
  comp.ratio.value = 4;
  master.connect(comp).connect(out);

  // The tunnel: a long noisy reverb and a short slap-back echo.
  const seconds = 2.2;
  const impulse = ctx.createBuffer(2, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate);
  for (let channel = 0; channel < 2; channel += 1) {
    const data = impulse.getChannelData(channel);
    for (let i = 0; i < data.length; i += 1) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / data.length, 2.6);
  }
  const reverb = ctx.createConvolver();
  reverb.buffer = impulse;
  const wet = ctx.createGain();
  wet.gain.value = 0.35;
  reverb.connect(wet).connect(master);
  const echo = ctx.createDelay(1);
  echo.delayTime.value = 0.19;
  const feedback = ctx.createGain();
  feedback.gain.value = 0.28;
  const echoTone = ctx.createBiquadFilter();
  echoTone.type = 'lowpass';
  echoTone.frequency.value = 1800;
  echo.connect(echoTone).connect(feedback).connect(echo);
  echoTone.connect(master);
  const fx = ctx.createGain();
  fx.gain.value = 1;
  fx.connect(master);
  fx.connect(reverb);
  const fxEcho = ctx.createGain();
  fxEcho.gain.value = 0.35;
  fx.connect(fxEcho).connect(echo);

  const noiseBuffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const noiseData = noiseBuffer.getChannelData(0);
  for (let i = 0; i < noiseData.length; i += 1) noiseData[i] = Math.random() * 2 - 1;
  const noiseLoop = (): AudioBufferSourceNode => {
    const node = ctx.createBufferSource();
    node.buffer = noiseBuffer;
    node.loop = true;
    node.start();
    return node;
  };

  // ---- beds ------------------------------------------------------------------
  const rollFilter = ctx.createBiquadFilter();
  rollFilter.type = 'bandpass';
  rollFilter.Q.value = 1.4;
  rollFilter.frequency.value = 300;
  const rollGain = ctx.createGain();
  rollGain.gain.value = 0;
  noiseLoop().connect(rollFilter).connect(rollGain).connect(master);

  const windFilter = ctx.createBiquadFilter();
  windFilter.type = 'highpass';
  windFilter.frequency.value = 900;
  const windGain = ctx.createGain();
  windGain.gain.value = 0.02;
  noiseLoop().connect(windFilter).connect(windGain).connect(master);
  // The roar of the flood behind: low churning noise that swells as it closes in.
  const roarFilter = ctx.createBiquadFilter();
  roarFilter.type = 'lowpass';
  roarFilter.frequency.value = 300;
  roarFilter.Q.value = 2;
  const roarGain = ctx.createGain();
  roarGain.gain.value = 0;
  noiseLoop().connect(roarFilter).connect(roarGain).connect(master);

  const rainFilter = ctx.createBiquadFilter();
  rainFilter.type = 'bandpass';
  rainFilter.frequency.value = 5200;
  rainFilter.Q.value = 0.6;
  const rainGain = ctx.createGain();
  rainGain.gain.value = 0.03;
  noiseLoop().connect(rainFilter).connect(rainGain).connect(master);
  rainGain.connect(reverb);

  const rumble = ctx.createOscillator();
  rumble.type = 'sine';
  rumble.frequency.value = 38;
  const rumbleGain = ctx.createGain();
  rumbleGain.gain.value = 0;
  rumble.connect(rumbleGain).connect(master);
  rumble.start();

  // The pad: four detuned saws through a slow filter.
  const padFilter = ctx.createBiquadFilter();
  padFilter.type = 'lowpass';
  padFilter.frequency.value = 700;
  padFilter.Q.value = 2;
  const padGain = ctx.createGain();
  padGain.gain.value = 0.05;
  padFilter.connect(padGain).connect(master);
  padGain.connect(reverb);
  const pads: OscillatorNode[] = [];
  for (let i = 0; i < 4; i += 1) {
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.value = note(CHORDS[0][i]);
    o.detune.value = (i % 2 === 0 ? -1 : 1) * 9;
    o.connect(padFilter);
    o.start();
    pads.push(o);
  }

  const music = ctx.createGain();
  music.gain.value = 0.8;
  music.connect(master);
  const musicSend = ctx.createGain();
  musicSend.gain.value = 0.25;
  music.connect(musicSend).connect(echo);

  // ---- one-shots -------------------------------------------------------------
  const tone = (at: number, freq: number, type: OscillatorType, attack: number, decay: number, gain: number, dest: AudioNode, slideTo = 0, filter = 0): void => {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, at);
    if (slideTo > 0) o.frequency.exponentialRampToValueAtTime(slideTo, at + attack + decay);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(gain, at + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, at + attack + decay);
    if (filter > 0) {
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = filter;
      o.connect(f).connect(g);
    } else {
      o.connect(g);
    }
    g.connect(dest);
    o.start(at);
    o.stop(at + attack + decay + 0.05);
  };
  const noise = (at: number, type: BiquadFilterType, freq: number, q: number, attack: number, decay: number, gain: number, dest: AudioNode, sweepTo = 0): void => {
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(freq, at);
    if (sweepTo > 0) f.frequency.exponentialRampToValueAtTime(sweepTo, at + attack + decay);
    f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(gain, at + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, at + attack + decay);
    src.connect(f).connect(g).connect(dest);
    src.start(at, Math.random() * 1.5);
    src.stop(at + attack + decay + 0.05);
  };

  // ---- the sequencer ---------------------------------------------------------
  let step = 0;
  let nextAt = 0;
  let playing = false;
  let depth = 0;
  let speedNow = 0;
  let surging = false;

  const schedule = (i: number, at: number): void => {
    const bar = Math.floor(i / 16);
    const chord = Math.floor(bar / 2) % 4;
    const s = i % 16;
    if (s === 0 && bar % 2 === 0) {
      for (let k = 0; k < 4; k += 1) pads[k].frequency.setTargetAtTime(note(CHORDS[chord][k]), at, 0.08);
    }
    const root = ROOTS[chord];
    if (playing) {
      if (s % 4 === 0) {
        tone(at, 150, 'sine', 0.002, 0.28, 0.55, music, 42);
        noise(at, 'lowpass', 400, 0.7, 0.001, 0.05, 0.12, music);
      }
      if (s % 4 === 2 || (depth > 0.5 && s % 2 === 1)) noise(at, 'highpass', 7500, 0.8, 0.001, s % 4 === 2 ? 0.07 : 0.03, s % 4 === 2 ? 0.09 : 0.04, music);
      if (s === 4 || s === 12) noise(at, 'bandpass', 1800, 0.9, 0.002, 0.16, depth > 0.25 ? 0.2 : 0.1, music);
      if (BASS[s] >= 0) tone(at, note(root + BASS[s] - 12 + 12), 'sawtooth', 0.005, 0.16, 0.16, music, 0, 380 + speedNow * 900);
      if (depth > 0.15 || surging) {
        const n = ARP[(i + bar) % ARP.length];
        if (s % 2 === 0) tone(at, note(root + n), 'square', 0.004, 0.09, surging ? 0.05 : 0.03, music, 0, 2600);
      }
    } else if (s % 8 === 0) {
      tone(at, note(root + 12), 'triangle', 0.02, 0.6, 0.06, music, 0, 900);
    }
  };

  return {
    update(dt, state) {
      playing = state.playing;
      depth = state.depth;
      speedNow = state.speed;
      surging = state.surging;
      const now = ctx.currentTime;
      const bpm = playing ? 118 + depth * 34 + (surging ? 8 : 0) : 92;
      const sixteenth = 60 / bpm / 4;
      if (nextAt < now - 0.2 || nextAt > now + 1) nextAt = now + 0.05;
      while (nextAt < now + 0.12) {
        schedule(step, nextAt);
        step += 1;
        nextAt += sixteenth;
      }
      const k = Math.min(1, dt * 6);
      const roll = playing && state.grounded ? 0.04 + state.speed * 0.13 : 0.004;
      rollGain.gain.value += (roll - rollGain.gain.value) * k;
      rollFilter.frequency.value += (260 + state.speed * 1100 - rollFilter.frequency.value) * k;
      windGain.gain.value += ((playing ? 0.015 + state.speed * 0.07 : 0.015) - windGain.gain.value) * k;
      rumbleGain.gain.value += ((playing ? state.speed * 0.22 : 0.03) - rumbleGain.gain.value) * k;
      rumble.frequency.value = 34 + state.speed * 20;
      const near = playing ? state.flood : 0;
      roarGain.gain.value += (near * near * 0.55 - roarGain.gain.value) * k;
      roarFilter.frequency.value += (220 + near * 900 + Math.sin(now * 9) * 60 * near - roarFilter.frequency.value) * k;
      padGain.gain.value += ((playing ? 0.035 : 0.06) - padGain.gain.value) * k;
      padFilter.frequency.value += ((playing ? 500 + depth * 1400 + (surging ? 900 : 0) : 600) - padFilter.frequency.value) * k;
    },
    play(name, level = 1) {
      const at = ctx.currentTime + 0.005;
      switch (name) {
        case 'jump':
          tone(at, 320, 'square', 0.005, 0.16, 0.12, fx, 760, 2400);
          noise(at, 'highpass', 2000, 0.7, 0.005, 0.12, 0.06, fx);
          break;
        case 'land':
          tone(at, 120, 'sine', 0.003, 0.18, 0.35, fx, 50);
          noise(at, 'lowpass', 900, 0.8, 0.002, 0.12, 0.15, fx);
          break;
        case 'ring': {
          const n = 24 + Math.min(12, (level - 1) * 2);
          tone(at, note(n + 12), 'triangle', 0.003, 0.35, 0.2, fx);
          tone(at + 0.06, note(n + 19), 'triangle', 0.003, 0.4, 0.14, fx);
          tone(at + 0.12, note(n + 24), 'sine', 0.003, 0.5, 0.1, fx);
          break;
        }
        case 'miss':
          tone(at, note(31), 'triangle', 0.005, 0.25, 0.08, fx, note(24));
          break;
        case 'shave':
          noise(at, 'bandpass', 2400, 3, 0.01, 0.22, 0.22, fx, 700);
          tone(at, 900, 'sawtooth', 0.005, 0.1, 0.03, fx, 500, 3000);
          break;
        case 'surge':
          noise(at, 'bandpass', 300, 1.2, 0.05, 0.8, 0.35, fx, 4000);
          tone(at, 110, 'sawtooth', 0.02, 0.7, 0.15, fx, 440, 1600);
          break;
        case 'boost':
          tone(at, 220, 'square', 0.005, 0.3, 0.1, fx, 880, 2000);
          noise(at, 'highpass', 3000, 0.7, 0.01, 0.3, 0.1, fx);
          break;
        case 'charge':
          tone(at, note(36), 'sine', 0.004, 0.2, 0.12, fx);
          tone(at + 0.08, note(43), 'sine', 0.004, 0.3, 0.12, fx);
          break;
        case 'crash':
          noise(at, 'lowpass', 5000, 0.7, 0.002, 0.9, 0.7, fx, 200);
          noise(at, 'bandpass', 3200, 4, 0.001, 0.5, 0.35, fx);
          tone(at, 180, 'sawtooth', 0.003, 0.9, 0.3, fx, 30, 1200);
          for (let i = 0; i < 6; i += 1) tone(at + 0.03 + i * 0.05, 1500 + Math.random() * 3000, 'triangle', 0.002, 0.2, 0.05, fx);
          break;
        case 'fall':
          tone(at, 500, 'sine', 0.01, 1.3, 0.25, fx, 40);
          noise(at, 'bandpass', 1200, 1, 0.05, 1.2, 0.2, fx, 120);
          break;
        case 'win':
          for (let i = 0; i < 6; i += 1) tone(at + i * 0.11, note(24 + [0, 3, 7, 12, 15, 19][i]), 'triangle', 0.005, 0.8, 0.14, fx);
          noise(at, 'highpass', 3000, 0.6, 0.4, 1.6, 0.08, fx);
          break;
        case 'start':
          tone(at, note(12), 'sawtooth', 0.01, 0.4, 0.1, fx, note(24), 1500);
          break;
        case 'smash':
          noise(at, 'highpass', 2500, 0.8, 0.001, 0.45, 0.45, fx, 9000);
          noise(at, 'lowpass', 1400, 0.9, 0.001, 0.3, 0.5, fx, 120);
          tone(at, 90, 'square', 0.002, 0.25, 0.22, fx, 40, 900);
          for (let i = 0; i < 5; i += 1) tone(at + 0.02 + i * 0.04, 2200 + Math.random() * 2600, 'triangle', 0.001, 0.15, 0.05, fx);
          break;
        case 'flood':
          noise(at, 'lowpass', 200, 1.5, 0.4, 2.6, 0.6, fx, 1400);
          tone(at, 55, 'sawtooth', 0.3, 2.4, 0.18, fx, 38, 300);
          break;
        case 'pulse':
          noise(at, 'bandpass', 180, 2, 0.2, 1.4, 0.5, fx, 900);
          tone(at, note(7), 'sawtooth', 0.05, 1, 0.12, fx, note(10), 700);
          break;
        case 'crest':
          tone(at, note(31), 'square', 0.004, 0.12, 0.06, fx, 0, 2400);
          tone(at + 0.07, note(38), 'square', 0.004, 0.18, 0.06, fx, 0, 2400);
          break;
        case 'caught':
          noise(at, 'lowpass', 600, 1, 0.01, 1.8, 0.8, fx, 4000);
          tone(at, 140, 'sawtooth', 0.01, 1.4, 0.25, fx, 30, 800);
          break;
        case 'thunder': {
          // A crack overhead, then the roll of it down the pipe.
          const late = at + 0.15 + Math.random() * 0.5;
          noise(late, 'highpass', 1800, 0.7, 0.003, 0.25, 0.18, fx, 600);
          noise(late + 0.05, 'lowpass', 520, 0.8, 0.08, 2.6, 0.55, fx, 70);
          noise(late + 0.4, 'lowpass', 260, 1.2, 0.3, 2.2, 0.35, fx, 50);
          tone(late, 46, 'sine', 0.05, 2.2, 0.22, fx, 30);
          break;
        }
        case 'zone':
          tone(at, note(19), 'triangle', 0.01, 0.9, 0.12, fx);
          tone(at, note(26), 'triangle', 0.01, 0.9, 0.08, fx);
          noise(at, 'bandpass', 600, 1, 0.3, 1.2, 0.12, fx, 3000);
          break;
      }
    },
  };
}
