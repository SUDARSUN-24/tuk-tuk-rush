import * as THREE from 'three';
import { CONFIG } from './config.js';
import { ball, box, cylinder, gable, merge, seededRandom, sharedMaterial, tiltedBox } from './geometry.js';

/**
 * Endless road built from a fixed set of segments.
 *
 * The tuk-tuk never really moves forward: the world scrolls toward it (+z).
 * When a segment passes behind the camera it jumps to the far end of the line.
 * 9 segments make an infinite road, and nothing is created or destroyed during play.
 * Keeping the player at z = 0 also keeps coordinates small, which avoids
 * floating-point jitter after long runs.
 *
 * Each segment = 2 draw calls, both on the one shared material:
 * - the street (asphalt, lines, curbs, sidewalks, poles, lamps, power lines), one of
 *   two variants (plain or with a zebra crossing);
 * - one of several pre-built "block" variants: shophouses, the odd temple, and
 *   sidewalk life (food carts, trees, parked scooters).
 * Everything is built once at load from a seeded random generator.
 */
const { lanes, road } = CONFIG;
export const ROAD_WIDTH = lanes.count * lanes.width + 0.8;
const L = road.segmentLength;
const HALF = ROAD_WIDTH / 2;
const CURB = HALF + 0.3; // inner edge of the sidewalk
const FRONT = CURB + road.sidewalkWidth; // building fronts
const POLE_X = HALF + 0.7;
const POLE_Z = [-L / 4, L / 4]; // two poles per segment, 10 m apart, so spans repeat seamlessly

const SHOPHOUSE_COLORS = ['#f2a65a', '#f6d55c', '#ed6a5a', '#3caea3', '#efe6d2', '#a1c181', '#f28482', '#8ecae6', '#e9c46a', '#cdb4db', '#f4f1de'];
const NEON = ['#ff3d7f', '#ffd23f', '#3df2ff', '#7cff6b', '#ff8c2e', '#b56bff', '#ff4d4d'];
const AWNINGS = ['#e63946', '#2a9d8f', '#f4a261', '#457b9d', '#e9c46a'];
const UMBRELLAS = ['#e63946', '#1d7fd1', '#f4a261', '#2a9d8f', '#ffd23f'];
const BUILDING_VARIANTS = 6;
const TEMPLE_VARIANTS = new Set([2, 5]); // these block variants contain a temple

const pick = (rand, list) => list[Math.floor(rand() * list.length)];

