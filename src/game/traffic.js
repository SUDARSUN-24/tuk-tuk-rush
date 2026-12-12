import * as THREE from 'three';
import { random } from '../core/rng.js';
import { CONFIG, laneX } from './config.js';
import { ball, box, tiltedBox, cylinder, wheel, blobShadow, merge, sharedMaterial } from './geometry.js';
import { Pool } from '../core/pool.js';

const T = CONFIG.traffic;
const V = CONFIG.vehicles;
const LC = CONFIG.laneChange;
const H = CONFIG.horn;
// Bangkok taxi pink and green-yellow, plus everyday car colours.
const CAR_PAINTS = ['#ff4fa3', '#9bd13f', '#e63946', '#f1f1ea', '#3a86ff', '#ffb703'];
const VAN_PAINTS = ['#f1f1ea', '#2a9d8f', '#fb8500'];
const MOTO_PAINTS = ['#e63946', '#3a86ff', '#2a2d33', '#9bd13f'];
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

/** Songthaew: a pickup truck with a roofed bed and two benches, a Thai shared taxi. */
function buildSongthaew() {
  const { width: w, length: l } = V.van;
  const blue = '#2f6fb5';
  const bedZ = 0.8;
  const bedL = 3.4;
  const parts = [
    blobShadow(w + 0.3, l + 0.4),
    box(w, 0.55, l, 0, 0.62, 0, blue),
    box(w * 0.95, 0.85, 1.5, 0, 1.3, -l / 2 + 0.85, blue), // cab
    box(w * 0.9, 0.42, 0.05, 0, 1.45, -l / 2 + 1.61, '#2f3a48'), // cab back window
    box(w, 0.1, bedL + 0.2, 0, 2.12, bedZ, '#f1f1ea'), // bed roof
    box(w * 0.5, 0.16, 0.05, 0, 2.27, bedZ + bedL / 2, '#fff6d6', 0.8), // route sign
    box(0.06, 0.45, bedL, -w / 2 + 0.03, 1.12, bedZ, blue), // bed sides
    box(0.06, 0.45, bedL, w / 2 - 0.03, 1.12, bedZ, blue),
    box(0.38, 0.1, bedL - 0.3, -w / 2 + 0.3, 1.02, bedZ, '#8a5a2b'), // benches
    box(0.38, 0.1, bedL - 0.3, w / 2 - 0.3, 1.02, bedZ, '#8a5a2b'),
    box(w * 0.8, 0.07, 0.35, 0, 0.42, l / 2 + 0.17, '#555a62'), // rear step
    ball(0.15, -0.55, 1.5, bedZ + 0.6, '#d9a77a'), // two passengers
    ball(0.16, -0.55, 1.55, bedZ + 0.62, '#1e1610'),
    box(0.36, 0.45, 0.3, -0.55, 1.2, bedZ + 0.6, '#f2c14e'),
    ball(0.15, 0.55, 1.5, bedZ - 0.5, '#e0b08a'),
    box(0.36, 0.45, 0.3, 0.55, 1.2, bedZ - 0.5, '#4fb0c6'),
  ];
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    parts.push(cylinder(0.04, 0.04, 0.9, x * (w / 2 - 0.05), 1.65, bedZ + z * (bedL / 2 - 0.05), '#d9dde2', 5));
  }
  rear(parts, w, l, 0.7);
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    parts.push(wheel(0.36, 0.26, x * (w / 2 - 0.08), 0.36, z * (l / 2 - 0.9)));
  }
  return merge(parts);
}

