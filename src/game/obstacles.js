import * as THREE from 'three';
import { random } from '../core/rng.js';
import { CONFIG, laneX } from './config.js';
import { ball, box, cylinder, tiltedBox, blobShadow, merge, paint, sharedMaterial } from './geometry.js';
import { overlaps } from './collision.js';
import { Pool } from '../core/pool.js';

const O = CONFIG.obstacles;
const T = CONFIG.traffic;

// Hitbox sizes (x = width, z = length) and whether hitting it ends the run.
const KINDS = {
  roadworks: { width: 2.1, length: 0.8, hard: true },
  cart: { width: 1.5, length: 1.6, hard: true },
  puddle: { width: 2.2, length: 3.4, hard: false },
  dog: { width: 0.9, length: 1.2, hard: false },
  ramp: { width: 2.2, length: 2.6, hard: false }, // a launch ramp: drive over it to jump
  arch: { width: 1.6, length: 0.8, hard: false }, // Songkran water arch: drive through for coins
  crowd: { width: 0, length: 0, hard: false }, // Songkran crowd on the sidewalk (never touches you)
  elephant: { width: 3.0, length: 1.7, hard: true }, // walks across the road (sideways)
};

/** Songkran water arch over one lane: blue-and-white posts, a spray of water on top. */
function buildArch() {
  const parts = [];
  for (const s of [-1, 1]) {
    parts.push(cylinder(0.12, 0.14, 3.0, s * 1.15, 1.5, 0, '#2f8fd8', 8));
    for (let k = 0; k < 5; k++) parts.push(box(0.3, 0.12, 0.3, s * 1.15, 0.4 + k * 0.6, 0, '#f5f5f0'));
  }
  for (let k = 0; k <= 8; k++) {
    const u = (k / 8) * 2 - 1;
    parts.push(box(0.36, 0.28, 0.3, u * 1.1, 3.0 + 0.45 * (1 - u * u), 0, k % 2 ? '#f5f5f0' : '#2f8fd8'));
  }
  // falling water curtain (light, glowing a little)
  for (let k = 0; k < 7; k++) {
    parts.push(box(0.05, 2.4, 0.05, -0.9 + k * 0.3, 1.7, 0.05, '#9fd8ff', 0.5));
  }
  parts.push(box(1.0, 0.36, 0.08, 0, 3.1, 0.16, '#ff4fa3', 0.6)); // "Happy Songkran" banner
  return merge(parts);
}

/** Songkran crowd on the sidewalk: four people in flowery shirts with water guns and bowls. */
function buildCrowd() {
  const shirts = ['#ff8fb8', '#2ec4b6', '#ffcf2e', '#8e6bbf'];
  const parts = [];
  shirts.forEach((c, i) => {
    const x = (i - 1.5) * 0.55;
    const z = (i % 2) * 0.5;
    parts.push(box(0.36, 0.5, 0.26, x, 0.95, z, '#2a3550')); // legs
    parts.push(box(0.42, 0.5, 0.3, x, 1.45, z, c));
    parts.push(ball(0.15, x, 1.86, z, '#d9a77a'));
    parts.push(ball(0.16, x, 1.92, z + 0.04, '#1e1610'));
    if (i % 2) parts.push(box(0.5, 0.1, 0.1, x + 0.2, 1.5, z - 0.3, '#ff3df0', 0.4)); // water gun
    else parts.push(cylinder(0.2, 0.14, 0.14, x, 1.3, z - 0.28, '#d9dde2', 8)); // silver bowl
  });
  return merge(parts);
}

