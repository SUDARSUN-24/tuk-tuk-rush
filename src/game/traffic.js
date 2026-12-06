import * as THREE from 'three';
import { CONFIG, laneX } from './config.js';
import { box, wheel, blobShadow, merge, sharedMaterial } from './geometry.js';
import { Pool } from '../core/pool.js';

const T = CONFIG.traffic;
const V = CONFIG.vehicles;
// Bangkok taxi pink and green-yellow, plus everyday car colours.
const CAR_PAINTS = ['#ff4fa3', '#9bd13f', '#e63946', '#f1f1ea', '#3a86ff', '#ffb703'];
const VAN_PAINTS = ['#f1f1ea', '#2a9d8f', '#fb8500'];

const TAXI_PAINTS = new Set(['#ff4fa3', '#9bd13f']);

/** Back end shared by every vehicle: bumper, number plate, glowing tail lights. */
function rear(parts, w, l, y) {
  parts.push(box(w * 0.96, 0.16, 0.12, 0, y - 0.28, l / 2 + 0.02, '#2a2d33'));
  parts.push(box(0.42, 0.16, 0.03, 0, y - 0.08, l / 2 + 0.02, '#f4f1e8'));
  for (const s of [-1, 1]) parts.push(box(0.38, 0.17, 0.06, s * (w / 2 - 0.3), y + 0.05, l / 2 + 0.01, '#ff2424', 1.2));
}

/** Cars face -z like the player, so we see their rear (with tail lights). */
function buildCar(paint) {
  const { width: w, length: l, height: h } = V.car;
  const parts = [
    blobShadow(w + 0.3, l + 0.4),
    box(w, 0.6, l, 0, 0.55, 0, paint), // lower body
    box(w * 0.86, 0.5, l * 0.5, 0, 1.1, l * 0.06, '#2f3a48'), // glass cabin
    box(w * 0.88, 0.08, l * 0.46, 0, h, l * 0.06, paint), // roof
    box(w * 0.7, 0.06, 0.4, 0, 0.87, l / 2 - 0.2, paint), // boot lid line
  ];
  rear(parts, w, l, 0.65);
  if (TAXI_PAINTS.has(paint)) {
    // Bangkok taxi roof sign, lit at night
    parts.push(box(0.75, 0.24, 0.32, 0, h + 0.16, l * 0.06, '#fff6d6', 0.9));
    parts.push(box(0.5, 0.08, 0.02, 0, h + 0.17, l * 0.06 + 0.17, '#d6283b', 0.6));
  }
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    parts.push(wheel(0.32, 0.24, x * (w / 2 - 0.08), 0.32, z * (l / 2 - 0.75)));
  }
  return merge(parts);
}

function buildVan(paint) {
  const { width: w, length: l, height: h } = V.van;
  const parts = [
    blobShadow(w + 0.3, l + 0.4),
    box(w, h - 0.35, l, 0, 0.35 + (h - 0.35) / 2, 0, paint),
    box(w * 0.9, 0.55, 0.06, 0, h - 0.55, -l / 2 - 0.01, '#2f3a48'), // windscreen
    box(w * 0.7, 0.7, 0.06, 0, h - 0.75, l / 2 + 0.01, '#2f3a48'), // rear window
    box(w * 1.02, 0.1, l * 0.9, 0, h - 0.95, 0, '#dad6cc'), // side stripe
  ];
  rear(parts, w, l, 0.72);
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    parts.push(wheel(0.36, 0.26, x * (w / 2 - 0.08), 0.36, z * (l / 2 - 0.9)));
  }
  return merge(parts);
}

const lerp = (a, b, t) => a + (b - a) * t;

export class Traffic {
  constructor(scene) {
    this.carGeos = CAR_PAINTS.map(buildCar);
    this.vanGeos = VAN_PAINTS.map(buildVan);
    this.pool = new Pool(
      () => {
        const mesh = new THREE.Mesh(this.carGeos[0], sharedMaterial);
        scene.add(mesh);
        return { mesh, lane: 0, z: 0, width: 0, length: 0, armed: false, scored: false, passed: false };
      },
      (car) => { car.mesh.visible = false; },
      T.prewarm,
    );
    this.reset();
  }

  get cars() { return this.pool.active; }

  reset() {
    this.pool.releaseAll();
    this.nextRowIn = 0;
    this.lastOpen = 1;
  }

  /** Fill the empty road ahead at the start of a run so the action starts in seconds, not 15. */
  prepopulate(difficulty, avoid) {
    for (let z = -48; z > T.spawnZ; z -= this.rowGap(difficulty)) this.spawnRow(z, difficulty, avoid);
    this.nextRowIn = this.rowGap(difficulty);
  }

  rowGap(difficulty) {
    return lerp(T.rowGapStart, T.rowGapEnd, difficulty) * (0.9 + Math.random() * 0.35);
  }

  /**
   * Spawn one row at depth z. Never blocks all 3 lanes. With 2 cars, the open lane
   * moves at most one lane from the previous row's, so there is always a path.
   * avoid(lane, z) lets the delivery system keep cars off its marker's lane.
   */
  spawnRow(z, difficulty, avoid) {
    const lanesCount = CONFIG.lanes.count;
    const free = [];
    for (let l = 0; l < lanesCount; l++) if (!avoid || !avoid(l, z)) free.push(l);

    let blocked = [];
    if (Math.random() < lerp(T.twoCarChanceStart, T.twoCarChanceEnd, difficulty)) {
      const shift = Math.floor(Math.random() * 3) - 1;
      const open = Math.max(0, Math.min(lanesCount - 1, this.lastOpen + shift));
      this.lastOpen = open;
      blocked = [0, 1, 2].filter((l) => l !== open);
    } else {
      blocked = [Math.floor(Math.random() * lanesCount)];
      if (blocked[0] === this.lastOpen) this.lastOpen = (blocked[0] + 1 + Math.floor(Math.random() * 2)) % lanesCount;
    }

    for (const lane of blocked) {
      if (!free.includes(lane)) continue;
      this.spawnCar(lane, z + (Math.random() * 2 - 1));
    }
  }

  spawnCar(lane, z) {
    const isVan = Math.random() < T.vanChance;
    const dims = isVan ? V.van : V.car;
    const geos = isVan ? this.vanGeos : this.carGeos;
    const car = this.pool.acquire();
    car.mesh.geometry = geos[Math.floor(Math.random() * geos.length)];
    car.lane = lane;
    car.z = z;
    car.width = dims.width;
    car.length = dims.length;
    car.armed = false;
    car.scored = false;
    car.passed = false;
    car.mesh.position.set(laneX(lane), 0, z);
    car.mesh.visible = true;
  }

  /** relSpeed = how fast traffic approaches the player (player speed - traffic speed). */
  update(dt, relSpeed, difficulty, spawning, avoid) {
    const cars = this.pool.active;
    // Iterate backwards: release() swaps the last element into the freed slot.
    for (let i = cars.length - 1; i >= 0; i--) {
      const car = cars[i];
      car.z += relSpeed * dt;
      car.mesh.position.z = car.z;
      if (car.z - car.length / 2 > T.despawnZ) this.pool.release(car);
    }
    if (!spawning) return;
    this.nextRowIn -= relSpeed * dt;
    if (this.nextRowIn <= 0) {
      this.spawnRow(T.spawnZ, difficulty, avoid);
      this.nextRowIn += this.rowGap(difficulty);
    }
  }
}
