import { tone, noise } from '../core/synth.js';
import { CONFIG } from './config.js';

/**
 * Every Tuk-Tuk Rush sound, generated with Web Audio (no files).
 * Recipes are short on purpose: a sound effect is usually 1-3 notes or noise
 * bursts with a pitch or filter sweep.
 */
export function registerSounds(audio) {
  audio.register('coin', (k, { pitch = 1 }) => {
    tone(k, { type: 'square', freq: 1320 * pitch, dur: 0.07, gain: 0.07, lowpass: 5000 });
    tone(k, { type: 'square', freq: 1760 * pitch, start: 0.055, dur: 0.12, gain: 0.06, lowpass: 5000 });
  });

  audio.register('swerve', (k) => {
    noise(k, { filter: 'bandpass', freq: 500, to: 2000, dur: 0.22, gain: 0.14, q: 0.9 });
  });

  // Whoosh of the car going past, plus a rising chime that climbs with the combo.
  audio.register('nearmiss', (k, { combo = 1 }) => {
    noise(k, { filter: 'bandpass', freq: 3200, to: 500, dur: 0.4, gain: 0.3, attack: 0.02, q: 0.7 });
    const p = Math.pow(2, (Math.min(combo, 6) - 1) * (2 / 12)); // up a whole tone per combo step
    tone(k, { type: 'triangle', freq: 784 * p, to: 1568 * p, start: 0.03, dur: 0.22, gain: 0.12 });
  });

  audio.register('pickup', (k) => {
    [523, 659, 784].forEach((f, i) => tone(k, { type: 'triangle', freq: f, start: i * 0.07, dur: 0.2, gain: 0.16 }));
  });

  audio.register('delivered', (k) => {
    [523, 659, 784, 1047].forEach((f, i) => tone(k, { type: 'triangle', freq: f, start: i * 0.065, dur: 0.24, gain: 0.16 }));
    tone(k, { type: 'sine', freq: 2093, start: 0.26, dur: 0.7, gain: 0.08 });
  });

  audio.register('fail', (k) => {
    tone(k, { type: 'square', freq: 330, to: 220, dur: 0.28, gain: 0.08, lowpass: 1400 });
    tone(k, { type: 'square', freq: 247, to: 160, start: 0.2, dur: 0.4, gain: 0.08, lowpass: 1200 });
  });

  audio.register('crash', (k) => {
    noise(k, { filter: 'lowpass', freq: 3000, to: 180, dur: 0.9, gain: 0.55, attack: 0.002, q: 0.5 });
    tone(k, { type: 'sine', freq: 130, to: 38, dur: 0.5, gain: 0.55, attack: 0.002 });
    noise(k, { filter: 'bandpass', freq: 3500, to: 2200, dur: 0.3, gain: 0.25, attack: 0.002, q: 3 }); // metal
    tone(k, { type: 'square', freq: 1900, to: 700, start: 0.04, dur: 0.12, gain: 0.05, lowpass: 4000 }); // glass tinkle
    tone(k, { type: 'square', freq: 2400, to: 900, start: 0.1, dur: 0.1, gain: 0.04, lowpass: 4000 });
  });

  // Horns (Garage > Horns). Each is a held sound: horn-<id>.
  registerHorns(audio);

  // New district: a Thai gong (khong). A low sine with the gong's inharmonic overtones
  // (about 2.76x and 5.4x) decaying at different speeds, then a bright rising chime.
  audio.register('district', (k) => {
    tone(k, { type: 'sine', freq: 196, dur: 2.2, gain: 0.32, attack: 0.004 });
    tone(k, { type: 'sine', freq: 196 * 2.76, dur: 1.1, gain: 0.1, attack: 0.004 });
    tone(k, { type: 'sine', freq: 196 * 5.4, dur: 0.45, gain: 0.05, attack: 0.004 });
    noise(k, { filter: 'bandpass', freq: 1800, dur: 0.08, gain: 0.08, attack: 0.002, q: 2 }); // mallet strike
    [784, 988, 1175, 1568].forEach((f, i) => tone(k, { type: 'triangle', freq: f, start: 0.35 + i * 0.07, dur: 0.3, gain: 0.08 }));
  });

  audio.register('mission', (k) => {
    [659, 880, 1319].forEach((f, i) => tone(k, { type: 'square', freq: f, start: i * 0.06, dur: 0.16, gain: 0.07, lowpass: 4000 }));
    tone(k, { type: 'triangle', freq: 1760, start: 0.2, dur: 0.5, gain: 0.1 });
  });

  audio.register('splash', (k) => {
    noise(k, { filter: 'lowpass', freq: 2600, to: 400, dur: 0.5, gain: 0.35, attack: 0.005, q: 0.7 });
    noise(k, { filter: 'bandpass', freq: 5000, to: 2500, start: 0.05, dur: 0.35, gain: 0.12, q: 1 });
  });

  // Small dog: two short barks, a pitch drop each with a bit of breathy noise.
  audio.register('woof', (k) => {
    for (const start of [0, 0.16]) {
      tone(k, { type: 'sawtooth', freq: 620, to: 330, start, dur: 0.1, gain: 0.12, lowpass: 1800, attack: 0.004 });
      noise(k, { filter: 'bandpass', freq: 900, start, dur: 0.08, gain: 0.08, q: 2 });
    }
  });

  // Krating Daeng: can pop "pssht", then a rising jet whoosh.
  audio.register('boost', (k) => {
    noise(k, { filter: 'highpass', freq: 3000, dur: 0.18, gain: 0.25, attack: 0.002, q: 0.5 });
    noise(k, { filter: 'bandpass', freq: 300, to: 2400, start: 0.1, dur: 0.9, gain: 0.3, attack: 0.05, q: 1.2 });
    tone(k, { type: 'sawtooth', freq: 110, to: 330, start: 0.1, dur: 0.8, gain: 0.12, lowpass: 1500 });
  });

  // Amulet: a temple bell, a sine with a slightly detuned partner and a long tail.
  audio.register('shield', (k) => {
    tone(k, { type: 'sine', freq: 1046, dur: 1.4, gain: 0.18, attack: 0.003 });
    tone(k, { type: 'sine', freq: 1046 * 2.01, dur: 0.8, gain: 0.07, attack: 0.003 });
    tone(k, { type: 'sine', freq: 1046 * 2.76, dur: 0.4, gain: 0.04, attack: 0.003 });
  });

  audio.register('powerup', (k) => {
    [523, 784, 1046, 1568].forEach((f, i) => tone(k, { type: 'triangle', freq: f, start: i * 0.05, dur: 0.18, gain: 0.12 }));
  });

  audio.register('smash', (k) => {
    noise(k, { filter: 'lowpass', freq: 2400, to: 300, dur: 0.45, gain: 0.45, attack: 0.002, q: 0.6 });
    tone(k, { type: 'sine', freq: 160, to: 50, dur: 0.3, gain: 0.4, attack: 0.002 });
    noise(k, { filter: 'bandpass', freq: 4000, to: 2500, start: 0.03, dur: 0.2, gain: 0.15, q: 3 });
  });

  // Tyres: a short squeal (bandpassed noise with a falling pitch).
  audio.register('brake', (k) => {
    noise(k, { filter: 'bandpass', freq: 2600, to: 1500, dur: 0.45, gain: 0.12, attack: 0.02, q: 6 });
  });

  audio.register('screech', (k) => {
    noise(k, { filter: 'bandpass', freq: 3200, to: 2200, dur: 0.6, gain: 0.14, attack: 0.02, q: 8 });
    tone(k, { type: 'sawtooth', freq: 900, to: 700, dur: 0.5, gain: 0.03, lowpass: 3000 });
  });

  audio.register('jump', (k) => {
    noise(k, { filter: 'bandpass', freq: 400, to: 1800, dur: 0.5, gain: 0.25, attack: 0.02, q: 1 });
    tone(k, { type: 'triangle', freq: 330, to: 880, dur: 0.35, gain: 0.1 });
  });

  audio.register('land', (k) => {
    tone(k, { type: 'sine', freq: 120, to: 45, dur: 0.25, gain: 0.45, attack: 0.002 });
    noise(k, { filter: 'lowpass', freq: 900, dur: 0.2, gain: 0.25, attack: 0.002 });
  });

  audio.register('spin', (k) => {
    noise(k, { filter: 'bandpass', freq: 800, to: 3000, dur: 0.45, gain: 0.18, q: 2 });
  });

  // Police "you're in trouble" whoop: a fast rising sweep, twice.
  audio.register('busted', (k) => {
    for (const start of [0, 0.25]) tone(k, { type: 'sawtooth', freq: 500, to: 1400, start, dur: 0.22, gain: 0.08, lowpass: 2500 });
  });

  /** Siren: a wail sweeping up and down (a sawtooth whose pitch follows a slow LFO). */
  audio.registerLoop('siren', ({ ctx, out }) => {
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.value = 950;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.55;
    const depth = ctx.createGain();
    depth.gain.value = 320;
    lfo.connect(depth).connect(osc.frequency);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 2200;
    const level = ctx.createGain();
    level.gain.value = 0;
    osc.connect(lp).connect(level).connect(out);
    osc.start();
    lfo.start();
    return {
      set({ on }) { level.gain.setTargetAtTime(on ? 0.05 : 0, ctx.currentTime, 0.2); },
    };
  });

  // Camera shutter: two quick clicks of filtered noise.
  audio.register('camera', (k) => {
    noise(k, { filter: 'highpass', freq: 2500, dur: 0.04, gain: 0.3, attack: 0.001 });
    noise(k, { filter: 'highpass', freq: 1800, start: 0.07, dur: 0.05, gain: 0.25, attack: 0.001 });
  });

  // Thunder: a long, low noise rumble with a crack at the start.
  audio.register('thunder', (k) => {
    noise(k, { filter: 'lowpass', freq: 1800, to: 120, dur: 2.6, gain: 0.5, attack: 0.01, q: 0.4 });
    noise(k, { filter: 'lowpass', freq: 300, start: 0.3, dur: 2.2, gain: 0.35, attack: 0.3, q: 0.3 });
  });

  /** Rain: steady filtered noise; level follows the storm strength. */
  audio.registerLoop('rain', ({ ctx, out, noise: buffer }) => {
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 900;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 7000;
    const level = ctx.createGain();
    level.gain.value = 0;
    src.connect(hp).connect(lp).connect(level).connect(out);
    src.start();
    return { set({ level: l = 0 }) { level.gain.setTargetAtTime(l * 0.16, ctx.currentTime, 0.4); } };
  });

  audio.register('tick', (k) => {
    tone(k, { type: 'square', freq: 1000, dur: 0.05, gain: 0.05, lowpass: 3000 });
  });

  /**
   * Two-stroke engine: a sawtooth through a low-pass filter, chopped by a square-wave
   * LFO at half the firing rate. The chop is the "put-put" that makes it a tuk-tuk
   * and not a car. Pitch, brightness and loudness follow the speed.
   */
  audio.registerLoop('engine', ({ ctx, out, noise: buffer }) => {
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    const sub = ctx.createOscillator();
    sub.type = 'sine';
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = 2;
    const chop = ctx.createGain();
    chop.gain.value = 0.5;
    const lfo = ctx.createOscillator();
    lfo.type = 'square';
    const lfoDepth = ctx.createGain();
    lfoDepth.gain.value = 0.45;
    lfo.connect(lfoDepth).connect(chop.gain);
    const rattle = ctx.createBufferSource();
    rattle.buffer = buffer;
    rattle.loop = true;
    const rattleFilter = ctx.createBiquadFilter();
    rattleFilter.type = 'bandpass';
    rattleFilter.frequency.value = 900;
    rattleFilter.Q.value = 1.5;
    const rattleGain = ctx.createGain();
    rattleGain.gain.value = 0.12;
    const level = ctx.createGain();
    level.gain.value = 0;
    osc.connect(lp);
    sub.connect(lp);
    rattle.connect(rattleFilter).connect(rattleGain).connect(lp);
    lp.connect(chop).connect(level).connect(out);
    for (const n of [osc, sub, lfo, rattle]) n.start();

    return {
      /** speed 0..1, on = engine running */
      set({ speed = 0, on = true }) {
        const t = ctx.currentTime;
        const f = 34 + speed * 48;
        osc.frequency.setTargetAtTime(f, t, 0.12);
        sub.frequency.setTargetAtTime(f / 2, t, 0.12);
        lfo.frequency.setTargetAtTime(f / 2, t, 0.12);
        lp.frequency.setTargetAtTime(420 + speed * 900, t, 0.12);
        level.gain.setTargetAtTime(on ? CONFIG.audio.engine * (0.55 + 0.45 * speed) : 0, t, on ? 0.15 : 0.35);
      },
    };
  });
}

