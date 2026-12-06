import * as THREE from 'three';
import { CONFIG, laneX } from './config.js';
import { ball, box, cylinder, wheel, blobShadow, merge, sharedMaterial, tiltedBox } from './geometry.js';
import { createSwappable } from '../core/models.js';

const P = CONFIG.player;

/**
 * Low-poly Bangkok tuk-tuk facing -z, ~1.3 m wide, 2.4 m long. We mostly see it from
 * behind, so the back carries the detail: red bench, striped canopy valance, tail
 * lights, number plate and a little glowing roof sign. One merged mesh = 1 draw call.
 */
function buildTukTuk() {
  const body = '#1f6fd1';
  const trim = '#ffcf2e';
  const chrome = '#d9dde2';
  const seat = '#9b1d32';
  const parts = [
    blobShadow(1.75, 3.0),
    box(1.3, 0.14, 2.3, 0, 0.32, 0.1, '#2a2d33'), // floor
    // Passenger tub with a chrome strip
    box(1.34, 0.5, 1.3, 0, 0.6, 0.55, body),
    box(1.37, 0.06, 1.32, 0, 0.84, 0.55, chrome),
    box(1.36, 0.58, 0.08, 0, 0.62, 1.22, body), // rear panel
    box(0.22, 0.15, 0.04, -0.5, 0.74, 1.27, '#ff2d2d', 1.1), // tail lights
    box(0.22, 0.15, 0.04, 0.5, 0.74, 1.27, '#ff2d2d', 1.1),
    box(0.42, 0.2, 0.03, 0, 0.55, 1.27, '#f4f1e8'), // number plate
    box(0.3, 0.05, 0.035, 0, 0.58, 1.29, '#3a3a3a'),
    box(0.09, 0.09, 0.4, 0.46, 0.3, 1.25, '#7d7d7d'), // exhaust pipe
    // Red bench seat
    box(1.12, 0.18, 0.6, 0, 0.95, 0.72, seat),
    box(1.16, 0.62, 0.16, 0, 1.25, 1.08, seat),
    // Driver's nose, fairing and headlight
    box(0.78, 0.55, 0.8, 0, 0.6, -0.85, body),
    tiltedBox(0.72, 0.55, 0.1, 0, 0.98, -1.18, -0.35, 0, 0, body),
    box(0.26, 0.2, 0.08, 0, 0.82, -1.27, '#fff6d0', 1.4),
    box(0.55, 0.12, 0.12, 0, 0.42, -1.3, trim), // bumper
    // Windscreen and handlebar
    box(0.95, 0.5, 0.04, 0, 1.45, -1.08, '#bfe3f5'),
    box(0.75, 0.05, 0.05, 0, 1.22, -0.78, '#333'),
    // Driver seen from behind: white shirt, dark hair, arms on the bars
    box(0.5, 0.15, 0.5, 0, 0.95, -0.35, '#222'),
    box(0.44, 0.55, 0.3, 0, 1.33, -0.38, '#f5f5f0'),
    ball(0.15, 0, 1.78, -0.42, '#d9a77a'),
    ball(0.155, 0, 1.82, -0.38, '#2b1d14'),
    tiltedBox(0.1, 0.1, 0.45, -0.25, 1.32, -0.6, 0.35, 0, 0, '#f5f5f0'),
    tiltedBox(0.1, 0.1, 0.45, 0.25, 1.32, -0.6, 0.35, 0, 0, '#f5f5f0'),
    // Canopy: two stacked layers and a striped valance all round
    box(1.48, 0.1, 2.55, 0, 1.96, -0.02, body),
    box(1.3, 0.12, 2.25, 0, 2.07, -0.02, '#185cb0'),
    box(0.8, 0.22, 0.05, 0, 2.2, 1.12, '#ff3d7f', 1.0), // roof sign, lit at night
    box(0.5, 0.08, 0.06, 0, 2.2, 1.14, '#fffaf0', 1.2),
    box(0.04, 0.18, 2.55, -0.74, 1.84, -0.02, trim),
    box(0.04, 0.18, 2.55, 0.74, 1.84, -0.02, trim),
  ];
  for (let k = 0; k < 7; k++) {
    parts.push(box(1.48 / 7, 0.2, 0.05, -0.74 + (k + 0.5) * (1.48 / 7), 1.84, 1.26, k % 2 ? '#2bb673' : trim));
  }
  for (const [x, z] of [[-0.64, -1.1], [0.64, -1.1], [-0.64, 1.18], [0.64, 1.18]]) {
    parts.push(cylinder(0.035, 0.035, 1.05, x, 1.38, z, chrome, 5)); // roof pillars
  }
  parts.push(wheel(0.28, 0.2, 0, 0.28, -1.0)); // single front wheel
  parts.push(box(0.06, 0.5, 0.06, 0, 0.55, -1.0, chrome)); // fork
  parts.push(wheel(0.3, 0.22, -0.62, 0.3, 0.8));
  parts.push(wheel(0.3, 0.22, 0.62, 0.3, 0.8));
  return new THREE.Mesh(merge(parts), sharedMaterial);
}

/** A passenger on the bench, shown while an order is being carried. */
function buildPassenger() {
  return new THREE.Mesh(
    merge([
      box(0.4, 0.5, 0.3, 0.27, 1.3, 0.78, '#ff8a3d'),
      ball(0.15, 0.27, 1.72, 0.78, '#e0b08a'),
      ball(0.16, 0.27, 1.77, 0.82, '#1e1610'),
      box(0.3, 0.38, 0.18, 0.27, 1.3, 1.0, '#2a9d8f'), // backpack
      tiltedBox(0.1, 0.1, 0.4, 0.08, 1.25, 0.65, 0.4, 0, 0, '#ff8a3d'),
    ]),
    sharedMaterial,
  );
}

/** Additive light pool on the road ahead (toward -z); its opacity follows the night. */
function buildHeadlightBeam() {
  // A strip of quads, bright near the tuk-tuk and black (= adds nothing) far away and at
  // the edges, so under additive blending the pool fades out softly instead of a hard slab.
  const rows = [0, 3, 7, 12, 17];
  const cols = [-1, -0.45, 0.45, 1];
  const pos = [];
  const col = [];
  const near = new THREE.Color('#ffe9b0');
  for (const d of rows) {
    const half = 0.5 + d * 0.13;
    const fade = Math.pow(1 - d / 17, 1.6);
    for (const c of cols) {
      pos.push(c * half, 0, -d);
      const edge = Math.abs(c) === 1 ? 0 : 1;
      col.push(near.r * fade * edge, near.g * fade * edge, near.b * fade * edge);
    }
  }
  const index = [];
  for (let r = 0; r < rows.length - 1; r++) {
    for (let c = 0; c < cols.length - 1; c++) {
      const a = r * cols.length + c;
      const b = a + cols.length;
      index.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(index);
  const mat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(0, 0.04, -1.3);
  mesh.renderOrder = 2;
  return mesh;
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
    this.passenger = buildPassenger();
    this.beam = buildHeadlightBeam();
    this.object.add(this.passenger, this.beam);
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
    this.passenger.visible = false;
  }

  setPassenger(on) { this.passenger.visible = on; }

  /** 0 = day, 1 = night: how strongly the headlight lights the road. */
  setNight(night) {
    this.beam.material.opacity = night * 0.55;
    this.beam.visible = night > 0.02;
  }

  /** World position of the exhaust pipe, for smoke puffs. */
  exhaustPosition(target) {
    return target.set(0.46, 0.32, 1.45).applyMatrix4(this.object.matrixWorld);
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
