import * as THREE from 'three';
import { CONFIG, laneX, tuktukById } from './config.js';
import { ball, box, cylinder, wheel, blobShadow, merge, sharedMaterial, tiltedBox } from './geometry.js';
import { createSwappable } from '../core/models.js';

const P = CONFIG.player;

/**
 * Low-poly Bangkok tuk-tuk facing -z, ~1.3 m wide, 2.4 m long. We mostly see it from
 * behind, so the back carries the detail: bench, striped canopy valance, tail lights,
 * number plate and a little glowing roof sign. The garage shows it from all sides.
 * `paint` comes from CONFIG.tuktuks. Returns ONE merged geometry = 1 draw call.
 */
/** Roof sticker, flat on the canopy top. "Up" for the picture is -z (away from the camera). */
function addSticker(parts, id) {
  const y = 2.145;
  const flat = (w, d, x, z, color, glow = 0) => parts.push(box(w, 0.012, d, x, y, z, color, glow));
  if (id === 'sticker-lucky9') {
    // Seven-segment "9" in gold: top, upper sides, middle, right side, bottom.
    const c = '#ffd23f';
    flat(0.62, 0.12, 0, -0.6, c, 0.4);
    flat(0.12, 0.6, -0.3, -0.3, c, 0.4);
    flat(0.12, 0.6, 0.3, -0.3, c, 0.4);
    flat(0.62, 0.12, 0, 0, c, 0.4);
    flat(0.12, 0.6, 0.3, 0.3, c, 0.4);
    flat(0.62, 0.12, 0, 0.6, c, 0.4);
  } else if (id === 'sticker-elephant') {
    const c = '#e9ecf1';
    flat(0.7, 0.5, -0.05, 0, c); // body
    flat(0.34, 0.36, 0.42, -0.12, c); // head
    flat(0.1, 0.42, 0.6, 0.12, c); // trunk
    for (const x of [-0.3, -0.12, 0.1, 0.24]) flat(0.12, 0.26, x, 0.36, c); // legs
    flat(0.14, 0.24, 0.36, -0.18, '#c9ced6'); // ear
  } else if (id === 'sticker-flowers') {
    const petals = ['#ff8fb8', '#ffffff', '#c084fc', '#ffffff', '#ff8fb8'];
    [[-0.35, -0.7], [0.3, -0.35], [-0.25, 0.05], [0.35, 0.45], [-0.3, 0.75]].forEach(([x, z], i) => {
      for (const [dx, dz] of [[0.13, 0], [-0.13, 0], [0, 0.13], [0, -0.13]]) flat(0.15, 0.15, x + dx, z + dz, petals[i]);
      flat(0.1, 0.1, x, z, '#ffd23f', 0.3);
    });
  } else if (id === 'sticker-flag') {
    // Thai flag: red, white, blue (double width), white, red.
    const bands = [['#c8102e', 1], ['#f5f5f5', 1], ['#1b2a6b', 2], ['#f5f5f5', 1], ['#c8102e', 1]];
    let z = -1.08;
    for (const [color, n] of bands) {
      const d = (2.16 / 6) * n;
      flat(1.26, d, 0, z + d / 2, color);
      z += d;
    }
  }
}