/** Red-and-cream Bangkok city bus. Long: it blocks its lane for a while. */
function buildBus() {
  const { width: w, length: l } = V.bus;
  const cream = '#f3e9d2';
  const parts = [
    blobShadow(w + 0.3, l + 0.4),
    box(w, 1.1, l, 0, 0.9, 0, '#c8102e'),
    box(w * 1.01, 0.12, l * 0.98, 0, 1.2, 0, cream),
    box(w * 0.98, 0.9, l * 0.97, 0, 1.9, 0, '#2f3a48', 0.25), // windows, faintly lit at night
    box(w, 0.6, l, 0, 2.65, 0, cream),
    box(w * 0.8, 0.7, 0.05, 0, 1.9, l / 2 + 0.01, '#2f3a48'),
    box(0.9, 0.3, 0.05, 0, 2.6, l / 2 + 0.02, '#ffb020', 1.0), // route number
    box(1.2, 0.25, 0.6, 0, 3.05, 1.5, '#d9dde2'), // roof AC unit
  ];
  rear(parts, w, l, 0.75);
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    parts.push(wheel(0.45, 0.3, x * (w / 2 - 0.1), 0.45, z * (l / 2 - 1.6)));
  }
  return merge(parts);
}

/** Motorbike taxi (win motosai): the rider wears the orange vest, helmet on. */
function buildMoto(paint) {
  const parts = [
    blobShadow(0.9, 2.1),
    wheel(0.3, 0.12, 0, 0.3, -0.7),
    wheel(0.3, 0.12, 0, 0.3, 0.7),
    box(0.3, 0.32, 1.3, 0, 0.62, 0, '#2a2d33'),
    box(0.42, 0.26, 0.75, 0, 0.72, 0.2, paint),
    box(0.3, 0.1, 0.7, 0, 0.9, 0.25, '#151515'), // seat
    tiltedBox(0.14, 0.55, 0.14, 0, 0.85, -0.62, 0.35, 0, 0, '#2a2d33'), // front fork
    box(0.66, 0.05, 0.05, 0, 1.13, -0.58, '#333'), // handlebar
    box(0.16, 0.08, 0.04, 0, 0.82, 0.66, '#ff2424', 1.2), // tail light
    box(0.42, 0.25, 0.55, 0, 1.0, 0.12, '#24324a'), // legs
    box(0.46, 0.55, 0.32, 0, 1.32, 0.1, '#ff7a1a'), // orange vest
    box(0.22, 0.16, 0.02, 0, 1.38, 0.27, '#f5f5f0'), // vest number
    tiltedBox(0.1, 0.1, 0.5, -0.24, 1.3, -0.25, 0.5, 0, 0, '#ff7a1a'),
    tiltedBox(0.1, 0.1, 0.5, 0.24, 1.3, -0.25, 0.5, 0, 0, '#ff7a1a'),
    ball(0.13, 0, 1.72, 0.08, '#d9a77a'),
    ball(0.17, 0, 1.77, 0.1, paint === '#2a2d33' ? '#e8e8e8' : '#2a2d33'), // helmet
  ];
  return merge(parts);
}

/**
 * Car-carrier truck with its loading ramp down at the back: drive straight up it and you
 * launch over the traffic ahead. Yellow-black chevrons and glowing arrows say "jump here".
 */
function buildRampTruck() {
  const { width: w, length: l } = V.ramp;
  const parts = [
    blobShadow(w + 0.3, l + 0.4),
    box(w * 0.9, 1.3, 1.8, 0, 1.05, -l / 2 + 0.9, '#f1f1ea'), // cab
    box(w * 0.85, 0.45, 0.05, 0, 1.4, -l / 2 + 1.81, '#2f3a48'),
    box(w, 0.25, l - 1.8, 0, 0.55, 0.9, '#3d4450'), // chassis
    box(w, 0.12, l - 4.2, 0, 1.45, -0.3, '#8a8f98'), // upper deck
    box(0.08, 0.5, l - 1.9, -w / 2 + 0.04, 1.2, 0.9, '#c8102e'), // side rails
    box(0.08, 0.5, l - 1.9, w / 2 - 0.04, 1.2, 0.9, '#c8102e'),
  ];
  // The ramp: from the road at the very back up to the deck.
  const rampLen = 2.6;
  const rise = 1.4;
  const angle = Math.atan2(rise, rampLen);
  parts.push(tiltedBox(w * 0.9, 0.1, Math.hypot(rampLen, rise), 0, rise / 2 + 0.05, l / 2 - rampLen / 2, angle, 0, 0, '#3a3a3a'));
  for (let k = 0; k < 4; k++) {
    const t = (k + 0.5) / 4;
    const z = l / 2 - rampLen * t;
    const y = 0.12 + rise * t;
    // chevrons pointing forward (up the ramp), glowing
    parts.push(tiltedBox(0.55, 0.03, 0.14, -0.25, y, z, angle, 0.6, 0, '#ffcf2e', 0.9));
    parts.push(tiltedBox(0.55, 0.03, 0.14, 0.25, y, z, angle, -0.6, 0, '#ffcf2e', 0.9));
  }
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 0.2], [1, 0.2]]) {
    parts.push(wheel(0.42, 0.3, x * (w / 2 - 0.1), 0.42, z * (l / 2 - 1.2)));
  }
  // tail lights on the ramp's edges
  for (const s of [-1, 1]) parts.push(box(0.3, 0.14, 0.06, s * (w / 2 - 0.25), 0.3, l / 2 - 0.05, '#ff2424', 1.2));
  return merge(parts);
}