// ------------------------------------------------------------------ street
function buildStreetGeometry(withCrossing) {
  const parts = [];
  parts.push(box(ROAD_WIDTH, 0.1, L, 0, -0.05, 0, '#575c66')); // asphalt
  // A few darker patches so the asphalt doesn't look like one flat sheet.
  parts.push(box(1.6, 0.02, 3.2, -1.3, 0.004, -6, '#50555e'));
  parts.push(box(1.1, 0.02, 2.2, 2.4, 0.004, 4, '#5f646d'));

  // Dashed lines between lanes: 4 dashes per 20 m segment so the pattern tiles seamlessly.
  for (let i = 1; i < lanes.count; i++) {
    const x = (i - lanes.count / 2) * lanes.width;
    for (let k = 0; k < 4; k++) {
      const z = -L / 2 + 1.25 + k * 5;
      if (withCrossing && Math.abs(z) < 3.5) continue;
      parts.push(box(0.14, 0.02, 2.5, x, 0.011, z, '#f4f1e8'));
    }
  }
  if (withCrossing) {
    for (let x = -HALF + 0.6; x < HALF - 0.3; x += 1.0) parts.push(box(0.55, 0.02, 3.2, x, 0.012, 0, '#f4f1e8'));
    parts.push(box(ROAD_WIDTH - 0.6, 0.02, 0.35, 0, 0.012, 2.6, '#f4f1e8')); // stop line
  }

  for (const side of [-1, 1]) {
    parts.push(box(0.14, 0.02, L, side * (HALF - 0.25), 0.011, 0, '#ffd34d')); // edge line
    // Curb painted red and white, Thai style: 8 blocks per segment.
    for (let k = 0; k < 8; k++) {
      parts.push(box(0.3, 0.25, L / 8, side * (HALF + 0.15), 0.075, -L / 2 + L / 16 + (k * L) / 8, k % 2 ? '#f2efe6' : '#d6403a'));
    }
    parts.push(box(road.sidewalkWidth, 0.2, L, side * (CURB + road.sidewalkWidth / 2), 0.05, 0, '#b9b2a3'));
    for (let k = 0; k < 10; k++) parts.push(box(road.sidewalkWidth, 0.01, 0.06, side * (CURB + road.sidewalkWidth / 2), 0.155, -L / 2 + k * 2, '#a39c8d'));

    // Concrete poles with a crossarm, and a street lamp on alternating poles.
    POLE_Z.forEach((z, i) => {
      const px = side * POLE_X;
      parts.push(cylinder(0.11, 0.15, 7.2, px, 3.6, z, '#908c85', 6));
      parts.push(box(1.7, 0.12, 0.12, px, 6.6, z, '#5f5245'));
      if ((i === 0) === (side > 0)) {
        parts.push(box(1.9, 0.08, 0.08, px - side * 0.95, 7.05, z, '#6a6a6a'));
        parts.push(box(0.55, 0.12, 0.28, px - side * 1.85, 6.98, z, '#fff1c2', 1.4));
      }
      // A transformer box on some poles: very Bangkok.
      if (i === 1 && side < 0) parts.push(box(0.5, 0.7, 0.5, px + side * 0.35, 5.2, z, '#7d8287'));
    });

    // Power lines sag between poles. y(z) is periodic with the 10 m pole spacing, so
    // the lines meet up exactly where one recycled segment touches the next.
    const wires = [
      { x: -0.65, top: 6.72, sag: 0.55, t: 0.035, color: '#1b1b1f' },
      { x: 0.65, top: 6.72, sag: 0.6, t: 0.035, color: '#1b1b1f' },
      { x: 0.0, top: 5.9, sag: 0.75, t: 0.1, color: '#232327' }, // the famous tangle, as one fat bundle
      { x: 0.25, top: 5.6, sag: 0.9, t: 0.045, color: '#2b2b30' },
    ];
    const PIECES = 10; // per segment
    for (const wire of wires) {
      const yAt = (z) => {
        const u = ((((z - POLE_Z[0]) % 10) + 10) % 10) / 5 - 1; // -1 at a pole, 0 mid-span
        return wire.top - wire.sag * (1 - u * u);
      };
      for (let k = 0; k < PIECES; k++) {
        const z0 = -L / 2 + (k * L) / PIECES;
        const z1 = z0 + L / PIECES;
        const y0 = yAt(z0);
        const y1 = yAt(z1 - 1e-6);
        const len = Math.hypot(z1 - z0, y1 - y0);
        parts.push(tiltedBox(wire.t, wire.t, len + 0.02, side * POLE_X + wire.x * side, (y0 + y1) / 2, (z0 + z1) / 2, -Math.atan2(y1 - y0, z1 - z0), 0, 0, wire.color)); // +x rotation tips +z down, hence the minus
      }
    }
  }
  return merge(parts);
}

// ------------------------------------------------------------------ blocks
/** x for something sticking `out` metres from the facade toward the road. */
const facadeX = (side, out) => side * (FRONT - out);

/**
 * far = true builds the distant version (level of detail): the same random calls, so the
 * same houses, but small details go into a throwaway array instead of the mesh.
 */