function buildTukTukGeometry(paint, style = {}) {
  const body = paint.body;
  const trim = paint.trim;
  const trimGlow = paint.trimGlow || 0;
  const chrome = '#d9dde2';
  const seat = paint.seat;
  const [stripeA, stripeB] = paint.stripes;
  const extras = new Set(paint.extras || []);
  const glowStyle = CONFIG.styles.find((s) => s.id === style.glow && s.color);
  if (glowStyle) extras.delete('underglow'); // the chosen colour replaces built-in neon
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
    // Bench seat
    box(1.12, 0.18, 0.6, 0, 0.95, 0.72, seat),
    box(1.16, 0.62, 0.16, 0, 1.25, 1.08, seat),
    // Driver's nose, fairing and headlight
    box(0.78, 0.55, 0.8, 0, 0.6, -0.85, body),
    tiltedBox(0.72, 0.55, 0.1, 0, 0.98, -1.18, -0.35, 0, 0, body),
    box(0.26, 0.2, 0.08, 0, 0.82, -1.27, '#fff6d0', 1.4),
    box(0.55, 0.12, 0.12, 0, 0.42, -1.3, trim, trimGlow), // bumper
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
    box(1.3, 0.12, 2.25, 0, 2.07, -0.02, paint.canopy),
    box(0.8, 0.22, 0.05, 0, 2.2, 1.12, paint.sign, 1.0), // roof sign, lit at night
    box(0.5, 0.08, 0.06, 0, 2.2, 1.14, '#fffaf0', 1.2),
    box(0.04, 0.18, 2.55, -0.74, 1.84, -0.02, trim, trimGlow),
    box(0.04, 0.18, 2.55, 0.74, 1.84, -0.02, trim, trimGlow),
  ];
  for (let k = 0; k < 7; k++) {
    const x = -0.74 + (k + 0.5) * (1.48 / 7);
    const on = k % 2 === 0;
    parts.push(box(1.48 / 7, 0.2, 0.05, x, 1.84, 1.26, on ? stripeA : stripeB, trimGlow * (on ? 1 : 0.8)));
    parts.push(box(1.48 / 7, 0.2, 0.05, x, 1.84, -1.3, on ? stripeA : stripeB, trimGlow * (on ? 1 : 0.8))); // front valance
  }
  for (const [x, z] of [[-0.64, -1.1], [0.64, -1.1], [-0.64, 1.18], [0.64, 1.18]]) {
    parts.push(cylinder(0.035, 0.035, 1.05, x, 1.38, z, chrome, 5)); // roof pillars
  }
  parts.push(wheel(0.28, 0.2, 0, 0.28, -1.0)); // single front wheel
  parts.push(box(0.06, 0.5, 0.06, 0, 0.55, -1.0, chrome)); // fork
  parts.push(wheel(0.3, 0.22, -0.62, 0.3, 0.8));
  parts.push(wheel(0.3, 0.22, 0.62, 0.3, 0.8));

  if (extras.has('checker')) {
    // Taxi checker band along both sides of the tub.
    for (let k = 0; k < 8; k++) {
      const z = -0.05 + k * 0.165;
      for (const side of [-1, 1]) {
        parts.push(box(0.02, 0.08, 0.165, side * 0.68, 0.76, z, k % 2 ? '#1d1d22' : '#f5f5f0'));
      }
    }
  }
  if (extras.has('racing')) {
    // Twin white racing stripes over the roof and nose, a number roundel on the side.
    for (const x of [-0.12, 0.12]) {
      parts.push(box(0.12, 0.02, 2.26, x, 2.135, -0.02, '#f2f2f2'));
      parts.push(box(0.1, 0.02, 0.8, x, 0.88, -0.85, '#f2f2f2'));
    }
    for (const side of [-1, 1]) {
      parts.push(cylinder(0.17, 0.17, 0.02, 0, 0, 0, '#f2f2f2', 10).rotateZ(Math.PI / 2).translate(side * 0.68, 0.6, 0.55));
      parts.push(cylinder(0.11, 0.11, 0.02, 0, 0, 0, '#1d1d22', 10).rotateZ(Math.PI / 2).translate(side * 0.69, 0.6, 0.55));
    }
  }
  if (extras.has('garland')) {
    // Jasmine garland (phuang malai) hanging across the windscreen, with a red rose.
    for (let k = 0; k <= 10; k++) {
      const u = k / 10 * 2 - 1;
      const x = u * 0.44;
      const y = 1.72 - 0.16 * (1 - u * u);
      parts.push(ball(0.045, x, y, -1.13, k % 3 === 0 ? '#ffd84a' : '#fffdf5'));
    }
    parts.push(ball(0.07, 0, 1.5, -1.14, '#e0284f'));
    parts.push(box(0.02, 0.22, 0.02, 0, 1.4, -1.14, '#fffdf5'));
  }
  if (extras.has('underglow')) {
    // Neon strips under the floor: they light up at night like the shop signs.
    parts.push(box(0.05, 0.05, 2.1, -0.64, 0.22, 0.1, '#ff3df0', 1.8));
    parts.push(box(0.05, 0.05, 2.1, 0.64, 0.22, 0.1, '#ff3df0', 1.8));
    parts.push(box(1.2, 0.05, 0.05, 0, 0.22, 1.2, '#36f1ff', 1.8));
  }
  if (extras.has('garuda')) {
    // A gold temple spire on the roof, red pennants on the back pillars, gold emblem.
    parts.push(cylinder(0.11, 0.16, 0.08, 0, 2.17, -0.02, '#e3b23c', 8));
    parts.push(cylinder(0.0, 0.09, 0.42, 0, 2.42, -0.02, '#ffd75e', 8, 0.4));
    parts.push(ball(0.05, 0, 2.66, -0.02, '#ffd75e', 0.6));
    for (const side of [-1, 1]) {
      parts.push(cylinder(0.015, 0.015, 0.55, side * 0.64, 2.25, 1.18, '#ffd75e', 4));
      parts.push(box(0.02, 0.16, 0.3, side * 0.64, 2.43, 1.34, '#d42030'));
    }
    parts.push(tiltedBox(0.16, 0.16, 0.02, 0, 0.92, 1.27, 0, 0, Math.PI / 4, '#ffd75e', 0.5));
  }
  if (glowStyle) {
    parts.push(box(0.05, 0.05, 2.1, -0.64, 0.22, 0.1, glowStyle.color, 1.8));
    parts.push(box(0.05, 0.05, 2.1, 0.64, 0.22, 0.1, glowStyle.color, 1.8));
    parts.push(box(1.2, 0.05, 0.05, 0, 0.22, 1.2, glowStyle.color, 1.8));
    parts.push(box(0.6, 0.05, 0.05, 0, 0.22, -1.2, glowStyle.color, 1.8));
  }
  if (style.sticker) addSticker(parts, style.sticker);
  return merge(parts);
}

