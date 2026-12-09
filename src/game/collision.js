import { CONFIG } from './config.js';

/**
 * Collision is plain axis-aligned boxes on the ground plane (x/z). Every vehicle
 * is box-shaped and lanes are straight, so this is exact enough and costs almost nothing.
 * Hitboxes shrink by CONFIG.hitboxScale so near-touches feel fair.
 *
 * NEAR-MISS RULE (adjacent lane, once per car):
 * 1. When the player swerves out of a lane, any car in THAT lane that would have hit
 *    them within CONFIG.nearMiss.window seconds gets "armed".
 * 2. When an armed car passes the player, it scores only if it is now in a lane
 *    directly next to the player's lane. Each car scores at most once.
 * Cruising past cars you were never going to hit gives nothing, so there's no coin spam.
 */
const S = CONFIG.hitboxScale;

export function overlaps(ax, az, aw, al, bx, bz, bw, bl) {
  return Math.abs(ax - bx) < ((aw + bw) / 2) * S && Math.abs(az - bz) < ((al + bl) / 2) * S;
}

/** Call right after the player leaves `fromLane`. */
export function armNearMisses(fromLane, player, cars, relSpeed) {
  if (player.air > 0) return;
  const playerFront = -player.length / 2;
  for (const car of cars) {
    if (car.lane !== fromLane || car.passed || car.armed) continue;
    const gap = playerFront - (car.z + car.length / 2); // metres between our nose and its tail
    if (gap > -1 && gap / Math.max(relSpeed, 0.1) < CONFIG.nearMiss.window) car.armed = true;
  }
}

/**
 * Returns the car we hit (or null) and fills `nearMisses` (reused array) with
 * cars that scored a near-miss this frame.
 */
export function checkTraffic(player, cars, nearMisses) {
  nearMisses.length = 0;
  for (const car of cars) {
    if (car.passed || car.flying) continue;
    if (player.air > car.height - 0.25) continue; // flying over it
    if (overlaps(player.x, 0, player.width, player.length, car.mesh.position.x, car.z, car.width, car.length)) {
      return car;
    }
    if (car.z - car.length / 2 > player.length / 2) {
      car.passed = true;
      if (car.armed && !car.scored && Math.abs(car.lane - player.lane) === 1) {
        car.scored = true;
        nearMisses.push(car);
      }
    }
  }
  return null;
}
