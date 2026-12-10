import * as THREE from 'three';
import { CONFIG, laneX, tuktukById } from './config.js';
import {
  ball, box, cylinder, wheel, blobShadow, merge, mergeCopies, sharedMaterial, tiltedBox,
  roundedBox, sideProfile, frontProfile, arcOutline, rod, disc, shadeByHeight, shadeColor, paint as paintGeometry,
} from './geometry.js';
import { createSwappable } from '../core/models.js';

const P = CONFIG.player;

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

const CHROME = '#d9dde2';
const DARK = '#2a2d33';

/** Where the rear axle sits: the spinning rear-wheel mesh is placed here. */
const REAR_AXLE = { y: 0.3, z: 0.8 };
/** The driver mesh pivots here (the seat), so he can lean into turns. */
const DRIVER_PIVOT = { y: 1.0, z: -0.36 };
/** Outline of the rear shell seen from behind (the bevel adds 3 cm all round), and its top rail. */
const REAR_ARCH = [[-0.62, 0.92], [0.62, 0.92], [0.62, 1.3], [0.55, 1.43], [0.4, 1.51], [0, 1.54], [-0.4, 1.51], [-0.55, 1.43], [-0.62, 1.3]];
const REAR_RAIL = [[-0.65, 1.3], [-0.58, 1.45], [-0.41, 1.54], [0, 1.575], [0.41, 1.54], [0.58, 1.45], [0.65, 1.3]];

/** A thin light streak on the windscreen glass (in its tilted plane), for a glassy look. */
function glare(width, x) {
  const g = new THREE.BoxGeometry(width, 0.5, 0.006);
  g.rotateZ(0.6).rotateX(0.12).translate(x, 1.38, -1.066);
  return paintGeometry(g, '#d6f0ff');
}

/**
 * One wheel: tyre, rim, hub and three spokes, axle along x.
 * Every other tread face is a shade lighter, so a spinning wheel visibly turns even
 * when we only see it from behind.
 */
function wheelParts(r, w, x, y, z) {
  const tyre = new THREE.CylinderGeometry(r, r, w, 12, 1);
  tyre.rotateZ(Math.PI / 2);
  tyre.translate(x, y, z);
  const t = paintGeometry(tyre, '#202227');
  const col = t.attributes.color;
  const light = new THREE.Color('#3b3f47');
  for (let i = 0; i < 12 * 6; i++) if (Math.floor(i / 6) % 2) col.setXYZ(i, light.r, light.g, light.b);
  const parts = [
    t,
    wheel(r * 0.6, w + 0.02, x, y, z, '#b9bfc8'), // rim
    wheel(r * 0.22, w + 0.06, x, y, z, CHROME), // hub
  ];
  for (let k = 0; k < 3; k++) parts.push(tiltedBox(w + 0.035, r * 1.1, 0.045, x, y, z, (k * Math.PI) / 3, 0, 0, '#3a3e46'));
  return parts;
}

/** The two rear wheels as one mesh centred on the rear axle (it spins as a whole). */
function buildRearWheelGeometry() {
  return merge([...wheelParts(0.3, 0.22, -0.62, 0, 0), ...wheelParts(0.3, 0.22, 0.62, 0, 0)]);
}