/** Passengers on the bench, one look per type (see CONFIG.passengers). */
function buildPassengerGeometry(type) {
  const x = 0.27;
  const skin = '#e0b08a';
  const parts = [];
  const torso = (color) => {
    parts.push(box(0.4, 0.5, 0.3, x, 1.3, 0.78, color));
    parts.push(tiltedBox(0.1, 0.1, 0.4, x - 0.19, 1.25, 0.65, 0.4, 0, 0, color));
  };
  const head = (hair) => {
    parts.push(ball(0.15, x, 1.72, 0.78, skin));
    if (hair) parts.push(ball(0.16, x, 1.77, 0.82, hair));
  };
  switch (type) {
    case 'tourist':
      torso('#2ec4b6');
      parts.push(box(0.12, 0.12, 0.02, x + 0.08, 1.38, 0.62, '#ffbf69')); // flower print
      head('#c9a27a');
      parts.push(cylinder(0.3, 0.3, 0.04, x, 1.88, 0.8, '#e9d8a6', 10)); // straw hat
      parts.push(cylinder(0.15, 0.17, 0.12, x, 1.95, 0.8, '#e9d8a6', 10));
      parts.push(box(0.16, 0.1, 0.1, x - 0.12, 1.2, 0.6, '#2a2d33')); // camera
      break;
    case 'monk':
      parts.push(box(0.42, 0.6, 0.32, x, 1.27, 0.78, '#f28c28')); // saffron robe
      parts.push(tiltedBox(0.44, 0.12, 0.34, x, 1.42, 0.78, 0, 0, 0.6, '#d9731a')); // shoulder sash
      head(null); // shaved head
      break;
    case 'grandma':
      torso('#8e6bbf');
      head('#e8e6e1');
      parts.push(ball(0.08, x, 1.86, 0.92, '#e8e6e1')); // bun
      break;
    case 'office':
      torso('#f2f2f2');
      parts.push(box(0.06, 0.32, 0.02, x, 1.34, 0.62, '#1b2a6b')); // tie
      head('#1e1610');
      break;
    case 'party':
      torso('#ff3df0');
      head('#f2d16b');
      parts.push(box(0.26, 0.06, 0.04, x, 1.74, 0.64, '#111111')); // sunglasses
      parts.push(box(0.3, 0.38, 0.18, x, 1.3, 1.0, '#36f1ff')); // backpack
      break;
    default: // local
      torso('#ff8a3d');
      head('#1e1610');
      parts.push(box(0.3, 0.38, 0.18, x, 1.3, 1.0, '#2a9d8f')); // backpack
  }
  return merge(parts);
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
    // One cached geometry per paint scheme: flicking through the garage never rebuilds.
    this.geometries = new Map();
    this.body = new THREE.Mesh(this.geometryFor(CONFIG.tuktuks[0]), sharedMaterial);
    this.object = createSwappable(() => this.body, CONFIG.models.tuktuk);
    this.passengerGeos = new Map();
    this.passenger = new THREE.Mesh(this.passengerGeometry('local'), sharedMaterial);
    this.beam = buildHeadlightBeam();
    this.object.add(this.passenger, this.beam);
    scene.add(this.object);
    this.laneSpring = P.laneSpring;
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
    this.air = 0; // height above the road (jumps)
    this.vy = 0;
    this.lean = 0; // 0 = four wheels, 1 = fully up on two wheels
    this.leanTarget = 0;
    this.leanSide = 1; // which side it leans toward (-1 left, +1 right)
    this.spin = 0; // extra yaw from an air spin
    this.width = P.width;
    this.object.position.set(this.x, 0, 0);
    this.object.rotation.set(0, 0, 0);
    this.object.visible = true;
    this.passenger.visible = false;
  }

  geometryFor(tuk, style = {}) {
    const key = `${tuk.id}|${style.glow || ''}|${style.sticker || ''}`;
    if (!this.geometries.has(key)) this.geometries.set(key, buildTukTukGeometry(tuk.paint, style));
    return this.geometries.get(key);
  }

  /** Repaint the tuk-tuk: a garage scheme (by id) plus style { glow, sticker }. */
  setSkin(id, style = {}) {
    this.body.geometry = this.geometryFor(tuktukById(id), style);
  }

  passengerGeometry(type) {
    if (!this.passengerGeos.has(type)) this.passengerGeos.set(type, buildPassengerGeometry(type));
    return this.passengerGeos.get(type);
  }

  setPassenger(on, type = 'local') {
    this.passenger.visible = on;
    if (on) this.passenger.geometry = this.passengerGeometry(type);
  }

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
    const w = this.laneSpring;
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

    this.lean += (this.leanTarget - this.lean) * (1 - Math.exp(-14 * dt));
    if (this.lean < 0.002) this.lean = 0;

    // Two wheels: rotate about the wheels still on the road (x = side * 0.62), not the
    // middle, so the tuk-tuk lifts on one side instead of sinking into the road.
    const tilt = -this.leanSide * P.twoWheelAngle * this.lean;
    const pivot = this.leanSide * 0.62;
    const ox = pivot - pivot * Math.cos(tilt);
    const oy = -pivot * Math.sin(tilt);

    const o = this.object;
    o.position.x = this.x + ox;
    const judder = this.air > 0 ? 0 : Math.abs(Math.sin(time * 22)) * 0.025 * (0.4 + speedFactor);
    o.position.y = judder + this.air + oy;
    o.rotation.z = this.roll + tilt;
    o.rotation.y = this.yaw + this.spin;
    o.rotation.x = this.air > 0 ? -Math.min(0.25, this.vy * 0.025) : 0; // nose up going up, down coming down
  }
}