const midi = (m) => 440 * Math.pow(2, (m - 69) / 12);

/**
 * A sound that plays while held. Its nodes are built when it starts and stopped shortly
 * after release, so five horns waiting in the garage cost nothing until one sounds.
 * build(kit, level) returns { gain, nodes: [things with .stop()], tick?(t, kit), attack, release }.
 */
function heldLoop(audio, name, build) {
  audio.registerLoop(name, (kit) => {
    const { ctx } = kit;
    let active = null;
    return {
      set({ on }) {
        const t = ctx.currentTime;
        if (on && !active) {
          const level = ctx.createGain();
          level.gain.value = 0;
          level.connect(kit.out);
          active = { level, ...build({ ...kit, now: t }, level) };
          level.gain.setTargetAtTime(active.gain, t, active.attack ?? 0.008);
        } else if (!on && active) {
          const a = active;
          active = null;
          a.level.gain.setTargetAtTime(0, t, a.release ?? 0.025);
          for (const n of a.nodes) n.stop(t + 0.4);
          setTimeout(() => a.level.disconnect(), 600);
        }
        if (active && active.tick) active.tick(t, { ...kit, out: active.level, now: t });
      },
    };
  });
}

function osc(ctx, type, freq) {
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.value = freq;
  o.start();
  return o;
}