/** Elephant with a mahout and a red-and-gold blanket; walks along x (across the road). */
function buildElephant() {
  const grey = '#a4a4ac'; // light enough to read against the dark road
  const dark = '#83838b';
  const parts = [
    blobShadow(3.4, 2.0),
    box(2.4, 1.6, 1.5, 0, 2.0, 0, grey), // body, long side across the road
    box(1.1, 1.2, 1.2, 1.55, 2.3, 0, grey), // head (faces +x)
    box(0.12, 1.0, 0.9, 1.4, 2.4, 0.75, dark), // ears
    box(0.12, 1.0, 0.9, 1.4, 2.4, -0.75, dark),
    tiltedBox(0.35, 1.5, 0.35, 2.15, 1.4, 0, 0, 0, 0.25, grey), // trunk
    box(0.5, 0.08, 0.08, 2.0, 1.9, 0.35, '#f5f1e6'), // tusks
    box(0.5, 0.08, 0.08, 2.0, 1.9, -0.35, '#f5f1e6'),
    // Ceremonial blanket, red with gold borders, hanging down both sides; glows a little at night.
    box(1.6, 0.12, 1.62, -0.1, 2.86, 0, '#d42030', 0.25),
    box(1.6, 0.9, 0.06, -0.1, 2.4, 0.79, '#d42030', 0.25),
    box(1.6, 0.9, 0.06, -0.1, 2.4, -0.79, '#d42030', 0.25),
    box(1.64, 0.1, 0.08, -0.1, 1.95, 0.8, '#ffd75e', 0.6),
    box(1.64, 0.1, 0.08, -0.1, 1.95, -0.8, '#ffd75e', 0.6),
    box(0.9, 0.5, 0.06, 1.62, 2.65, 0.62, '#ffd75e', 0.5), // gold headdress on the forehead
    box(0.9, 0.5, 0.06, 1.62, 2.65, -0.62, '#ffd75e', 0.5),
    // mahout
    box(0.34, 0.45, 0.28, 0.5, 3.2, 0, '#2f6fb5'),
    ball(0.14, 0.5, 3.56, 0, '#c99a6b'),
    box(0.3, 0.08, 0.3, 0.5, 3.68, 0, '#e3b23c'), // headcloth
    tiltedBox(0.25, 0.25, 0.4, -1.3, 2.4, 0, 0, 0, -0.6, dark), // tail
  ];
  for (const [x, z] of [[-0.8, -0.5], [-0.8, 0.5], [0.8, -0.5], [0.8, 0.5]]) {
    parts.push(box(0.45, 1.3, 0.45, x, 0.65, z, dark));
  }
  return merge(parts);
}

/** Plywood launch ramp with yellow-black chevrons. */
function buildRamp() {
  const len = 2.6;
  const rise = 1.0;
  const angle = Math.atan2(rise, len);
  const parts = [
    blobShadow(2.4, 2.8),
    tiltedBox(2.2, 0.1, Math.hypot(len, rise), 0, rise / 2, 0, angle, 0, 0, '#c8a46a'),
    box(2.2, rise, 0.1, 0, rise / 2, -len / 2, '#a07f4c'), // back wall
    box(0.08, rise, 0.08, -1.05, rise / 2, -len / 2 + 0.1, '#5a4630'),
    box(0.08, rise, 0.08, 1.05, rise / 2, -len / 2 + 0.1, '#5a4630'),
  ];
  for (let k = 0; k < 3; k++) {
    const t = (k + 0.5) / 3;
    const z = len / 2 - len * t;
    const y = 0.08 + rise * t;
    parts.push(tiltedBox(0.6, 0.03, 0.16, -0.27, y, z, angle, 0.6, 0, '#ffcf2e', 0.9));
    parts.push(tiltedBox(0.6, 0.03, 0.16, 0.27, y, z, angle, -0.6, 0, '#ffcf2e', 0.9));
  }
  return merge(parts);
}

