import { CONFIG } from './config.js';

const TW = CONFIG.stunts.twoWheel;
const J = CONFIG.stunts.jump;

/**
 * Stunt state machine for the tuk-tuk: two-wheel tricks and jumps (with air spins).
 *
 * Two wheels: two swerves within TW.window seconds tip the tuk-tuk outward onto two
 * wheels (a right swerve throws it to the LEFT, like a real one). Steering the same way
 * again tips it over; steering back the other way lands it.
 *
 * The game calls onSwerve() after each successful lane change, jump() at a ramp,
 * spin() on swipe up, and update() every frame. Results come back as small event
 * objects the game turns into coins, popups and sounds.
 */
export class Stunts {
  constructor(player) {
    this.player = player;
    this.events = [];
    this.reset();
  }

  reset() {
    this.events.length = 0; // never carry a leftover event into a new run
    this.lastSwerveAt = -99;
    this.lastSwerveDir = 0;
    this.twoWheel = false;
    this.side = 0; // the direction of the swerve that popped it up
    this.twTime = 0;
    this.coinTimer = 0;
    this.airborne = false;
    this.spinTime = 0; // > 0 while a spin is in progress
    this.player.leanTarget = 0;
    this.player.width = CONFIG.player.width;
  }

  /** The side the tuk-tuk leans to (it leans away from the swerve). */
  get leanSide() { return -this.side; }

  onSwerve(dir, time) {
    const ev = this.events;
    if (this.airborne) return;
    if (this.twoWheel) {
      if (dir === this.side && this.twTime > 0.08) {
        ev.push({ type: 'tipover' });
        this.land(false);
      } else if (dir !== this.side && this.twTime >= TW.minBeforeLand) {
        ev.push({ type: 'twoWheelLand', clean: true, seconds: this.twTime });
        this.land(false);
      }
      return;
    }
    if (time - this.lastSwerveAt < TW.window) {
      this.twoWheel = true;
      this.side = dir;
      this.twTime = 0;
      this.coinTimer = TW.coinEvery;
      this.player.leanSide = this.leanSide;
      ev.push({ type: 'twoWheelUp', side: this.leanSide });
      this.lastSwerveAt = -99;
      return;
    }
    this.lastSwerveAt = time;
    this.lastSwerveDir = dir;
  }

  land() {
    this.twoWheel = false;
    this.twTime = 0;
  }

  jump() {
    if (this.airborne) return false;
    if (this.twoWheel) this.land();
    this.airborne = true;
    this.player.vy = J.speed;
    this.player.air = 0.01;
    this.spinTime = 0;
    this.events.push({ type: 'jump' });
    return true;
  }

  spin() {
    if (!this.airborne || this.spinTime > 0) return false;
    this.spinTime = 1e-4;
    this.events.push({ type: 'spinStart' });
    return true;
  }

  update(dt) {
    const ev = this.events;
    const p = this.player;
    if (this.twoWheel) {
      this.twTime += dt;
      this.coinTimer -= dt;
      if (this.coinTimer <= 0) {
        this.coinTimer += TW.coinEvery;
        ev.push({ type: 'twoWheelCoin' });
      }
      if (this.twTime >= TW.maxSeconds) {
        ev.push({ type: 'twoWheelLand', clean: false, seconds: this.twTime });
        this.land();
      }
    }
    p.leanTarget = this.twoWheel ? 1 : 0;
    p.width = this.twoWheel ? TW.width : CONFIG.player.width;

    if (this.airborne) {
      p.vy -= J.gravity * dt;
      p.air += p.vy * dt;
      if (this.spinTime > 0) {
        this.spinTime += dt;
        const t = Math.min(1, this.spinTime / J.spinSeconds);
        p.spin = Math.PI * 2 * t * t * (3 - 2 * t);
        if (t >= 1) {
          this.spinTime = 0;
          p.spin = 0;
          ev.push({ type: 'spinDone' });
        }
      }
      if (p.air <= 0) {
        p.air = 0;
        p.vy = 0;
        this.airborne = false;
        const sloppy = this.spinTime > 0;
        this.spinTime = 0;
        p.spin = 0;
        ev.push({ type: 'landed', sloppy });
      }
    }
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
