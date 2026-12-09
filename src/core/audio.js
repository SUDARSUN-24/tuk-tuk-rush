/**
 * Audio manager: a tiny Web Audio synth host. No sound files at all.
 *
 * A game registers RECIPES: functions that build a few oscillators / noise bursts
 * for one sound effect, and LOOPS: long-running sounds (an engine) with a set(params)
 * method. play('coin') then runs the 'coin' recipe. The helpers in synth.js make
 * recipes short. Generated sounds cost no download and no decoding.
 *
 * Browsers only allow audio after a user gesture, so the AudioContext is created on
 * the first tap / click / key press (creating it earlier only logs a warning).
 *
 * Two separate "mute" ideas:
 * - muted: the player's choice (mute button). Saved between sessions.
 * - suspended: temporary, e.g. while an ad plays or the game is paused. Never
 *   overwrites the player's choice. Calls nest; each suspend() needs a resume().
 * Sound is audible only when both are off. Both act on one master gain, ramped
 * over a few ms so muting never clicks.
 */
const clamp01 = (v) => (Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 1);

export function createAudio(save, { master = 0.6 } = {}) {
  let muted = Boolean(save.get('muted', false));
  let suspendCount = 0;
  const listeners = [];
  const recipes = new Map();
  const loopRecipes = new Map();
  const loops = new Map(); // name -> running loop object
  let ctx = null;
  let out = null;
  let noiseBuffer = null;
  // Buses: every sound goes through one, so the player can set music and effects
  // separately. Volumes (0..1) are saved.
  const BUSES = ['sfx', 'music'];
  const savedVol = save.get('volumes', {}) || {};
  const volumes = Object.fromEntries(BUSES.map((b) => [b, clamp01(Number(savedVol[b] ?? 1))]));
  const buses = {};

  const notify = () => { for (const fn of listeners) fn(muted); };
  const audible = () => !muted && suspendCount === 0;

  function applyGain() {
    if (!ctx) return;
    out.gain.setTargetAtTime(audible() ? master : 0, ctx.currentTime, 0.015);
  }

  function unlock() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return; // very old browser: stay silent, the game still works
      ctx = new AC();
      out = ctx.createGain();
      out.gain.value = 0;
      // A gentle limiter so several sounds at once never clip.
      const limiter = ctx.createDynamicsCompressor();
      limiter.threshold.value = -10;
      limiter.ratio.value = 8;
      limiter.attack.value = 0.003;
      limiter.release.value = 0.15;
      out.connect(limiter).connect(ctx.destination);
      for (const b of BUSES) {
        buses[b] = ctx.createGain();
        buses[b].gain.value = volumes[b];
        buses[b].connect(out);
      }
      // One second of white noise, shared by every noisy sound.
      noiseBuffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      for (const [name, { recipe, bus }] of loopRecipes) loops.set(name, recipe(api.kit(bus)));
      applyGain();
    }
    if (ctx.state === 'suspended') ctx.resume();
  }
  for (const type of ['pointerdown', 'keydown', 'touchend']) {
    window.addEventListener(type, unlock, { capture: true, passive: true });
  }

  const api = {
    /** Everything a recipe needs: the context, its bus as output and shared noise. */
    kit(bus = 'sfx') { return { ctx, out: buses[bus] || out, noise: noiseBuffer, now: ctx.currentTime }; },

    /** register('coin', (kit, opts) => { ...build nodes... }, { bus: 'sfx' }) */
    register(name, recipe, { bus = 'sfx' } = {}) { recipes.set(name, { recipe, bus }); },

    /** registerLoop('engine', (kit) => ({ set(params) {} }), { bus: 'sfx' | 'music' }) */
    registerLoop(name, recipe, { bus = 'sfx' } = {}) {
      loopRecipes.set(name, { recipe, bus });
      if (ctx) loops.set(name, recipe(api.kit(bus)));
    },

    /** Volume 0..1 of a bus ('sfx' or 'music'); saved. */
    getVolume(bus) { return volumes[bus] ?? 1; },
    setVolume(bus, v) {
      if (!(bus in volumes)) return;
      volumes[bus] = clamp01(Number(v));
      save.set('volumes', { ...volumes });
      if (ctx && buses[bus]) buses[bus].gain.setTargetAtTime(volumes[bus], ctx.currentTime, 0.03);
    },

    /** Update a loop's parameters (does nothing before the first gesture). */
    setLoop(name, params) { loops.get(name)?.set(params); },

    /** Play a named sound effect; opts go to the recipe (e.g. { pitch: 1.2 }). */
    play(name, opts = {}) {
      if (!ctx || !audible()) return;
      const entry = recipes.get(name);
      if (entry) entry.recipe(api.kit(entry.bus), opts);
    },
    isMuted() { return muted; },
    isAudible() { return audible(); },
    setMuted(value) {
      muted = Boolean(value);
      save.set('muted', muted);
      applyGain();
      notify();
    },
    toggleMute() {
      api.setMuted(!muted);
      return muted;
    },
    suspend() { suspendCount++; applyGain(); },
    resume() { suspendCount = Math.max(0, suspendCount - 1); applyGain(); },
    /** fn(muted) on mute changes, e.g. to update the button icon. */
    onChange(fn) { listeners.push(fn); },
  };
  return api;
}