/** Orange-and-white barrier between two cones, with a blinking-amber lamp. */
function buildRoadworks() {
  const parts = [blobShadow(2.4, 1.0)];
  for (let k = 0; k < 6; k++) {
    parts.push(box(0.33, 0.28, 0.12, -0.83 + k * 0.333, 0.75, 0, k % 2 ? '#f5f5f0' : '#ff6a13'));
  }
  for (const s of [-1, 1]) {
    parts.push(box(0.08, 0.75, 0.08, s * 0.8, 0.4, 0, '#2a2d33'));
    parts.push(box(0.5, 0.06, 0.4, s * 0.8, 0.03, 0, '#2a2d33'));
    // cones either side
    parts.push(cylinder(0.04, 0.2, 0.6, s * 1.15, 0.3, 0.35, '#ff6a13', 8));
    parts.push(cylinder(0.11, 0.15, 0.1, s * 1.15, 0.33, 0.35, '#f5f5f0', 8));
  }
  // Tall arrow board: readable from far away, and it glows at night.
  parts.push(box(0.08, 0.7, 0.08, 0, 1.2, 0.05, '#2a2d33'));
  parts.push(box(1.3, 0.6, 0.06, 0, 1.75, 0.05, '#ffb020', 0.7));
  for (const x of [-0.35, 0, 0.35]) {
    parts.push(tiltedBox(0.08, 0.3, 0.02, x - 0.06, 1.82, 0.09, 0, 0, 0.6, '#1d1d22'));
    parts.push(tiltedBox(0.08, 0.3, 0.02, x - 0.06, 1.66, 0.09, 0, 0, -0.6, '#1d1d22'));
  }
  parts.push(box(0.16, 0.12, 0.12, -0.8, 0.98, 0, '#ffb020', 1.5)); // amber lamp
  parts.push(box(0.16, 0.12, 0.12, 0.8, 0.98, 0, '#ffb020', 1.5));
  return merge(parts);
}

/** Rot khen: a street-food push cart with a glass case, a striped umbrella and its vendor. */
function buildCart() {
  const parts = [
    blobShadow(1.7, 1.9),
    box(1.1, 0.12, 1.5, 0, 0.75, 0, '#8a5a2b'), // deck
    box(1.0, 0.45, 1.3, 0, 0.5, 0, '#c0392b'), // cabinet
    box(0.9, 0.45, 1.2, 0, 1.03, 0, '#bfe3f5'), // glass case
    box(0.92, 0.05, 1.22, 0, 1.27, 0, '#d9dde2'),
    box(0.5, 0.12, 0.5, 0.1, 0.89, 0.2, '#ffcf2e', 0.3), // food in the case (lit at night)
    box(0.3, 0.1, 0.4, -0.25, 0.87, -0.3, '#e8743b', 0.3),
    cylinder(0.25, 0.25, 0.08, 0, 0, 0, '#24262b', 10).rotateZ(Math.PI / 2).translate(-0.55, 0.25, -0.5), // wheel
    cylinder(0.03, 0.03, 1.5, 0.4, 1.95, 0.3, '#d9dde2', 5), // umbrella pole
    // Vendor standing at the back of the cart
    box(0.36, 0.5, 0.26, 0, 1.0, 0.95, '#4fb0c6'),
    box(0.34, 0.5, 0.24, 0, 0.5, 0.95, '#24324a'),
    ball(0.14, 0, 1.42, 0.95, '#d9a77a'),
    ball(0.15, 0, 1.47, 0.98, '#1e1610'),
  ];
  // Striped umbrella: a low cone in 6 alternating slices
  for (let k = 0; k < 6; k++) {
    const g = new THREE.CylinderGeometry(0.02, 1.05, 0.38, 6, 1, true, (k * Math.PI) / 3, Math.PI / 3);
    g.translate(0.4, 2.7, 0.3);
    parts.push(paint(g, k % 2 ? '#f5f5f0' : '#2bb673'));
  }
  return merge(parts);
}

