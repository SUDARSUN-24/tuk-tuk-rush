/**
 * Building blocks for generated sound effects (used by recipes registered with
 * audio.register). Each call schedules a few Web Audio nodes that stop and get
 * garbage-collected on their own when the sound ends.
 *
 * Envelope: a fast attack, then an exponential fall to silence over `dur` seconds,
 * the shape most "blip" and "hit" sounds have.
 */

/** An oscillator note. freq glides to `to` (if given) over the note. */
export function tone({ ctx, out, now }, { type = 'sine', freq = 440, to = null, start = 0, dur = 0.2, gain = 0.3, attack = 0.005, lowpass = 0 } = {}) {
  const t0 = now + start;
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (to) osc.frequency.exponentialRampToValueAtTime(to, t0 + dur);
  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, t0);
  env.gain.exponentialRampToValueAtTime(gain, t0 + attack);
  env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  let node = osc;
  if (lowpass) {
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = lowpass;
    node.connect(f);
    node = f;
  }
  node.connect(env).connect(out);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

/** Filtered white noise: whooshes, hits, crashes. The filter sweeps from freq to `to`. */
export function noise({ ctx, out, now, noise: buffer }, { start = 0, dur = 0.3, gain = 0.3, attack = 0.01, filter = 'bandpass', freq = 1000, to = null, q = 1 } = {}) {
  const t0 = now + start;
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  src.loop = true;
  const f = ctx.createBiquadFilter();
  f.type = filter;
  f.Q.value = q;
  f.frequency.setValueAtTime(freq, t0);
  if (to) f.frequency.exponentialRampToValueAtTime(to, t0 + dur);
  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, t0);
  env.gain.exponentialRampToValueAtTime(gain, t0 + attack);
  env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(f).connect(env).connect(out);
  src.start(t0, Math.random() * 0.5);
  src.stop(t0 + dur + 0.05);
}