/** The driver, seen mostly from behind: shirt, arms on the bars, cap in the tuk-tuk's trim colour. */
function buildDriverGeometry(paint) {
  const shirt = '#f2f0ea';
  const skin = '#d9a77a';
  const head = new THREE.IcosahedronGeometry(0.15, 1);
  head.translate(0, 1.8, -0.42);
  const cap = new THREE.SphereGeometry(0.162, 8, 3, 0, Math.PI * 2, 0, Math.PI / 2);
  cap.translate(0, 1.83, -0.41);
  const parts = [
    roundedBox(0.4, 0.16, 0.36, 0, 1.08, -0.38, '#2f3440', { r: 0.05 }), // trousers on the seat
    roundedBox(0.46, 0.48, 0.28, 0, 1.38, -0.4, shirt, { r: 0.08 }), // torso
    roundedBox(0.3, 0.06, 0.2, 0, 1.6, -0.41, shadeColor(shirt, 0.82), { r: 0.025 }), // collar
    rod(0, 1.6, -0.41, 0, 1.7, -0.42, 0.06, skin), // neck
    paintGeometry(head, skin),
    paintGeometry(cap, paint.trim),
    roundedBox(0.22, 0.025, 0.15, 0, 1.845, -0.58, shadeColor(paint.trim, 0.8), { r: 0.01 }), // cap brim
  ];
  for (const s of [-1, 1]) {
    parts.push(rod(s * 0.24, 1.56, -0.42, s * 0.3, 1.34, -0.6, 0.065, shirt)); // sleeve
    parts.push(rod(s * 0.3, 1.34, -0.6, s * 0.36, 1.22, -0.8, 0.045, skin)); // forearm
    parts.push(ball(0.05, s * 0.37, 1.21, -0.81, skin)); // hand on the grip
  }
  const geo = merge(parts);
  shadeByHeight(geo, 0.95, 1.9, 0.8, 1.04);
  geo.translate(0, -DRIVER_PIVOT.y, -DRIVER_PIVOT.z);
  return geo;
}

/**
 * Low-poly Bangkok tuk-tuk facing -z, ~1.34 m wide, 2.7 m long. We mostly see it from
 * behind, so the back carries the detail: rounded rear shell with a chrome rail and an
 * emblem, ringed tail lights, number plate, chrome bumper, mudguards with flaps, striped
 * canopy valance and a glowing roof sign. The garage shows it from all sides: curved
 * canopy lip, scooter-style nose with a round headlight, exposed front wheel, mirrors.
 * The rear wheels and the driver are separate meshes (they spin / lean).
 * `paint` comes from CONFIG.tuktuks. Returns ONE merged geometry = 1 draw call.
 */