/** Thai police car: white with a dark-blue stripe; the light bar is two child meshes that flash. */
export function buildPolice() {
  const { width: w, length: l, height: h } = V.car;
  const parts = [
    blobShadow(w + 0.3, l + 0.4),
    box(w, 0.6, l, 0, 0.55, 0, '#f4f4f0'),
    box(w * 1.01, 0.18, l * 0.98, 0, 0.6, 0, '#1b2a6b'),
    box(w * 0.86, 0.5, l * 0.5, 0, 1.1, l * 0.06, '#2f3a48'),
    box(w * 0.88, 0.08, l * 0.46, 0, h, l * 0.06, '#f4f4f0'),
    box(0.9, 0.06, 0.3, 0, h + 0.07, l * 0.06, '#2a2d33'), // light-bar base
  ];
  rear(parts, w, l, 0.65);
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    parts.push(wheel(0.32, 0.24, x * (w / 2 - 0.08), 0.32, z * (l / 2 - 0.75)));
  }
  return merge(parts);
}

const smoothstep = (t) => t * t * (3 - 2 * t);

export class Traffic {
  constructor(scene) {
    this.geos = {
      car: CAR_PAINTS.map(buildCar),
      van: [...VAN_PAINTS.map(buildVan), buildSongthaew(), buildSongthaew()],
      bus: [buildBus()],
      moto: MOTO_PAINTS.map(buildMoto),
      ramp: [buildRampTruck()],
      police: [buildPolice()],
    };
    const lightGeo = new THREE.BoxGeometry(0.4, 0.16, 0.26);
    this.redMat = new THREE.MeshBasicMaterial({ color: '#ff2340' });
    this.blueMat = new THREE.MeshBasicMaterial({ color: '#2f6bff' });
    // Blinkers: two small orange boxes per vehicle, only visible while signalling,
    // so they cost a draw call only while they flash.
    const blinkGeo = new THREE.BoxGeometry(0.2, 0.14, 0.06);
    const blinkMat = new THREE.MeshBasicMaterial({ color: '#ffa51f' });
    this.pool = new Pool(
      () => {
        const mesh = new THREE.Mesh(this.geos.car[0], sharedMaterial);
        const left = new THREE.Mesh(blinkGeo, blinkMat);
        const right = new THREE.Mesh(blinkGeo, blinkMat);
        // Police light bar (only shown on police cars).
        const red = new THREE.Mesh(lightGeo, this.redMat);
        const blue = new THREE.Mesh(lightGeo, this.blueMat);
        red.position.set(-0.22, V.car.height + 0.18, V.car.length * 0.06);
        blue.position.set(0.22, V.car.height + 0.18, V.car.length * 0.06);
        mesh.add(left, right, red, blue);
        scene.add(mesh);
        return { mesh, left, right, red, blue, kind: 'car', lane: 0, z: 0, width: 0, length: 0, armed: false, scored: false, passed: false };
      },
      (car) => { car.mesh.visible = false; },
      T.prewarm,
    );
    this.blinkClock = 0;
    this.reset();
  }

