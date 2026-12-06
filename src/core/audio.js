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
      // One second of white noise, shared by every noisy sound.
      noiseBuffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      for (const [name, recipe] of loopRecipes) loops.set(name, recipe(api.kit()));
      applyGain();
    }
    if (ctx.state === 'suspended') ctx.resume();
  }
  for (const type of ['pointerdown', 'keydown', 'touchend']) {
    window.addEventListener(type, unlock, { capture: true, passive: true });
  }

  const api = {
    /** Everything a recipe needs: the context, the output node and shared noise. */
    kit() { return { ctx, out, noise: noiseBuffer, now: ctx.currentTime }; },

    /** register('coin', (kit, opts) => { ...build nodes... }) */
    register(name, recipe) { recipes.set(name, recipe); },

    /** registerLoop('engine', (kit) => ({ set(params) {}, stop() {} })) */
    registerLoop(name, recipe) {
      loopRecipes.set(name, recipe);
      if (ctx) loops.set(name, recipe(api.kit()));
    },

    /** Update a loop's parameters (does nothing before the first gesture). */
    setLoop(name, params) { loops.get(name)?.set(params); },

    /** Play a named sound effect; opts go to the recipe (e.g. { pitch: 1.2 }). */
    play(name, opts = {}) {
      if (!ctx || !audible()) return;
      const recipe = recipes.get(name);
      if (recipe) recipe(api.kit(), opts);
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
