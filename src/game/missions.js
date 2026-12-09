import { CONFIG } from './config.js';

const M = CONFIG.missions;
// Stats that can add up over runs (missions with run: false).
const TOTAL_STATS = ['deliveries', 'honks', 'dogs', 'twoWheels', 'jumps', 'spins', 'smashes', 'escapes', 'photos', 'merits', 'arches', 'lanterns'];

/**
 * Three active missions. Each slot remembers which list entry it is, which "cycle" of the
 * list (targets grow every time the list repeats) and, for add-up missions, the lifetime
 * total when it became active, so progress starts from zero.
 *
 * A finished mission pays its coins straight into the saved balance and is marked done
 * in the save at once, so a crash or reload can't pay it twice. Done slots are refilled
 * when the run ends (or on the next load).
 *
 * Save key 'missions': { next, cycle, slots: [{ i, cycle, base, done }], totals: {...} }
 */
export class Missions {
  constructor(save) {
    this.save = save;
    const raw = save.get('missions', null);
    const ok = raw && typeof raw === 'object' && Array.isArray(raw.slots);
    this.state = ok ? raw : { next: 0, cycle: 0, slots: [], totals: {} };
    this.state.totals = { ...Object.fromEntries(TOTAL_STATS.map((k) => [k, 0])), ...(this.state.totals || {}) };
    this.state.slots = this.state.slots.filter((s) => s && M.list[s.i]);
    this.refill();
    this.completedThisRun = [];
  }

  /** The mission a slot holds, with its target, reward and text worked out. */
  describe(slot) {
    const def = M.list[slot.i];
    const scale = 1 + slot.cycle * 0.5;
    const target = def.stat === 'district' ? def.target : Math.round(def.target * scale);
    return {
      ...def,
      target,
      reward: Math.round(def.reward * scale),
      text: def.text.replace('{n}', String(target)),
    };
  }

  get active() {
    return this.state.slots.map((slot) => ({ slot, ...this.describe(slot) }));
  }

  /** Fill empty slots (and replace done ones) from the list. */
  refill() {
    const st = this.state;
    st.slots = st.slots.filter((s) => !s.done);
    while (st.slots.length < 3) {
      const i = this.nextIndex();
      if (i === null) break;
      const def = M.list[i];
      st.slots.push({ i, cycle: st.cycle, base: def.run ? 0 : st.totals[def.stat] || 0, done: false });
    }
    this.save.set('missions', st);
  }

  /**
   * Next list entry that doesn't clash with an active mission (never two about the same
   * stat). A clashing entry is not lost: the pointer stays on it and we take a later one
   * out of order, remembered in `taken` so it isn't given twice.
   */
  nextIndex() {
    const st = this.state;
    st.taken = st.taken || [];
    const take = (j) => {
      if (j === st.next) st.next++;
      else st.taken.push(j);
      while (st.taken.includes(st.next)) {
        st.taken = st.taken.filter((t) => t !== st.next);
        st.next++;
      }
    };
    for (let guard = 0; guard < 4; guard++) {
      if (st.next >= M.list.length) {
        st.next = M.repeatFrom;
        st.cycle++;
        st.taken = [];
      }
      for (let j = st.next; j < M.list.length; j++) {
        if (st.taken.includes(j)) continue;
        const def = M.list[j];
        if (st.cycle > 0 && def.stat === 'district') { take(j); continue; } // districts only once
        if (st.slots.some((s) => M.list[s.i].stat === def.stat)) continue;
        take(j);
        return j;
      }
      st.next = M.list.length; // nothing fits before the end: next cycle
    }
    return null;
  }

  progress(slot, run) {
    const def = M.list[slot.i];
    if (def.run) return run[def.stat] || 0;
    return (this.state.totals[def.stat] || 0) + (run[def.stat] || 0) - slot.base;
  }

  startRun() {
    this.completedThisRun = [];
  }

  /** Call during play with the run's stats. Returns missions finished just now (pays them). */
  check(run) {
    const done = [];
    for (const slot of this.state.slots) {
      if (slot.done) continue;
      const m = this.describe(slot);
      if (this.progress(slot, run) >= m.target) {
        slot.done = true;
        done.push(m);
        this.completedThisRun.push(m);
        this.save.set('totalCoins', (Number(this.save.get('totalCoins', 0)) || 0) + m.reward);
      }
    }
    if (done.length) this.save.set('missions', this.state);
    return done;
  }

  /** End of run: add up lifetime totals, then refill the finished slots. */
  endRun(run) {
    for (const k of TOTAL_STATS) this.state.totals[k] = (this.state.totals[k] || 0) + (run[k] || 0);
    this.refill();
    return this.completedThisRun;
  }

  /** For the start screen: text, progress (between runs) and reward of each active mission. */
  summary() {
    return this.active.map((m) => ({
      text: m.text,
      reward: m.reward,
      progress: Math.min(m.target, m.run ? 0 : this.progress(m.slot, {})),
      target: m.target,
      run: m.run,
    }));
  }
}