  get cars() { return this.pool.active; }

  reset() {
    this.pool.releaseAll();
    this.nextRowIn = 0;
    this.lastOpen = 1;
    this.paused = false; // true while an obstacle zone waits for a gap
    this.backZ = T.spawnZ; // depth of the most recently spawned row (moves with traffic)
  }

  /** Start spawning again after an obstacle zone; the first row comes after `metres`. */
  resume(metres) {
    this.paused = false;
    this.nextRowIn = metres;
  }

  /** Fill the empty road ahead at the start of a run so the action starts in seconds, not 15. */
  prepopulate(profile, avoid) {
    for (let z = -48; z > T.spawnZ; z -= this.rowGap(profile)) this.spawnRow(z, profile, avoid);
    this.nextRowIn = this.rowGap(profile);
  }

  rowGap(profile) {
    return profile.gap * (0.9 + random() * 0.35);
  }

  /**
   * Spawn one row at depth z. Never blocks all 3 lanes. With 2 vehicles, the open lane
   * moves at most one lane from the previous row's, so there is always a path.
   * avoid(lane, z) lets the delivery system keep cars off its marker's lane.
   */
  spawnRow(z, profile, avoid) {
    this.backZ = Math.min(this.backZ, z);
    const lanesCount = CONFIG.lanes.count;
    let blocked = [];
    if (random() < profile.two) {
      const shift = Math.floor(random() * 3) - 1;
      const open = Math.max(0, Math.min(lanesCount - 1, this.lastOpen + shift));
      this.lastOpen = open;
      blocked = [0, 1, 2].filter((l) => l !== open);
    } else {
      blocked = [Math.floor(random() * lanesCount)];
      if (blocked[0] === this.lastOpen) this.lastOpen = (blocked[0] + 1 + Math.floor(random() * 2)) % lanesCount;
    }

    for (const lane of blocked) {
      if (avoid && avoid(lane, z)) continue;
      const r = random();
      let kind = 'car';
      const ramp = profile.ramp || 0;
      if (r < profile.moto) kind = 'moto';
      else if (r < profile.moto + profile.bus) kind = 'bus';
      else if (r < profile.moto + profile.bus + profile.van) kind = 'van';
      else if (r < profile.moto + profile.bus + profile.van + ramp) kind = 'ramp';
      else if (r < profile.moto + profile.bus + profile.van + ramp + (profile.police || 0)) kind = 'police';
      this.spawnCar(lane, z + (random() * 2 - 1), kind, profile);
    }
  }

  spawnCar(lane, z, kind = 'car', profile = null) {
    const dims = V[kind];
    const geos = this.geos[kind];
    const car = this.pool.acquire();
    car.mesh.geometry = geos[Math.floor(random() * geos.length)];
    car.kind = kind;
    car.lane = lane;
    car.fromLane = lane;
    car.targetLane = lane;
    car.x = laneX(lane);
    car.z = z;
    car.width = dims.width;
    car.length = dims.length;
    car.height = dims.height;
    car.red.visible = kind === 'police';
    car.blue.visible = kind === 'police';
    car.armed = false;
    car.scored = false;
    car.passed = false;
    car.state = 'cruise';
    car.flying = false;
    car.mesh.rotation.set(0, 0, 0);
    car.timer = 0;
    car.progress = 0;
    car.honked = false;
    // Lane-change plan: decided once at spawn. Motorbikes weave more and up to twice.
    const chance = profile ? (kind === 'moto' ? Math.min(1, profile.change * 2) : profile.change) : 0;
    car.changesLeft = kind === 'ramp' ? 0 : random() < chance ? (kind === 'moto' ? 2 : 1) : 0;
    car.planZ = car.changesLeft ? -115 + random() * 45 : null;
    const bx = dims.width / 2 - (kind === 'moto' ? 0.02 : 0.12);
    const by = kind === 'bus' ? 1.0 : kind === 'moto' ? 0.82 : 0.78;
    car.left.position.set(-bx, by, dims.length / 2 + 0.05);
    car.right.position.set(bx, by, dims.length / 2 + 0.05);
    car.left.visible = false;
    car.right.visible = false;
    car.mesh.position.set(car.x, 0, z);
    car.mesh.visible = true;
    return car;
  }