/** A flood puddle: dark water with lighter ripples; it shines a little at night. */
function buildPuddle() {
  return merge([
    box(2.2, 0.02, 3.4, 0, 0.025, 0, '#3e6c8a', 0.25),
    box(1.6, 0.02, 2.6, 0.1, 0.03, 0.1, '#4d82a3', 0.3),
    box(0.6, 0.02, 0.08, -0.3, 0.04, -0.6, '#a9d3ea', 0.5),
    box(0.8, 0.02, 0.08, 0.3, 0.04, 0.5, '#a9d3ea', 0.5),
    box(0.4, 0.02, 0.08, 0.5, 0.04, -1.1, '#a9d3ea', 0.5),
  ]);
}

/** A soi dog asleep across the lane (body along x, so it reads from behind). */
function buildDog() {
  const fur = '#c99a5b';
  return merge([
    blobShadow(1.2, 0.7),
    box(0.85, 0.3, 0.4, 0, 0.18, 0, fur),
    box(0.3, 0.25, 0.3, -0.52, 0.22, 0.02, fur), // head
    box(0.14, 0.1, 0.16, -0.7, 0.18, 0.02, '#a87c45'), // snout
    tiltedBox(0.08, 0.14, 0.06, -0.5, 0.38, -0.1, 0, 0, 0.3, '#8a6236'), // ears
    tiltedBox(0.08, 0.14, 0.06, -0.5, 0.38, 0.12, 0, 0, 0.3, '#8a6236'),
    tiltedBox(0.35, 0.07, 0.07, 0.55, 0.12, 0.1, 0, 0.6, 0, fur), // tail
    box(0.7, 0.08, 0.2, 0, 0.05, 0.22, '#a87c45'), // legs tucked in
  ]);
}

export class Obstacles {
  constructor(scene) {
    this.geos = {
      roadworks: buildRoadworks(), cart: buildCart(), puddle: buildPuddle(), dog: buildDog(), ramp: buildRamp(),
      arch: buildArch(), crowd: buildCrowd(), elephant: buildElephant(),
    };
    this.pool = new Pool(
      () => {
        const mesh = new THREE.Mesh(this.geos.roadworks, sharedMaterial);
        scene.add(mesh);
        return { mesh, kind: 'roadworks', lane: 0, x: 0, z: 0, width: 0, length: 0, hard: true, hit: false, passed: false, fleeing: false, fleeDir: 1, t: 0 };
      },
      (o) => { o.mesh.visible = false; },
      12,
    );
    this.events = [];
    this.reset();
  }

  get items() { return this.pool.active; }

  reset() {
    this.pool.releaseAll();
    this.state = 'idle';
    this.untilZone = O.firstZoneAt;
    this.lastOpen = 1;
    this.theme = null;
  }

  /** True while a zone is being set up or obstacles are still ahead: no new delivery markers there. */
  laneBlockedNear(lane, z, margin = 10) {
    for (const o of this.pool.active) {
      if (o.kind === 'elephant' && Math.abs(o.z - z) < margin) return true; // it walks into every lane
      if (o.lane === lane && !o.fleeing && Math.abs(o.z - z) < margin) return true;
    }
    return false;
  }

  spawn(kind, lane, z) {
    const k = KINDS[kind];
    const o = this.pool.acquire();
    o.kind = kind;
    o.mesh.geometry = this.geos[kind];
    o.lane = lane;
    o.x = laneX(lane) + (kind === 'dog' ? (random() - 0.5) * 0.8 : 0);
    o.z = z;
    o.width = k.width;
    o.length = k.length;
    o.hard = k.hard;
    o.hit = false;
    o.passed = false;
    o.fleeing = false;
    o.flying = false;
    o.t = 0;
    o.mesh.position.set(o.x, 0, z);
    o.mesh.rotation.set(0, kind === 'dog' ? (random() < 0.5 ? 0 : Math.PI) : 0, 0);
    o.mesh.visible = true;
    o.splashed = false;
    return o;
  }

