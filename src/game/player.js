import * as THREE from 'three';
import { CONFIG, laneX } from './config.js';
import { box, wheel, blobShadow, merge, sharedMaterial } from './geometry.js';
import { createSwappable } from '../core/models.js';

const P = CONFIG.player;

/** Gray-box tuk-tuk facing -z, ~1.3 m wide, 2.4 m long. One merged mesh = 1 draw call. */
function buildTukTuk() {
  const body = '#1f6fd1';
  const trim = '#ffcf2e';
  const parts = [
    blobShadow(1.7, 2.9),
    box(1.3, 0.45, 1.7, 0, 0.5, 0.25, body), // passenger tub
    box(0.85, 0.55, 0.8, 0, 0.6, -0.85, body), // driver nose
    box(0.7, 0.35, 0.05, 0, 1.05, -1.2, '#bfe3f5'), // windscreen
    box(1.42, 0.12, 2.35, 0, 1.72, -0.05, trim), // roof
    box(1.2, 0.55, 0.15, 0, 0.98, 1.0, '#e8e2d0'), // rear seat back
    box(0.5, 0.12, 0.12, 0, 0.62, -1.27, trim), // bumper
  ];
  for (const [x, z] of [[-0.62, -1.1], [0.62, -1.1], [-0.62, 1.05], [0.62, 1.05]]) {
    parts.push(box(0.07, 1.0, 0.07, x, 1.2, z, '#d0d0d0')); // roof pillars
  }
  parts.push(wheel(0.28, 0.2, 0, 0.28, -1.0)); // single front wheel
  parts.push(wheel(0.3, 0.22, -0.62, 0.3, 0.75));
  parts.push(wheel(0.3, 0.22, 0.62, 0.3, 0.75));
  return new THREE.Mesh(merge(parts), sharedMaterial);
}

/**
 * Lane movement uses a critically damped spring instead of a straight lerp.
 * The spring starts slow, speeds up and settles with no overshoot, so the
 * sideways speed curve is smooth. We read that speed to drive the body roll
 * and yaw, and the tilt then follows the motion naturally.
 */
export class Player {
  constructor(scene) {
    this.object = createSwappable(buildTukTuk, CONFIG.models.tuktuk);
    scene.add(this.object);
    this.width = P.width;
    this.length = P.length;
    this.reset();
  }

  reset() {
    this.lane = 1;
    this.x = laneX(1);
    this.vx = 0;
    this.roll = 0;
    this.yaw = 0;
    this.object.position.set(this.x, 0, 0);
    this.object.rotation.set(0, 0, 0);
    this.object.visible = true;
  }

  /** dir = -1 left, +1 right. Returns the lane we left, or -1 if blocked by the road edge. */
  steer(dir) {
    const next = Math.min(CONFIG.lanes.count - 1, Math.max(0, this.lane + dir));
    if (next === this.lane) return -1;
    const from = this.lane;
    this.lane = next;
    return from;
  }

  /** Crash jolt: knock the yaw/roll; the smoothing below settles it back. */
  kick(amount) {
    const side = Math.random() < 0.5 ? -1 : 1;
    this.yaw += amount * side;
    this.roll -= amount * 0.6 * side;
  }

  update(dt, time, speedFactor) {
    // Two sub-steps keep the stiff spring stable even on a 50 ms frame.
    const target = laneX(this.lane);
    const w = P.laneSpring;
    const h = dt / 2;
    for (let i = 0; i < 2; i++) {
      const acc = w * w * (target - this.x) - 2 * w * this.vx;
      this.vx += acc * h;
      this.x += this.vx * h;
    }

    const clamp = (v, m) => Math.max(-m, Math.min(m, v));
    // Moving right: nose turns right (negative yaw) and the body rolls outward.
    const rollTarget = clamp(this.vx * P.rollPerSpeed, P.maxRoll);
    const yawTarget = clamp(-this.vx * P.yawPerSpeed, P.maxYaw);
    const k = 1 - Math.exp(-18 * dt);
    this.roll += (rollTarget - this.roll) * k;
    this.yaw += (yawTarget - this.yaw) * k;

    const o = this.object;
    o.position.x = this.x;
    o.position.y = Math.abs(Math.sin(time * 22)) * 0.025 * (0.4 + speedFactor); // engine judder
    o.rotation.z = this.roll;
    o.rotation.y = this.yaw;
  }
}
