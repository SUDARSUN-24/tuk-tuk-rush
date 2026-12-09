import { random } from '../core/rng.js';
import { CONFIG } from './config.js';

const PA = CONFIG.passengers;
const H = CONFIG.haggle;

const between = ([a, b]) => a + random() * (b - a);

/**
 * Passenger types, haggling and ride rules.
 *
 * Flow: boarding -> haggle (slow motion, sweeping price needle, tap to lock) -> ride
 * (the type's rule runs) -> payout at the drop-off. The game feeds it events (brake,
 * horn, swerve) and reads back small result events to show and sound.
 */
export class Passengers {
  constructor() {
    this.events = [];
    this.reset();
  }

  reset() {
    this.haggle = null;
    this.ride = null;
    this.events.length = 0;
  }

  pickType() {
    let r = random() * PA.types.reduce((a, t) => a + t.weight, 0);
    for (const t of PA.types) {
      r -= t.weight;
      if (r <= 0) return t;
    }
    return PA.types[0];
  }

  /** A passenger got in: start haggling. */
  board(type = this.pickType()) {
    this.haggle = { type, t: 0, limit: between(type.limit), needle: 0, locked: null };
    this.ride = null;
    return type;
  }

  /** Needle position 0..1, sweeping back and forth (real seconds). */
  needleAt(t) {
    const phase = (t / H.sweepSeconds) % 2;
    return phase < 1 ? phase : 2 - phase;
  }

  /** Fare multiplier and baht for a needle position. */
  price(n) {
    return { mul: H.min + (H.max - H.min) * n, baht: Math.round((H.baht[0] + (H.baht[1] - H.baht[0]) * n) / 5) * 5 };
  }

  /** Real-time haggle step. Returns 'accepted' | 'refused' | null. */
  updateHaggle(realDt) {
    const h = this.haggle;
    if (!h) return null;
    h.t += realDt;
    h.needle = this.needleAt(h.t);
    if (h.t >= H.seconds) return this.lock(true);
    return null;
  }

  /** Tap: lock the needle where it is. timeout = no tap, take the meter price. */
  lock(timeout = false) {
    const h = this.haggle;
    if (!h) return null;
    const meter = (1 - H.min) / (H.max - H.min); // the needle spot worth exactly x1.0
    const n = timeout ? meter : h.needle;
    this.haggle = null;
    if (!timeout && n > h.limit) {
      this.events.push({ type: 'refused', passenger: h.type, baht: this.price(n).baht });
      return 'refused';
    }
    const { mul, baht } = this.price(Math.min(1, n));
    this.startRide(h.type, mul);
    this.events.push({ type: 'accepted', passenger: h.type, mul, baht, timeout });
    return 'accepted';
  }

  startRide(type, fareMul) {
    this.ride = {
      type, fareMul, photos: 0, merit: true, scolds: 0,
      photoWindow: 0, photoPlace: '', nextPhoto: type.rule === 'photo' ? between(PA.photo.firstAfter) : Infinity,
      lastSwerve: -99,
    };
  }

  get wobble() { return this.ride && this.ride.type.rule === 'wobble' ? 1 : 0; }

  /** Game time step during a ride. */
  update(dt) {
    const r = this.ride;
    if (!r) return;
    if (r.photoWindow > 0) {
      r.photoWindow -= dt;
      if (r.photoWindow <= 0) this.events.push({ type: 'photoMissed', place: r.photoPlace });
    }
    r.nextPhoto -= dt;
    if (r.nextPhoto <= 0) {
      r.nextPhoto = between(PA.photo.every);
      r.photoWindow = PA.photo.window;
      r.photoPlace = PA.landmarks[Math.floor(random() * PA.landmarks.length)];
      this.events.push({ type: 'photoStop', place: r.photoPlace });
    }
  }

  onBrake() {
    const r = this.ride;
    if (!r || r.photoWindow <= 0) return;
    r.photoWindow = 0;
    r.photos++;
    this.events.push({ type: 'photoTaken', place: r.photoPlace });
  }

  onHorn() {
    const r = this.ride;
    if (r && r.type.rule === 'noHorn' && r.merit) {
      r.merit = false;
      this.events.push({ type: 'meritLost' });
    }
  }

  onSwerve(time) {
    const r = this.ride;
    if (!r || r.type.rule !== 'gentle') return;
    if (time - r.lastSwerve < PA.gentle.window) {
      r.scolds++;
      this.events.push({ type: 'scold', scolds: r.scolds });
    }
    r.lastSwerve = time;
  }

  /** Delivered: coins for the base fare, plus notes for the popup. */
  payout(baseCoins, secondsLeft, orderTime) {
    const r = this.ride;
    if (!r) return { coins: baseCoins, notes: [], time: 0 };
    let mul = r.fareMul;
    const notes = [];
    let time = 0;
    let extra = 0;
    const t = r.type;
    if (t.rule === 'photo') {
      if (r.photos > 0) { mul *= t.pay; notes.push(`${r.photos} photo${r.photos > 1 ? 's' : ''} x${t.pay}`); }
      else notes.push('no photos');
    } else if (t.rule === 'fast') {
      if (secondsLeft / orderTime >= PA.fastShare) { mul *= t.pay; notes.push(`on time x${t.pay}`); }
      else notes.push('too slow');
    } else if (t.rule === 'gentle') {
      mul *= t.pay * Math.max(0.25, 1 - PA.gentle.penalty * r.scolds);
      notes.push(r.scolds ? `Yai scolded ${r.scolds}x` : 'smooth ride');
    } else if (t.rule === 'noHorn') {
      if (r.merit) { extra += PA.merit.coins; time += PA.merit.time; notes.push('merit made'); }
    } else {
      mul *= t.pay;
    }
    this.ride = null;
    return { coins: Math.max(1, Math.round(baseCoins * mul)) + extra, notes, time };
  }

  /** This frame's events. Two arrays take turns, so no new array is made per frame. */
  take() {
    const out = this.events;
    this.events = this.spare || [];
    this.events.length = 0;
    this.spare = out;
    return out;
  }
}