function shophouse(parts, rand, side, z0, w, far = false) {
  const d = far ? [] : parts; // details
  const floors = 2 + Math.floor(rand() * 4); // 2-5
  const groundH = 3.4;
  const floorH = 3.0;
  const h = groundH + (floors - 1) * floorH + 0.5;
  const depth = 8;
  const cz = z0 + w / 2;
  const ww = w - 0.14;
  const color = pick(rand, SHOPHOUSE_COLORS);
  const fx = (out) => facadeX(side, out);

  parts.push(box(depth, h, ww, side * (FRONT + depth / 2), h / 2, cz, color));
  parts.push(box(0.12, 0.35, ww, fx(0.06), h - 0.17, cz, '#efe9da')); // cornice
  d.push(box(0.1, h, 0.2, fx(0.04), h / 2, z0 + 0.17, '#efe9da')); // pilaster between houses

  // Ground floor: either a roller shutter or an open shop with a warm light inside.
  if (rand() < 0.3) {
    parts.push(box(0.06, 2.7, ww - 0.6, fx(0.03), 1.35, cz, '#a3a8ad'));
    for (let k = 0; k < 4; k++) d.push(box(0.08, 0.05, ww - 0.6, fx(0.05), 0.5 + k * 0.6, cz, '#848a90'));
  } else {
    parts.push(box(0.06, 2.7, ww - 0.6, fx(-0.02), 1.35, cz, '#2e2622'));
    parts.push(box(0.1, 0.1, ww - 0.9, fx(0.05), 2.55, cz, '#fff0c8', 1.3)); // strip light
    d.push(box(0.7, 0.8, ww * 0.55, fx(0.45), 0.4, cz, '#b07a46')); // display table
    for (let k = 0; k < 3; k++) {
      d.push(box(0.35, 0.3, 0.45, fx(0.35 + rand() * 0.2), 0.95, cz - ww * 0.2 + k * ww * 0.2, pick(rand, NEON)));
    }
  }
  // Shop sign band with "lettering", lit at night.
  const signColor = pick(rand, NEON);
  parts.push(box(0.12, 0.62, ww - 0.3, fx(0.08), 3.05, cz, signColor, 0.75));
  for (let k = 0, n = 2 + Math.floor(rand() * 3); k < n; k++) {
    d.push(box(0.03, 0.26, ((ww - 1) / n) * 0.7, fx(0.15), 3.05, cz - (ww - 1) / 2 + ((k + 0.5) * (ww - 1)) / n, '#fffaf0', 0.9));
  }
  // Awning sloping down toward the road, with a pale valance.
  const awning = pick(rand, AWNINGS);
  parts.push(tiltedBox(1.4, 0.08, ww - 0.3, fx(0.7), 2.62, cz, 0, 0, side * 0.26, awning));
  d.push(box(0.04, 0.2, ww - 0.3, fx(1.38), 2.34, cz, '#f7f3ea'));

  // Upper floors: windows (some lit), balconies, AC units.
  for (let f = 1; f < floors; f++) {
    const y0 = groundH + (f - 1) * floorH;
    const n = Math.max(1, Math.floor(ww / 1.7));
    const step = ww / n;
    for (let k = 0; k < n; k++) {
      const z = z0 + 0.07 + step * (k + 0.5);
      const lit = rand() < 0.45;
      parts.push(box(0.08, 1.45, step * 0.55, fx(0.02), y0 + 1.55, z, lit ? '#ffdc9a' : '#8fb8cc', lit ? 0.85 : 0));
      d.push(box(0.2, 0.08, step * 0.68, fx(0.08), y0 + 0.78, z, '#efe9da'));
    }
    if (rand() < 0.35) {
      d.push(box(0.9, 0.12, ww - 0.4, fx(0.45), y0 + 0.06, cz, '#d4cec0'));
      d.push(box(0.05, 0.75, ww - 0.4, fx(0.88), y0 + 0.5, cz, '#5f6c75'));
      d.push(box(0.08, 0.06, ww - 0.4, fx(0.9), y0 + 0.9, cz, '#46525a'));
      if (rand() < 0.5) d.push(ball(0.35, fx(0.6), y0 + 0.5, cz - ww * 0.3, '#3f8f4f')); // potted plant
    }
    if (rand() < 0.55) {
      const z = z0 + 0.6 + rand() * (ww - 1.2);
      d.push(box(0.42, 0.5, 0.75, fx(0.23), y0 + 0.55 + rand() * 1.6, z, '#ecebe6'));
    }
  }

  // Vertical neon sign sticking out over the sidewalk. Its +z face (the side drivers
  // see as they approach) carries the "characters".
  if (rand() < 0.5 && floors >= 3) {
    const sh = 2.4 + rand() * 2.4;
    const sz = z0 + 0.45;
    const sy = groundH + 0.4 + sh / 2;
    const c = pick(rand, NEON);
    parts.push(box(0.95, sh, 0.22, fx(0.55), sy, sz, c, 1));
    for (let k = 0, n = Math.floor(sh / 0.6); k < n; k++) {
      d.push(box(0.55, 0.36, 0.03, fx(0.55), sy - sh / 2 + 0.4 + k * 0.6, sz + 0.12, '#fffaf0', 1.2));
    }
  }

  // Roof clutter: a water tank on a stand, sometimes an antenna.
  if (rand() < 0.65) {
    const tx = side * (FRONT + 2 + rand() * 4);
    const tz = cz + (rand() - 0.5) * (ww - 2);
    d.push(box(1.0, 0.6, 1.0, tx, h + 0.3, tz, '#6d6d6d'));
    d.push(cylinder(0.55, 0.55, 1.2, tx, h + 1.2, tz, rand() < 0.5 ? '#2f74c0' : '#d8d8d8', 8));
  }
  if (rand() < 0.3) d.push(box(0.06, 2.2, 0.06, side * (FRONT + 1.5), h + 1.1, z0 + 1, '#4a4a4a'));
}