  // ---------------------------------------------------------------- traffic AI
  timings(car) {
    if (car.honked) return { signal: H.signal, shift: H.shift }; // a honked vehicle hurries over
    if (car.kind === 'moto') return { signal: LC.motoSignal, shift: LC.motoShift };
    if (car.kind === 'bus') return { signal: LC.signal, shift: LC.busShift };
    return { signal: LC.signal, shift: LC.shift };
  }

  /**
   * Fairness: a vehicle may only START a lane change if it is still so far ahead that
   * signal + shift + the player's reaction time all fit before it reaches the tuk-tuk.
   */
  farEnough(car, relSpeed, signal, shift) {
    return car.z < -(Math.max(relSpeed, 1) * (signal + shift + LC.reaction) + 6);
  }

  /**
   * Knock a vehicle flying (nitro smash or an amulet save). It tumbles up and away and
   * no longer counts for collisions or the AI.
   */
  launch(car, side) {
    car.flying = true;
    car.state = 'flying';
    car.vy = 7 + random() * 3;
    car.vx = side * (5 + random() * 4);
    car.vz = -(14 + random() * 6); // thrown forward, away from the tuk-tuk
    car.spin = (random() < 0.5 ? -1 : 1) * (4 + random() * 4);
    car.y = 0;
    car.left.visible = false;
    car.right.visible = false;
  }

  /** Is there room in `lane` next to `car`? Vehicles mid-shift block both of their lanes. */
  laneFree(car, lane) {
    for (const o of this.pool.active) {
      if (o === car || o.flying) continue;
      const inLane = o.lane === lane || (o.state === 'shift' && o.fromLane === lane);
      if (inLane && Math.abs(o.z - car.z) < (o.length + car.length) / 2 + LC.clearance) return false;
    }
    return true;
  }

  /** Alone in its row: then a lane change can block at most 2 lanes, never all 3. */
  aloneInRow(car) {
    for (const o of this.pool.active) {
      if (o !== car && !o.flying && Math.abs(o.z - car.z) < (o.length + car.length) / 2 + LC.clearance) return false;
    }
    return true;
  }

  /** Pick a free adjacent lane and start signalling. Returns true if it started. */
  startChange(car, avoid, signal, needAlone) {
    if (needAlone && !this.aloneInRow(car)) return false;
    const dirs = random() < 0.5 ? [-1, 1] : [1, -1];
    for (const d of dirs) {
      const lane = car.lane + d;
      if (lane < 0 || lane >= CONFIG.lanes.count) continue;
      if (!this.laneFree(car, lane) || (avoid && avoid(lane, car.z))) continue;
      car.state = 'signal';
      car.timer = signal;
      car.targetLane = lane;
      return true;
    }
    return false;
  }

  /** The nearest vehicle ahead in `lane` within `reach` metres (or null). */
  nearestAhead(lane, reach) {
    let best = null;
    for (const car of this.pool.active) {
      if (car.flying || car.lane !== lane || car.z > 0 || car.z < -reach) continue;
      if (!best || car.z > best.z) best = car;
    }
    return best;
  }

  /**
   * Horn: the nearest vehicle ahead in the player's lane pulls over, if it can do so safely
   * (far enough ahead, room next to it). Returns that vehicle, or null if nobody could move.
   */
  honk(playerLane, relSpeed, avoid, reach = H.reach) {
    // Only the nearest vehicle ahead in your lane reacts (moving one further away would not help).
    const best = this.nearestAhead(playerLane, reach);
    if (!best || best.state !== 'cruise' || best.kind === 'police') return null;
    // It leaves your lane the moment it starts to move (see think), so it only needs
    // to be far enough ahead to finish its short blink before it reaches you.
    if (best.z > -(Math.max(relSpeed, 1) * H.signal + best.length / 2 + H.minGap)) return null;
    if (!this.startChange(best, avoid, H.signal, false)) return null;
    best.honked = true;
    best.changesLeft = 0;
    best.planZ = null;
    return best;
  }

