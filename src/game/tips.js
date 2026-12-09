import { CONFIG } from './config.js';

/**
 * Coach tips: the tutorial. Each tip shows once, the first time its moment comes up
 * in play, with a short slow-down so it can be read. Seen tips are saved ('tipsSeen');
 * Settings > "Show tips again" clears them.
 *
 * Moments are checked every frame by small "when" functions that read the game state,
 * so the tips need no hooks inside the other systems.
 */
const T = CONFIG.tips;

export const TIPS = [
  { id: 'lanes', text: 'Swipe ← → (or arrow keys) to change lanes. Dodge the traffic!', when: (g) => g.elapsed > 0.6 },
  { id: 'pickup', text: 'Drive through the green beam to pick up a passenger.', when: (g) => g.delivery.state === 'pickup' && g.delivery.pickup.z > -60 },
  { id: 'dropoff', text: 'Now reach the orange beam before the order timer runs out.', when: (g) => g.delivery.dropoff.active && g.delivery.dropoff.z > -60 },
  { id: 'horn', text: 'Car ahead? Hold HONK (H): it pulls over if it can.', when: (g) => { const c = g.traffic.nearestAhead(g.player.lane, 45); return c && c.kind !== 'police' && c.z < -20 && g.elapsed > 6; } },
  { id: 'closecall', text: 'Swerve away just before a car hits you: Close call! Chain them for a combo.', when: (g) => g.elapsed > 14 && g.nearMissCount === 0 },
  { id: 'power', text: 'Power-up ahead! Krating Daeng = nitro, amulet = one free crash, magnet, x2 coins.', when: (g) => g.pickups.powerItem && g.pickups.powerItem.z > -45 },
  { id: 'police', text: 'Police car! Honk at it and it chases you. Keep changing lanes to escape.', when: (g) => g.traffic.cars.some((c) => c.kind === 'police' && c.z > -45 && c.z < -10) },
  { id: 'ramp', text: 'Ramp truck! Drive straight up the ramp to jump. Swipe ↑ (W) in the air to spin.', when: (g) => g.traffic.cars.some((c) => c.kind === 'ramp' && c.z > -45 && c.z < -12) },
  { id: 'zone', text: 'Carts, roadworks and elephants end your run. Puddles and dogs just cost time.', when: (g) => g.obstacles.items.some((o) => o.hard && o.z > -60 && o.z < -15) },
  { id: 'dog', text: 'A dog is asleep on the road! Hold HONK to wake it.', when: (g) => g.obstacles.items.some((o) => o.kind === 'dog' && !o.fleeing && o.z > -55 && o.z < -15) },
  { id: 'twowheel', text: 'Trick: swerve twice quickly to ride on two wheels. Swerve back to land!', when: (g) => g.elapsed > 40 && g.twoWheels === 0 },
  { id: 'brake', text: 'Swipe ↓ (or S) to brake for a moment.', when: (g) => g.elapsed > 55 },
];

export class Tips {
  constructor(save, hud) {
    this.save = save;
    this.hud = hud;
    const seen = save.get('tipsSeen', []);
    this.seen = new Set(Array.isArray(seen) ? seen : []);
    this.showing = null;
    this.timer = 0;
    this.cooldown = 0;
  }

  get enabled() { return this.seen.size < TIPS.length; }

  /** Settings: show every tip again. */
  resetAll() {
    this.seen.clear();
    this.save.set('tipsSeen', []);
  }

  startRun() {
    this.showing = null;
    this.timer = 0;
    this.cooldown = 0.5;
    this.hud.setTip(null);
  }

  /**
   * Call every frame during play. Returns true while a NEW tip is in its slow-down
   * moment (the game slows time then).
   */
  update(realDt, game) {
    if (this.showing) {
      this.timer -= realDt;
      if (this.timer <= 0) {
        this.showing = null;
        this.cooldown = T.gap;
        this.hud.setTip(null);
      }
      return this.timer > T.seconds - T.slowSeconds;
    }
    if (!this.enabled) return false;
    this.cooldown -= realDt;
    if (this.cooldown > 0 || game.passengers.haggle) return false;
    for (const tip of TIPS) {
      if (this.seen.has(tip.id)) continue;
      let due = false;
      try { due = Boolean(tip.when(game)); } catch { due = false; }
      if (!due) continue;
      this.seen.add(tip.id);
      this.save.set('tipsSeen', [...this.seen]);
      this.showing = tip;
      this.timer = T.seconds;
      this.hud.setTip(tip.text);
      return true;
    }
    return false;
  }

  stop() {
    this.showing = null;
    this.hud.setTip(null);
  }
}