/** A small Thai temple set back behind a white wall, with tiered roofs and a gold chedi. */
function temple(parts, rand, side, z0, w) {
  const cz = z0 + w / 2;
  const x = side * (FRONT + 7.5);
  const RED = '#c8452c';
  const GREEN = '#2f8f5b';
  const GOLD = '#e8b923';
  // Courtyard, wall and gate posts
  parts.push(box(14, 0.04, w, side * (FRONT + 7), 0.17, cz, '#d9cfb8'));
  for (const [a, b] of [[z0 + 0.3, cz - 1.6], [cz + 1.6, z0 + w - 0.3]]) {
    parts.push(box(0.3, 1.3, b - a, side * (FRONT + 0.2), 0.65, (a + b) / 2, '#f3eee2'));
    parts.push(box(0.36, 0.12, b - a, side * (FRONT + 0.2), 1.34, (a + b) / 2, RED));
  }
  for (const z of [cz - 1.6, cz + 1.6]) {
    parts.push(box(0.5, 2.6, 0.5, side * (FRONT + 0.2), 1.3, z, '#f3eee2'));
    parts.push(cylinder(0, 0.25, 0.8, side * (FRONT + 0.2), 3.0, z, GOLD, 6));
  }
  // Hall on a raised platform, columns at the front
  parts.push(box(9, 0.7, 11.5, x, 0.35, cz, '#ece6d6'));
  parts.push(box(7.2, 3.4, 10, x, 2.4, cz, '#f6f1e6'));
  parts.push(box(2.0, 2.6, 0.1, x, 2.0, cz + 5.02, '#8a2b1e')); // doors
  for (let k = 0; k < 4; k++) parts.push(cylinder(0.18, 0.18, 3.4, x - 2.7 + k * 1.8, 2.4, cz + 5.5, '#f6f1e6', 6));
  // Three roof tiers stepping back, red / green / red, each a gable facing the road ahead.
  const tiers = [
    { w: 9.4, h: 3.0, d: 12.4, y: 4.05, c: RED },
    { w: 7.4, h: 2.8, d: 10.6, y: 5.1, c: GREEN },
    { w: 5.2, h: 2.6, d: 8.8, y: 6.1, c: RED },
  ];
  for (const t of tiers) {
    parts.push(gable(t.w, t.h, t.d, x, t.y, cz, t.c));
    // Gold bargeboard edges and the upturned "naga" tips at the lower corners
    for (const s of [-1, 1]) {
      const ang = Math.atan2(t.h, t.w / 2);
      const len = Math.hypot(t.h, t.w / 2);
      parts.push(tiltedBox(len, 0.16, 0.14, x + (s * t.w) / 4, t.y + t.h / 2, cz + t.d / 2 + 0.05, 0, 0, -s * ang, GOLD));
      parts.push(tiltedBox(0.12, 0.7, 0.12, x + (s * t.w) / 2, t.y + 0.25, cz + t.d / 2 + 0.05, 0, 0, -s * 0.5, GOLD));
    }
  }
  // Gold pediment and the chofa horn at the top of the front gable
  const top = tiers[2];
  parts.push(gable(top.w * 0.82, top.h * 0.82, 0.12, x, top.y + 0.1, cz + top.d / 2 + 0.02, GOLD));
  parts.push(tiltedBox(0.14, 1.1, 0.14, x, top.y + top.h + 0.4, cz + top.d / 2 - 0.1, 0.5, 0, 0, GOLD));
  // Chedi (stupa) behind the hall
  const chedi = side * (FRONT + 12.5);
  parts.push(box(2.6, 1.0, 2.6, chedi, 0.5, cz - 3, '#f3eee2'));
  parts.push(ball(1.3, chedi, 2.0, cz - 3, '#f3eee2'));
  parts.push(cylinder(0.0, 0.85, 4.2, chedi, 4.9, cz - 3, GOLD, 8));
  // Trees in the courtyard
  tree(parts, side * (FRONT + 2.2), cz - w / 2 + 2, 1.15);
  tree(parts, side * (FRONT + 2.4), cz + w / 2 - 2, 1.0);
}