  /** Songkran: arches in 1-2 lanes plus a crowd on each sidewalk. */
  spawnSongkranRow() {
    const lanes = CONFIG.lanes.count;
    const a = Math.floor(random() * lanes);
    this.spawn('arch', a, T.spawnZ);
    if (random() < 0.5) this.spawn('arch', (a + 1 + Math.floor(random() * 2)) % lanes, T.spawnZ);
    const edge = (CONFIG.lanes.count * CONFIG.lanes.width) / 2 + 1.3;
    for (const s of [-1, 1]) {
      const c = this.spawn('crowd', 1, T.spawnZ - 4);
      c.x = s * edge;
      c.lane = -1; // not in any lane
      c.mesh.position.x = c.x;
      c.mesh.rotation.y = s > 0 ? -Math.PI / 2 : Math.PI / 2; // facing the road
    }
  }

  /** The elephant enters from one sidewalk and walks across. */
  spawnElephant() {
    const dir = random() < 0.5 ? -1 : 1;
    const o = this.spawn('elephant', dir > 0 ? 0 : 2, T.spawnZ);
    o.walkDir = dir;
    o.x = -dir * 6.5;
    o.mesh.position.x = o.x;
    o.mesh.rotation.y = dir > 0 ? 0 : Math.PI; // its head (+x) points where it walks
  }

  /** Elephants anywhere ahead within reach (horns do nothing to them). */
  elephantAhead(reach) {
    return this.pool.active.some((o) => o.kind === 'elephant' && o.z < 0 && o.z > -reach);
  }

  /** One row of a zone: 1 or 2 lanes, never 3; the open lane moves at most one lane per row. */
  spawnRow(mix) {
    const lanes = CONFIG.lanes.count;
    let blocked;
    if (random() < O.twoChance) {
      const open = Math.max(0, Math.min(lanes - 1, this.lastOpen + Math.floor(random() * 3) - 1));
      this.lastOpen = open;
      blocked = [0, 1, 2].filter((l) => l !== open);
    } else {
      blocked = [Math.floor(random() * lanes)];
      if (blocked[0] === this.lastOpen) this.lastOpen = (blocked[0] + 1 + Math.floor(random() * 2)) % lanes;
    }
    for (const lane of blocked) this.spawn(pick(mix), lane, T.spawnZ);
  }

  /** Smashed on nitro (or by an amulet save): it tumbles away. Dogs are never hit: they flee. */
  launch(o, side) {
    if (o.kind === 'dog') { this.flee(o); return; }
    o.flying = true;
    o.vy = 6 + random() * 3;
    o.vx = side * (4 + random() * 3);
    o.vz = -12;
    o.spin = 6;
  }

  /** Horn: every sleeping dog within reach wakes and trots off the road. Returns how many. */
  honk() {
    let n = 0;
    for (const o of this.pool.active) {
      if (o.kind === 'dog' && !o.fleeing && !o.hit && o.z > -O.dog.reach && o.z < 1) {
        this.flee(o);
        n++;
      }
    }
    return n;
  }

  flee(o) {
    o.fleeing = true;
    o.t = 0;
    o.fleeDir = o.x <= 0 ? -1 : 1; // nearest sidewalk
    o.mesh.rotation.y = o.fleeDir > 0 ? Math.PI : 0; // head (at -x) points where it runs
  }