  /** One step of a vehicle's state machine: cruise -> signal -> shift -> cruise. */
  think(car, dt, relSpeed, avoid) {
    switch (car.state) {
      case 'cruise': {
        if (car.planZ === null || car.z < car.planZ) break;
        const { signal, shift } = this.timings(car);
        if (!this.farEnough(car, relSpeed, signal, shift)) { car.planZ = null; break; } // too late: forget it
        if (this.startChange(car, avoid, signal, true)) {
          car.changesLeft--;
          car.planZ = car.changesLeft > 0 ? car.z + 20 + random() * 15 : null;
        } else {
          car.planZ += 6; // blocked: look again a little later
        }
        break;
      }
      case 'signal':
        car.timer -= dt;
        if (car.timer > 0) break;
        // Re-check just before moving: something may have filled the gap meanwhile.
        if (!this.laneFree(car, car.targetLane)) { car.state = 'cruise'; car.targetLane = car.lane; break; }
        car.state = 'shift';
        car.fromLane = car.lane;
        car.lane = car.targetLane; // collision and near-miss logic now treat it as in the new lane
        car.progress = 0;
        break;
      case 'shift': {
        car.progress = Math.min(1, car.progress + dt / this.timings(car).shift);
        const p = smoothstep(car.progress);
        const dir = Math.sign(car.lane - car.fromLane);
        car.x = laneX(car.fromLane) + (laneX(car.lane) - laneX(car.fromLane)) * p;
        car.mesh.rotation.y = -dir * Math.sin(Math.PI * car.progress) * (car.kind === 'moto' ? 0.3 : 0.14);
        if (car.progress >= 1) {
          car.state = 'cruise';
          car.fromLane = car.lane;
          car.mesh.rotation.y = 0;
        }
        break;
      }
    }
    // Blinker on the side it is heading, flashing while it signals and moves.
    const signalling = car.state === 'signal' || car.state === 'shift';
    const on = signalling && this.blinkClock % 0.4 < 0.22;
    const dir = car.state === 'signal' ? car.targetLane - car.lane : car.lane - car.fromLane;
    car.left.visible = on && dir < 0;
    car.right.visible = on && dir > 0;
  }

  /** relSpeed = how fast traffic approaches the player (player speed - traffic speed). */
  update(dt, relSpeed, profile, spawning, avoid) {
    this.blinkClock += dt;
    const cars = this.pool.active;
    // Iterate backwards: release() swaps the last element into the freed slot.
    for (let i = cars.length - 1; i >= 0; i--) {
      const car = cars[i];
      car.z += relSpeed * dt;
      if (car.flying) {
        car.vy -= 22 * dt;
        car.y += car.vy * dt;
        car.x += car.vx * dt;
        car.z += car.vz * dt;
        car.mesh.position.set(car.x, car.y, car.z);
        car.mesh.rotation.x += car.spin * dt;
        car.mesh.rotation.z += car.spin * 0.7 * dt;
        if (car.y < -6 || car.z < T.spawnZ - 20) this.pool.release(car);
        continue;
      }
      if (spawning) this.think(car, dt, relSpeed, avoid);
      car.mesh.position.set(car.x, 0, car.z);
      if (car.kind === 'police') { // light bar flashes red / blue
        const phase = this.blinkClock % 0.5 < 0.25;
        car.red.visible = phase;
        car.blue.visible = !phase;
      }
      if (car.z - car.length / 2 > T.despawnZ) this.pool.release(car);
    }
    this.backZ += relSpeed * dt;
    if (!spawning || this.paused) return;
    this.nextRowIn -= relSpeed * dt;
    if (this.nextRowIn <= 0) {
      this.backZ = T.spawnZ;
      this.spawnRow(T.spawnZ, profile, avoid);
      this.nextRowIn = Math.max(this.nextRowIn + this.rowGap(profile), 1);
    }
  }
}