function tree(parts, x, z, s = 1) {
  parts.push(cylinder(0.12 * s, 0.17 * s, 2.6 * s, x, 1.3 * s, z, '#7a5a3c', 6));
  parts.push(ball(1.15 * s, x, 3.1 * s, z, '#4f9a45'));
  parts.push(ball(0.8 * s, x + 0.5 * s, 3.7 * s, z - 0.3 * s, '#5fae4f'));
}

/** Street-food cart with a big umbrella and two plastic stools. */
function foodCart(parts, rand, side, z) {
  const x = side * (FRONT - 0.9);
  parts.push(box(0.9, 0.75, 1.5, x, 0.6, z, '#d9dde0'));
  parts.push(box(0.8, 0.45, 1.3, x, 1.2, z, '#cfeaf2'));
  parts.push(box(0.92, 0.08, 1.52, x, 1.45, z, '#e94f37'));
  for (const dz of [-0.55, 0.55]) parts.push(box(0.1, 0.36, 0.36, x - side * 0.47, 0.32, z + dz, '#2a2a2a'));
  parts.push(cylinder(0.03, 0.03, 1.7, x, 2.1, z, '#cccccc', 4));
  const c = pick(rand, UMBRELLAS);
  parts.push(cylinder(0.05, 1.35, 0.5, x, 2.95, z, c, 8));
  parts.push(cylinder(1.36, 1.36, 0.08, x, 2.68, z, '#f6f2e8', 8));
  for (const dz of [-1.1, 1.05]) parts.push(cylinder(0.17, 0.2, 0.45, x - side * 0.6, 0.38, z + dz, '#e63946', 6));
}

function scooter(parts, rand, side, z) {
  const x = side * (FRONT - 0.7);
  const c = pick(rand, ['#e63946', '#1d3557', '#f1f1ea', '#2a9d8f']);
  parts.push(box(0.35, 0.45, 1.3, x, 0.55, z, c));
  parts.push(box(0.3, 0.12, 0.6, x, 0.85, z + 0.25, '#222'));
  parts.push(box(0.06, 0.7, 0.06, x, 1.0, z - 0.55, '#555'));
  parts.push(box(0.6, 0.05, 0.05, x, 1.35, z - 0.55, '#555'));
  for (const dz of [-0.5, 0.5]) parts.push(box(0.12, 0.45, 0.45, x, 0.3, z + dz, '#1f1f22'));
}