  /**
   * worldSpeed moves obstacles (they stand on the road). spawning = false outside play.
   * Returns this frame's events: zoneStart, hit (kind), passed.
   */
  update(dt, worldSpeed, traffic, district, player, spawning) {
    const ev = this.events;
    ev.length = 0;
    const items = this.pool.active;
    for (let i = items.length - 1; i >= 0; i--) {
      const o = items[i];
      o.z += worldSpeed * dt;
      if (o.flying) {
        o.vy -= 22 * dt;
        o.x += o.vx * dt;
        o.z += o.vz * dt;
        o.mesh.position.y += o.vy * dt;
        o.mesh.rotation.x += o.spin * dt;
        o.mesh.position.x = o.x;
        o.mesh.position.z = o.z;
        if (o.mesh.position.y < -6) this.pool.release(o);
        continue;
      }
      if (o.kind === 'elephant') {
        o.t += dt;
        o.x += o.walkDir * CONFIG.events.elephant.speed * dt;
        o.lane = Math.max(0, Math.min(2, Math.round(o.x / CONFIG.lanes.width) + 1));
        o.mesh.position.y = Math.abs(Math.sin(o.t * 3)) * 0.06; // heavy steps
        o.mesh.rotation.z = Math.sin(o.t * 3) * 0.02;
      }
      if (o.fleeing) {
        o.t += dt;
        o.x += o.fleeDir * 5 * dt;
        o.mesh.position.y = Math.abs(Math.sin(o.t * 16)) * 0.18;
      }
      o.mesh.position.x = o.x;
      o.mesh.position.z = o.z;
      // Flying over it: no contact (landing on it is checked once the tuk-tuk is low again).
      if (o.kind === 'crowd') {
        // Songkran crowd: as you pass, they let you have it.
        if (spawning && !o.splashed && o.z > -3) {
          o.splashed = true;
          ev.push({ type: 'crowdSplash', obstacle: o });
        }
      } else if (spawning && !o.hit && !o.passed && !o.fleeing && player.air < (o.kind === 'ramp' ? 0.3 : o.kind === 'elephant' ? 3 : 0.9)) {
        if (overlaps(player.x, 0, player.width, player.length, o.x, o.z, o.width, o.length)) {
          o.hit = true;
          ev.push({ type: 'hit', obstacle: o });
          if (o.kind === 'dog') this.flee(o);
        } else if (o.z - o.length / 2 > player.length / 2) {
          o.passed = true;
          ev.push({ type: 'passed', obstacle: o });
        }
      }
      if (o.z - o.length / 2 > T.despawnZ || Math.abs(o.x) > 14) this.pool.release(o);
    }
    if (!spawning) return ev;

    switch (this.state) {
      case 'idle':
        this.untilZone -= worldSpeed * dt;
        if (this.untilZone <= 0 && district.zones?.length) {
          this.state = 'clearing';
          this.theme = district.zones[Math.floor(random() * district.zones.length)];
          this.rowsLeft = district.zoneRows || 4;
          traffic.paused = true; // stop new traffic so a gap opens behind the last car
        }
        break;
      case 'clearing': {
        // An obstacle gains (world - traffic speed) on the cars ahead of it. Wait until the
        // last car is far enough ahead that the obstacle passes the player before catching it.
        const gain = CONFIG.traffic.speed * (-T.spawnZ + 15) / Math.max(worldSpeed, 1);
        if (traffic.backZ - T.spawnZ >= gain + 10) {
          this.state = 'zone';
          this.untilRow = 0;
          ev.push({ type: 'zoneStart', theme: this.theme });
          if (CONFIG.zones[this.theme].rows) this.rowsLeft = CONFIG.zones[this.theme].rows;
        }
        break;
      }
      case 'zone':
        this.untilRow -= worldSpeed * dt;
        if (this.untilRow <= 0) {
          if (this.theme === 'songkran') this.spawnSongkranRow();
          else if (this.theme === 'elephant') this.spawnElephant();
          else this.spawnRow(CONFIG.zones[this.theme].mix);
          this.rowsLeft--;
          this.untilRow = Math.max(O.rowSpacing, worldSpeed * 0.9);
          if (this.rowsLeft <= 0) {
            this.state = 'idle';
            this.untilZone = O.every[0] + random() * (O.every[1] - O.every[0]);
            traffic.resume(12); // new cars start behind the last row: slower, they never catch it
          }
        }
        break;
    }
    return ev;
  }
}

function pick(mix) {
  let r = random() * Object.values(mix).reduce((a, b) => a + b, 0);
  for (const [k, w] of Object.entries(mix)) {
    r -= w;
    if (r <= 0) return k;
  }
  return Object.keys(mix)[0];
}