function registerHorns(audio) {
  /**
   * Classic tuk-tuk horn: two square waves a third apart (the nasal two-tone), a fast
   * ~34 Hz amplitude flutter (the buzzy "prrrrp" rasp) and a slow pitch wobble.
   */
  heldLoop(audio, 'horn-classic', ({ ctx }, out) => {
    const a = osc(ctx, 'square', 466);
    const b = osc(ctx, 'square', 587);
    const mixB = ctx.createGain();
    mixB.gain.value = 0.75;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 2600;
    lp.Q.value = 3;
    const flutter = ctx.createGain();
    flutter.gain.value = 0.65;
    const lfo = osc(ctx, 'square', 34);
    const depth = ctx.createGain();
    depth.gain.value = 0.35;
    lfo.connect(depth).connect(flutter.gain);
    const wob = osc(ctx, 'sine', 5);
    const wobDepth = ctx.createGain();
    wobDepth.gain.value = 6;
    wob.connect(wobDepth);
    wobDepth.connect(a.frequency);
    wobDepth.connect(b.frequency);
    a.connect(lp);
    b.connect(mixB).connect(lp);
    lp.connect(flutter).connect(out);
    return { gain: CONFIG.audio.horn, nodes: [a, b, lfo, wob] };
  });

  // Bicycle bell: ring-ring-ring while held (a bright bell partial set, struck repeatedly).
  heldLoop(audio, 'horn-bell', ({ ctx }) => {
    let next = ctx.currentTime;
    return {
      gain: 1,
      attack: 0.002,
      nodes: [],
      tick(t, kit) {
        while (next < t + 0.12) {
          const start = Math.max(0, next - t);
          tone(kit, { type: 'sine', freq: 2350, dur: 0.22, gain: 0.2, start, attack: 0.002 });
          tone(kit, { type: 'sine', freq: 2350 * 2.32, dur: 0.12, gain: 0.08, start, attack: 0.002 });
          next += 0.16;
        }
      },
    };
  });

  // Elephant trumpet: a brassy sawtooth that bends up, with vibrato and breathy noise.
  heldLoop(audio, 'horn-elephant', ({ ctx, noise: buffer }, out) => {
    const t = ctx.currentTime;
    const s = osc(ctx, 'sawtooth', 240);
    s.frequency.setValueAtTime(240, t);
    s.frequency.exponentialRampToValueAtTime(560, t + 0.35);
    const vib = osc(ctx, 'sine', 7);
    const vibDepth = ctx.createGain();
    vibDepth.gain.value = 22;
    vib.connect(vibDepth).connect(s.frequency);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1100;
    bp.Q.value = 1.2;
    const breath = ctx.createBufferSource();
    breath.buffer = buffer;
    breath.loop = true;
    breath.start();
    const bGain = ctx.createGain();
    bGain.gain.value = 0.25;
    s.connect(bp);
    breath.connect(bGain).connect(bp);
    bp.connect(out);
    return { gain: 0.26, attack: 0.03, release: 0.08, nodes: [s, vib, breath] };
  });

  // River-boat horn: two low sawtooths (a fifth apart) through a dark filter, slow attack.
  heldLoop(audio, 'horn-boat', ({ ctx }, out) => {
    const a = osc(ctx, 'sawtooth', 98);
    const b = osc(ctx, 'sawtooth', 147.5);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 520;
    lp.Q.value = 2;
    a.connect(lp);
    b.connect(lp);
    lp.connect(out);
    return { gain: 0.12, attack: 0.07, release: 0.12, nodes: [a, b] }; // measured: as loud as the classic
  });

  // La Cucaracha (old Spanish/Mexican folk tune, public domain), the classic musical car horn.
  const TUNE = [[67, 1], [67, 1], [67, 1], [72, 2], [76, 3], [67, 1], [67, 1], [67, 1], [72, 2], [76, 3],
    [72, 1], [72, 1], [71, 1], [71, 1], [69, 1], [69, 1], [67, 4]];
  const UNIT = 0.13;
  heldLoop(audio, 'horn-cucaracha', ({ ctx }) => {
    let next = ctx.currentTime;
    let i = 0;
    return {
      gain: 1,
      attack: 0.002,
      nodes: [],
      tick(t, kit) {
        while (next < t + 0.12) {
          const [m, len] = TUNE[i % TUNE.length];
          const start = Math.max(0, next - t);
          const dur = len * UNIT * 0.9;
          tone(kit, { type: 'square', freq: midi(m), dur, gain: 0.11, start, attack: 0.005, lowpass: 2600 });
          tone(kit, { type: 'square', freq: midi(m) * 1.005, dur, gain: 0.08, start, attack: 0.005, lowpass: 2600 });
          next += len * UNIT;
          i++;
        }
      },
    };
  });
}

