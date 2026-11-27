/**
 * Audio manager stub. No sounds yet, but the game already calls play('coin') etc.,
 * so adding real audio later means filling in this one file.
 *
 * Two separate "mute" ideas:
 * - muted: the player's choice (mute button). Saved between sessions.
 * - suspended: temporary, e.g. while an ad plays. Never overwrites the player's choice.
 * Sound is audible only when both are off.
 */
export function createAudio(save) {
  let muted = Boolean(save.get('muted', false));
  let suspendCount = 0;
  const listeners = [];

  const notify = () => { for (const fn of listeners) fn(muted); };

  return {
    /** Play a named sound effect. Stub: does nothing yet. */
    play(name) {
      if (muted || suspendCount > 0) return;
      void name; // Phase 2+: look up a decoded AudioBuffer and play it via Web Audio.
    },
    isMuted() { return muted; },
    isAudible() { return !muted && suspendCount === 0; },
    setMuted(value) {
      muted = Boolean(value);
      save.set('muted', muted);
      notify();
    },
    toggleMute() {
      this.setMuted(!muted);
      return muted;
    },
    /** Temporarily silence everything (ads). Calls can nest; each needs a resume(). */
    suspend() { suspendCount++; },
    resume() { suspendCount = Math.max(0, suspendCount - 1); },
    /** fn(muted) on mute changes, e.g. to update the button icon. */
    onChange(fn) { listeners.push(fn); },
  };
}