function buildBlockGeometry(seed, withTemple, far = false) {
  const rand = seededRandom(seed);
  const parts = [];
  for (const side of [-1, 1]) {
    // Buildings
    let z = -L / 2;
    const templeSide = withTemple && side === (seed % 2 ? 1 : -1);
    let templeDone = false;
    while (z < L / 2 - 0.01) {
      if (templeSide && !templeDone && z > -L / 2 + 1) {
        const w = Math.min(14, L / 2 - z);
        temple(parts, rand, side, z, w);
        templeDone = true;
        z += w;
        continue;
      }
      let w = 4 + Math.floor(rand() * 3) * 1.5;
      if (L / 2 - z - w < 3) w = L / 2 - z; // absorb a thin leftover sliver into this building
      shophouse(parts, rand, side, z, w, far);
      z += w;
    }
    // Sidewalk life, kept clear of the poles
    let pz = -L / 2 + 1 + rand() * 2;
    while (pz < L / 2 - 1) {
      if (POLE_Z.every((p) => Math.abs(pz - p) > 1.6)) {
        const r = rand();
        const d = far ? [] : parts; // far away: no small sidewalk props (trees stay)
        if (r < 0.28) foodCart(d, rand, side, pz);
        else if (r < 0.48) tree(parts, side * (FRONT - 0.8), pz, 0.85 + rand() * 0.3);
        else if (r < 0.64) scooter(d, rand, side, pz);
      }
      pz += 2.8 + rand() * 3;
    }
  }
  return merge(parts);
}

export class Road {
  constructor(scene) {
    this.streets = [buildStreetGeometry(false), buildStreetGeometry(true)];
    this.variants = Array.from({ length: BUILDING_VARIANTS }, (_, i) => buildBlockGeometry(1234 + i * 77, TEMPLE_VARIANTS.has(i)));
    // Level of detail: the same blocks without small details, for segments far down the
    // street where fog hides them anyway. Roughly halves the triangles out there.
    this.variantsFar = Array.from({ length: BUILDING_VARIANTS }, (_, i) => buildBlockGeometry(1234 + i * 77, TEMPLE_VARIANTS.has(i), true));
    this.segments = [];
    this.rand = seededRandom(99);

    for (let i = 0; i < road.segmentCount; i++) {
      const group = new THREE.Group();
      const street = new THREE.Mesh(this.streets[0], sharedMaterial);
      const buildings = new THREE.Mesh(this.variants[i % BUILDING_VARIANTS], sharedMaterial);
      group.add(street, buildings);
      group.userData.street = street;
      group.userData.buildings = buildings;
      group.userData.variant = i % BUILDING_VARIANTS;
      scene.add(group);
      this.segments.push(group);
    }

    // One big flat ground plane under everything, so no sky shows through gaps.
    this.ground = new THREE.Mesh(
      new THREE.PlaneGeometry(400, 400).rotateX(-Math.PI / 2),
      new THREE.MeshLambertMaterial({ color: CONFIG.world.groundColor }),
    );
    this.ground.position.y = -0.12;
    scene.add(this.ground);

    this.reset();
  }

  reset() {
    // Line segments up from just behind the camera to far ahead.
    this.segments.forEach((seg, i) => {
      seg.position.z = road.recycleZ - L / 2 - i * L;
    });
  }

  /** Pick a block for a segment; temples never appear twice in a row. */
  shuffle(seg) {
    let v = Math.floor(this.rand() * BUILDING_VARIANTS);
    if (TEMPLE_VARIANTS.has(v) && this.lastTemple) v = (v + 1) % BUILDING_VARIANTS;
    this.lastTemple = TEMPLE_VARIANTS.has(v);
    seg.userData.variant = v;
    seg.userData.buildings.geometry = this.lodGeometry(seg);
    seg.userData.street.geometry = this.streets[this.rand() < road.crossingChance ? 1 : 0];
  }

  lodGeometry(seg) {
    const far = seg.position.z < road.lodZ;
    return (far ? this.variantsFar : this.variants)[seg.userData.variant];
  }

  update(dt, speed) {
    const move = speed * dt;
    const loopLength = road.segmentCount * L;
    for (const seg of this.segments) {
      seg.position.z += move;
      if (seg.position.z - L / 2 > road.recycleZ) {
        seg.position.z -= loopLength;
        this.shuffle(seg);
      }
      const geo = this.lodGeometry(seg);
      if (seg.userData.buildings.geometry !== geo) seg.userData.buildings.geometry = geo;
    }
  }
}