/**
 * Generated radio. A tiny sequencer schedules 16th-note steps a moment ahead (Web Audio
 * timing is sample-accurate when sounds are scheduled in advance). Melodies come from a
 * seeded random walk over a pentatonic scale, so each station has its own fixed tune.
 *   Luk Thung FM: Thai country style: ching-chap small cymbals, a khaen-like drone,
 *     a plucked phin-like lead, minor pentatonic over Am-G-Am-Em.
 *   T-Pop 99: four-on-the-floor pop over C-G-Am-F, synth bass and chord stabs.
 */
export function registerRadio(audio) {
  audio.registerLoop('radio', (kit) => {
    const { ctx } = kit;
    const bus = ctx.createGain();
    bus.gain.value = 0;
    bus.connect(kit.out);
    let station = 'off';
    let song = null;
    let next = 0;
    let step = 0;
    return {
      set({ station: want = 'off' }) {
        const now = ctx.currentTime;
        if (want !== station) {
          station = want;
          song = want === 'off' ? null : makeSong(want);
          step = 0;
          next = now + 0.1;
          bus.gain.setTargetAtTime(song ? CONFIG.radio.volume : 0, now, 0.3);
        }
        if (!song) return;
        if (next < now) next = now + 0.05; // fell behind (tab was hidden): pick up from now
        const k = { ...kit, out: bus, now };
        while (next < now + 0.3) {
          song.play(step, next - now, k);
          next += song.stepDur;
          step++;
        }
      },
    };
  }, { bus: 'music' });
}