function buildTukTukGeometry(paint, style = {}) {
  const body = paint.body;
  const trim = paint.trim;
  const trimGlow = paint.trimGlow || 0;
  const seat = paint.seat;
  const [stripeA, stripeB] = paint.stripes;
  const extras = new Set(paint.extras || []);
  const glowStyle = CONFIG.styles.find((s) => s.id === style.glow && s.color);
  if (glowStyle) extras.delete('underglow'); // the chosen colour replaces built-in neon
  const parts = [
    blobShadow(1.75, 3.0),
    roundedBox(1.26, 0.1, 2.3, 0, 0.33, 0.02, DARK, { r: 0.03 }), // chassis
    // Passenger tub with a chrome lip
    roundedBox(1.34, 0.52, 1.36, 0, 0.62, 0.55, body, { r: 0.07 }),
    roundedBox(1.38, 0.05, 1.4, 0, 0.885, 0.55, CHROME, { r: 0.02 }),
    // Arched rear shell behind the bench, a darker inset panel and a winged emblem
    frontProfile(REAR_ARCH, 0.1, 1.17, body, { bevel: 0.03 }),
    frontProfile([[-0.5, 0.98], [0.5, 0.98], [0.5, 1.3], [0.4, 1.42], [0, 1.46], [-0.4, 1.42], [-0.5, 1.3]], 0.01, 1.227, shadeColor(body, 0.78)),
    tiltedBox(0.13, 0.13, 0.02, 0, 1.22, 1.235, 0, 0, Math.PI / 4, trim, trimGlow * 0.8),
    box(0.34, 0.035, 0.015, -0.27, 1.22, 1.234, trim, trimGlow * 0.8),
    box(0.34, 0.035, 0.015, 0.27, 1.22, 1.234, trim, trimGlow * 0.8),
    // Number plate in a chrome frame
    roundedBox(0.44, 0.22, 0.03, 0, 0.55, 1.24, CHROME, { r: 0.01 }),
    box(0.4, 0.18, 0.03, 0, 0.55, 1.25, '#f4f1e8'),
    box(0.3, 0.045, 0.02, 0, 0.58, 1.265, '#3a3a3a'),
    box(0.18, 0.03, 0.02, 0, 0.51, 1.265, '#3a3a3a'),
    // Chrome bumper and exhaust
    rod(-0.58, 0.42, 1.33, 0.58, 0.42, 1.33, 0.032, CHROME, 8),
    rod(-0.42, 0.42, 1.22, -0.42, 0.42, 1.33, 0.02, CHROME),
    rod(0.42, 0.42, 1.22, 0.42, 0.42, 1.33, 0.02, CHROME),
    rod(0.46, 0.3, 1.05, 0.46, 0.3, 1.42, 0.045, '#8a8f97', 8),
    rod(0.46, 0.3, 1.42, 0.46, 0.3, 1.45, 0.036, '#2a2a2a', 8),
    disc(0.036, 0.01, 0.46, 0.3, 1.445, '#141414', 0, 8),
    // Bench seat with tufted back
    roundedBox(1.12, 0.16, 0.58, 0, 0.96, 0.72, seat, { r: 0.05 }),
    roundedBox(1.16, 0.56, 0.14, 0, 1.26, 1.03, seat, { r: 0.05 }),
    // Driver's section: engine housing under the seat, seat, scooter nose
    roundedBox(0.8, 0.52, 0.55, 0, 0.62, -0.38, body, { r: 0.06 }),
    roundedBox(0.5, 0.12, 0.46, 0, 0.94, -0.36, '#222', { r: 0.04 }),
    sideProfile([[-0.6, 0.4], [-0.6, 0.95], [-0.85, 1.08], [-1.12, 1.0], [-1.29, 0.8], [-1.33, 0.64], [-1.24, 0.58], [-0.8, 0.58], [-0.7, 0.4]], 0.78, 0, body, { bevel: 0.04 }),
    sideProfile(arcOutline(-1.0, 0.28, 0.31, 0.35, 0.3, Math.PI - 0.3, 6), 0.2, 0, body, { bevel: 0.01 }), // front mudguard
    rod(-0.1, 0.28, -1.0, -0.1, 0.64, -0.94, 0.025, CHROME), // fork
    rod(0.1, 0.28, -1.0, 0.1, 0.64, -0.94, 0.025, CHROME),
    cylinder(0.13, 0.13, 0.14, 0, 0, 0, CHROME, 12).rotateX(Math.PI / 2).translate(0, 0.9, -1.27), // headlight bowl
    disc(0.1, 0.02, 0, 0.9, -1.345, '#fff6d0', 1.4),
    ball(0.045, -0.3, 0.98, -1.14, '#ffa51f', 0.6), // indicators
    ball(0.045, 0.3, 0.98, -1.14, '#ffa51f', 0.6),
    roundedBox(0.62, 0.1, 0.1, 0, 0.62, -1.38, trim, { r: 0.03, glow: trimGlow }), // bumper
    // Windscreen in a dark frame, leaning back a little
    roundedBox(1.0, 0.56, 0.03, 0, 1.38, -1.04, DARK, { r: 0.012, rx: 0.12 }),
    roundedBox(0.92, 0.48, 0.035, 0, 1.38, -1.045, '#6f9fbe', { r: 0.012, rx: 0.12 }),
    glare(0.07, 0.12), // two light streaks across the glass
    glare(0.03, 0.26),
    // Handlebar, grips, steering column
    rod(-0.38, 1.2, -0.8, 0.38, 1.2, -0.8, 0.022, CHROME),
    rod(-0.38, 1.2, -0.8, -0.47, 1.2, -0.8, 0.034, '#1d1d22'),
    rod(0.38, 1.2, -0.8, 0.47, 1.2, -0.8, 0.034, '#1d1d22'),
    rod(0, 1.05, -0.92, 0, 1.2, -0.82, 0.03, CHROME),
    // Curved canopy: flat roof, rounded front lip that dips over the windscreen
    sideProfile([[1.32, 1.96], [1.32, 2.04], [1.22, 2.11], [-0.95, 2.11], [-1.25, 2.04], [-1.4, 1.9], [-1.42, 1.8], [-1.33, 1.8], [-1.2, 1.92], [-0.95, 1.97]], 1.5, 0, paint.canopy, { bevel: 0.03 }),
    rod(-0.74, 1.79, -1.41, 0.74, 1.79, -1.41, 0.025, trim, 6, trimGlow), // lip trim
    roundedBox(0.8, 0.22, 0.06, 0, 2.24, 1.12, paint.sign, { r: 0.02, glow: 1.0 }), // roof sign, lit at night
    box(0.5, 0.08, 0.02, 0, 2.24, 1.155, '#fffaf0', 1.2),
  ];
  // Chrome rail following the arch of the rear shell
  for (let i = 0; i < REAR_RAIL.length - 1; i++) {
    const [x0, y0] = REAR_RAIL[i];
    const [x1, y1] = REAR_RAIL[i + 1];
    parts.push(rod(x0, y0, 1.2, x1, y1, 1.2, 0.022, CHROME));
  }
  for (const x of [-0.39, -0.13, 0.13, 0.39]) parts.push(box(0.025, 0.42, 0.012, x, 1.27, 0.957, shadeColor(seat, 0.68))); // tufting
  for (const s of [-1, 1]) {
    // Ringed tail lights and amber indicators
    parts.push(disc(0.105, 0.03, s * 0.48, 0.7, 1.235, CHROME));
    parts.push(disc(0.08, 0.03, s * 0.48, 0.7, 1.255, '#ff2d2d', 1.1));
    parts.push(disc(0.04, 0.03, s * 0.3, 0.72, 1.245, '#ffa51f', 0.6));
    // Rear mudguard arching over the wheel, rubber flap behind it
    parts.push(sideProfile(arcOutline(REAR_AXLE.z, REAR_AXLE.y, 0.33, 0.39, -0.12, Math.PI + 0.12, 9), 0.26, s * 0.63, body, { bevel: 0.012 }));
    parts.push(box(0.24, 0.24, 0.02, s * 0.63, 0.18, 1.18, '#1d1d22'));
    // Chrome step, pillars and the passenger handrail
    parts.push(roundedBox(0.16, 0.04, 0.3, s * 0.72, 0.36, 0.0, CHROME, { r: 0.012 }));
    parts.push(rod(s * 0.66, 0.9, 0.02, s * 0.66, 1.88, 0.02, 0.03, CHROME));
    parts.push(rod(s * 0.66, 1.24, 0.02, s * 0.66, 1.24, 1.1, 0.022, CHROME));
    parts.push(rod(s * 0.62, 1.28, 1.14, s * 0.62, 1.88, 1.14, 0.03, CHROME));
    parts.push(rod(s * 0.48, 1.12, -1.0, s * 0.5, 1.88, -1.1, 0.028, CHROME));
    // Round mirrors on stalks, sticking out past the pillars
    parts.push(rod(s * 0.5, 1.42, -1.04, s * 0.68, 1.5, -1.0, 0.012, CHROME));
    parts.push(disc(0.075, 0.025, s * 0.71, 1.52, -1.0, '#1d1d22'));
    parts.push(disc(0.062, 0.01, s * 0.71, 1.52, -1.014, '#bfe3f5'));
  }
  // Striped valance hanging under the canopy edge: back and both sides
  for (let k = 0; k < 7; k++) {
    const on = k % 2 === 0;
    parts.push(box(1.5 / 7, 0.2, 0.04, -0.75 + (k + 0.5) * (1.5 / 7), 1.86, 1.355, on ? stripeA : stripeB, trimGlow * (on ? 1 : 0.8)));
  }
  const sideLen = 2.27 / 9;
  for (let k = 0; k < 9; k++) {
    const on = k % 2 === 0;
    for (const s of [-1, 1]) {
      parts.push(box(0.03, 0.2, sideLen, s * 0.765, 1.86, -0.95 + (k + 0.5) * sideLen, on ? stripeA : stripeB, trimGlow * (on ? 1 : 0.8)));
    }
  }
  parts.push(...wheelParts(0.28, 0.16, 0, 0.28, -1.0)); // front wheel (static: mostly hidden in play)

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
    // Twin white racing stripes over the roof and along the nose, a number roundel on the side.
    const nose = [[-0.6, 0.995], [-0.85, 1.125], [-1.12, 1.045]];
    for (const x of [-0.12, 0.12]) {
      parts.push(box(0.12, 0.02, 2.08, x, 2.135, 0.14, '#f2f2f2'));
      for (let i = 0; i < nose.length - 1; i++) {
        const [z0, y0] = nose[i];
        const [z1, y1] = nose[i + 1];
        const len = Math.hypot(z1 - z0, y1 - y0);
        parts.push(tiltedBox(0.1, 0.02, len, x, (y0 + y1) / 2, (z0 + z1) / 2, Math.atan2(-(y1 - y0), z1 - z0), 0, 0, '#f2f2f2'));
      }
    }
    for (const side of [-1, 1]) {
      parts.push(cylinder(0.17, 0.17, 0.02, 0, 0, 0, '#f2f2f2', 12).rotateZ(Math.PI / 2).translate(side * 0.68, 0.62, 0.15));
      parts.push(cylinder(0.11, 0.11, 0.02, 0, 0, 0, '#1d1d22', 12).rotateZ(Math.PI / 2).translate(side * 0.69, 0.62, 0.15));
    }
  }
  if (extras.has('garland')) {
    // Jasmine garland (phuang malai) hanging across the windscreen, with a red rose.
    for (let k = 0; k <= 10; k++) {
      const u = k / 10 * 2 - 1;
      const x = u * 0.44;
      const y = 1.68 - 0.16 * (1 - u * u);
      parts.push(ball(0.045, x, y, -1.12, k % 3 === 0 ? '#ffd84a' : '#fffdf5'));
    }
    parts.push(ball(0.07, 0, 1.46, -1.13, '#e0284f'));
    parts.push(box(0.02, 0.22, 0.02, 0, 1.36, -1.13, '#fffdf5'));
  }
  if (extras.has('underglow')) {
    // Neon strips under the floor: they light up at night like the shop signs.
    parts.push(box(0.05, 0.05, 2.1, -0.6, 0.22, 0.1, '#ff3df0', 1.8));
    parts.push(box(0.05, 0.05, 2.1, 0.6, 0.22, 0.1, '#ff3df0', 1.8));
    parts.push(box(1.2, 0.05, 0.05, 0, 0.22, 1.2, '#36f1ff', 1.8));
  }
  if (extras.has('garuda')) {
    // A gold temple spire on the roof, red pennants on the back pillars, gold emblem.
    parts.push(cylinder(0.11, 0.16, 0.08, 0, 2.17, -0.02, '#e3b23c', 8));
    parts.push(cylinder(0.0, 0.09, 0.42, 0, 2.42, -0.02, '#ffd75e', 8, 0.4));
    parts.push(ball(0.05, 0, 2.66, -0.02, '#ffd75e', 0.6));
    for (const side of [-1, 1]) {
      parts.push(cylinder(0.015, 0.015, 0.55, side * 0.62, 2.25, 1.14, '#ffd75e', 4));
      parts.push(box(0.02, 0.16, 0.3, side * 0.62, 2.43, 1.3, '#d42030'));
    }
    parts.push(tiltedBox(0.19, 0.19, 0.02, 0, 1.22, 1.236, 0, 0, Math.PI / 4, '#ffd75e', 0.5));
  }
  if (glowStyle) {
    parts.push(box(0.05, 0.05, 2.1, -0.6, 0.22, 0.1, glowStyle.color, 1.8));
    parts.push(box(0.05, 0.05, 2.1, 0.6, 0.22, 0.1, glowStyle.color, 1.8));
    parts.push(box(1.2, 0.05, 0.05, 0, 0.22, 1.2, glowStyle.color, 1.8));
    parts.push(box(0.6, 0.05, 0.05, 0, 0.22, -0.55, glowStyle.color, 1.8));
  }
  if (style.sticker) addSticker(parts, style.sticker);
  const geo = merge(parts);
  shadeByHeight(geo, 0.25, 2.1, 0.66, 1.06); // darker low down, lighter on top
  return geo;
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
    this.driverGeos = new Map();
    this.ghostGeos = new Map();
    this.tuk = CONFIG.tuktuks[0];
    this.style = {};
    this.body = new THREE.Mesh(this.geometryFor(this.tuk), sharedMaterial);
    // Separate meshes for the parts that move on their own (one draw call each):
    // the rear wheels spin, the driver leans into turns.
    this.wheelGeometry = buildRearWheelGeometry();
    this.wheels = new THREE.Mesh(this.wheelGeometry, sharedMaterial);
    this.wheels.position.set(0, REAR_AXLE.y, REAR_AXLE.z);
    this.driver = new THREE.Mesh(this.driverGeometry(this.tuk), sharedMaterial);
    this.driver.position.set(0, DRIVER_PIVOT.y, DRIVER_PIVOT.z);
    // Everything on the springs (body, driver, passenger) squashes on landings;
    // the wheels stay on the road.
    this.sprung = new THREE.Group();
    this.sprung.add(this.body, this.driver);
    this.object = createSwappable(() => {
      const g = new THREE.Group();
      g.add(this.sprung, this.wheels);
      return g;
    }, CONFIG.models.tuktuk);
    this.passengerGeos = new Map();
    this.passenger = new THREE.Mesh(this.passengerGeometry('local'), sharedMaterial);
    this.beam = buildHeadlightBeam();
    this.sprung.add(this.passenger);
    this.object.add(this.beam);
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
    this.squash = 0; // suspension: < 0 compressed, > 0 stretched
    this.squashVel = 0;
    this.prevAir = 0;
    this.prevVy = 0;
    this.leanWasUp = false;
    this.sprung.scale.y = 1;
    this.sprung.position.y = 0;
    this.sprung.rotation.x = 0;
    this.driver.rotation.z = 0;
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

  driverGeometry(tuk) {
    if (!this.driverGeos.has(tuk.id)) this.driverGeos.set(tuk.id, buildDriverGeometry(tuk.paint));
    return this.driverGeos.get(tuk.id);
  }

  /** Repaint the tuk-tuk: a garage scheme (by id) plus style { glow, sticker }. */
  setSkin(id, style = {}) {
    this.tuk = tuktukById(id);
    this.style = style;
    this.body.geometry = this.geometryFor(this.tuk, style);
    this.driver.geometry = this.driverGeometry(this.tuk);
  }

  /** Body + driver + wheels in one static geometry, for the see-through ghost (1 draw call). */
  ghostGeometry() {
    const key = `${this.tuk.id}|${this.style.glow || ''}|${this.style.sticker || ''}`;
    if (!this.ghostGeos.has(key)) {
      const driver = this.driverGeometry(this.tuk).clone().translate(0, DRIVER_PIVOT.y, DRIVER_PIVOT.z);
      const wheels = this.wheelGeometry.clone().translate(0, REAR_AXLE.y, REAR_AXLE.z);
      this.ghostGeos.set(key, mergeCopies([this.geometryFor(this.tuk, this.style), driver, wheels]));
      driver.dispose();
      wheels.dispose();
    }
    return this.ghostGeos.get(key);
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
    this.squashVel -= 0.8; // the springs take the hit too
  }

  /** speed: road speed in m/s (spins the wheels). */
  update(dt, time, speedFactor, speed = 0) {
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

    // Wheels roll with the road. The turn per frame is capped below half a tread
    // block, otherwise at speed they would strobe and seem to spin backwards.
    this.wheels.rotation.x -= clamp((speed / 0.3) * dt, 0.22);

    // Suspension: a landing (from a jump or off two wheels) pushes the springs down,
    // then a damped spring settles them with a small overshoot.
    if (this.prevAir > 0 && this.air <= 0) this.squashVel -= Math.min(1.6, 0.5 + Math.abs(this.prevVy) * 0.1);
    if (this.lean > 0.5) this.leanWasUp = true;
    else if (this.leanWasUp && this.lean < 0.05) { this.leanWasUp = false; this.squashVel -= 0.6; }
    this.prevAir = this.air;
    this.prevVy = this.vy;
    for (let i = 0; i < 2; i++) {
      this.squashVel += (-170 * this.squash - 11 * this.squashVel) * h;
      this.squash += this.squashVel * h;
    }
    this.squash = Math.max(-0.09, Math.min(0.035, this.squash));
    // Scale about the axle height (y = 0.3) so the body sinks onto the wheels.
    this.sprung.scale.y = 1 + this.squash;
    this.sprung.position.y = -REAR_AXLE.y * this.squash;
    this.sprung.rotation.x = this.squash * 0.5; // nose dips as it compresses

    // The driver leans into the turn (against the body roll) and away from a two-wheel tilt.
    this.driver.rotation.z = clamp(-this.roll * 1.4 - tilt * 0.5, 0.35);
  }
}
