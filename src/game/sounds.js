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

  /**
   * Tuk-tuk horn, held: sounds for as long as H or the HONK button is held.
   * Two square waves a third apart give the nasal two-tone; a fast amplitude flutter
   * (~34 Hz) gives the buzzy "prrrrrp" rasp of a cheap electric horn. A slow pitch wobble
   * keeps a long honk from sounding like a test tone.
   */
  audio.registerLoop('horn', ({ ctx, out }) => {
    const a = ctx.createOscillator();
    const b = ctx.createOscillator();
    a.type = 'square';
    b.type = 'square';
    a.frequency.value = 466;
    b.frequency.value = 587;
    const mixB = ctx.createGain();
    mixB.gain.value = 0.75;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 2600;
    lp.Q.value = 3; // a little resonance: the tinny horn-cone sound
    const flutter = ctx.createGain();
    flutter.gain.value = 0.65;
    const flutterLfo = ctx.createOscillator();
    flutterLfo.type = 'square';
    flutterLfo.frequency.value = 34;
    const flutterDepth = ctx.createGain();
    flutterDepth.gain.value = 0.35;
    flutterLfo.connect(flutterDepth).connect(flutter.gain);
    const wobble = ctx.createOscillator();
    wobble.frequency.value = 5;
    const wobbleDepth = ctx.createGain();
    wobbleDepth.gain.value = 6; // +-6 Hz
    wobble.connect(wobbleDepth);
    wobbleDepth.connect(a.frequency);
    wobbleDepth.connect(b.frequency);
    const level = ctx.createGain();
    level.gain.value = 0;
    a.connect(lp);
    b.connect(mixB).connect(lp);
    lp.connect(flutter).connect(level).connect(out);
    for (const n of [a, b, flutterLfo, wobble]) n.start();
    return {
      set({ on }) {
        // Fast attack, quick release: a tap is a short "meep", a hold is a long "prrrrp".
        level.gain.setTargetAtTime(on ? CONFIG.audio.horn : 0, ctx.currentTime, on ? 0.008 : 0.025);
      },
    };
  });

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