function lcg(seed) {
  let s = seed >>> 0;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
}

function makeMelody(rand, scale, bars) {
  // Per bar: note onsets from a rhythm template, pitches by a small random walk.
  const rhythms = [[0, 4, 8, 12], [0, 3, 6, 8, 12], [0, 2, 4, 8, 10, 12], [0, 6, 8, 14], [0, 4, 6, 8, 12, 14]];
  const notes = [];
  let idx = Math.floor(scale.length / 2);
  for (let b = 0; b < bars; b++) {
    const r = rhythms[Math.floor(rand() * rhythms.length)];
    const bar = new Map();
    r.forEach((s, j) => {
      idx = Math.max(0, Math.min(scale.length - 1, idx + Math.floor(rand() * 5) - 2));
      const len = (r[j + 1] ?? 16) - s;
      bar.set(s, { m: scale[idx], len });
    });
    notes.push(bar);
  }
  return notes;
}

function makeSong(id) {
  const st = CONFIG.radio.stations.find((s) => s.id === id);
  const stepDur = 60 / st.tempo / 4;
  const rand = lcg(id === 'lukthung' ? 9 : 99);
  if (id === 'lukthung') {
    const prog = [{ r: 45, minor: true }, { r: 43, minor: false }, { r: 45, minor: true }, { r: 40, minor: true }];
    const scale = [69, 72, 74, 76, 79, 81, 84]; // A minor pentatonic
    const a = makeMelody(rand, scale, 4);
    const bPart = makeMelody(rand, scale, 4);
    const form = [...a, ...a, ...bPart, ...a]; // A A B A
    return {
      stepDur,
      play(step, start, k) {
        const s = step % 16;
        const bar = Math.floor(step / 16);
        const ch = prog[bar % 4];
        if (s === 2 || s === 6 || s === 10 || s === 14) { // ching: open, ringing
          noise(k, { filter: 'highpass', freq: 7000, dur: 0.12, gain: 0.05, start });
          tone(k, { type: 'sine', freq: 2900, dur: 0.3, gain: 0.012, start });
        }
        if (s === 0 || s === 8) { // chap: damped; plus the kick
          noise(k, { filter: 'highpass', freq: 5500, dur: 0.03, gain: 0.05, start });
          tone(k, { type: 'sine', freq: 110, to: 45, dur: 0.22, gain: 0.32, start, attack: 0.002 });
        }
        if (s === 6 || s === 14) tone(k, { type: 'sine', freq: 230, to: 150, dur: 0.15, gain: 0.12, start }); // thon drum
        if (s === 0) tone(k, { type: 'triangle', freq: midi(ch.r), dur: stepDur * 7, gain: 0.2, start, lowpass: 900 });
        if (s === 8) tone(k, { type: 'triangle', freq: midi(ch.r + 7), dur: stepDur * 4, gain: 0.18, start, lowpass: 900 });
        if (s === 12) tone(k, { type: 'triangle', freq: midi(ch.r + 12), dur: stepDur * 4, gain: 0.15, start, lowpass: 900 });
        if (s === 0) { // khaen-like drone chord for the bar
          for (const iv of [24, ch.minor ? 27 : 28, 31]) {
            tone(k, { type: 'sawtooth', freq: midi(ch.r + iv), dur: stepDur * 15, gain: 0.012, start, attack: 0.08, lowpass: 1100 });
          }
        }
        const note = form[bar % form.length].get(s);
        if (note) { // phin-like pluck
          const f = midi(note.m);
          tone(k, { type: 'triangle', freq: f * 0.985, to: f, dur: Math.min(0.45, stepDur * note.len), gain: 0.11, start, attack: 0.004 });
          tone(k, { type: 'square', freq: f * 2, dur: 0.08, gain: 0.015, start, lowpass: 3000 });
        }
      },
    };
  }
  // T-Pop 99
  const prog = [{ r: 48, minor: false }, { r: 43, minor: false }, { r: 45, minor: true }, { r: 41, minor: false }];
  const scale = [72, 74, 76, 79, 81, 84, 86]; // C major pentatonic
  const a = makeMelody(rand, scale, 4);
  const bPart = makeMelody(rand, scale, 4);
  const form = [...a, ...bPart, ...a, ...bPart];
  return {
    stepDur,
    play(step, start, k) {
      const s = step % 16;
      const bar = Math.floor(step / 16);
      const ch = prog[bar % 4];
      if (s % 4 === 0) tone(k, { type: 'sine', freq: 120, to: 42, dur: 0.2, gain: 0.34, start, attack: 0.002 }); // kick
      if (s === 4 || s === 12) { // snare
        noise(k, { filter: 'bandpass', freq: 1900, dur: 0.16, gain: 0.16, start, q: 0.8 });
        tone(k, { type: 'triangle', freq: 190, dur: 0.08, gain: 0.08, start });
      }
      if (s % 2 === 0) noise(k, { filter: 'highpass', freq: 8000, dur: 0.035, gain: s % 4 === 2 ? 0.045 : 0.025, start }); // hats
      if (s % 2 === 0) tone(k, { type: 'sawtooth', freq: midi(ch.r + (s % 4 === 2 ? 12 : 0)), dur: stepDur * 1.6, gain: 0.08, start, lowpass: 700 });
      if (s === 2 || s === 6 || s === 10 || s === 14) { // chord stabs
        for (const iv of [24, ch.minor ? 27 : 28, 31]) tone(k, { type: 'square', freq: midi(ch.r + iv), dur: 0.11, gain: 0.014, start, lowpass: 2400 });
      }
      const note = form[bar % form.length].get(s);
      if (note) tone(k, { type: 'square', freq: midi(note.m), dur: Math.min(0.4, stepDur * note.len * 0.9), gain: 0.04, start, attack: 0.01, lowpass: 3200 });
    },
  };
}
