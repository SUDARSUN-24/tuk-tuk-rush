import * as THREE from 'three';
import { random } from '../core/rng.js';
import { CONFIG, laneX } from './config.js';
import { box, cylinder, merge, sharedMaterial } from './geometry.js';

const P = CONFIG.pickups;
const T = CONFIG.traffic;
const MAX_COINS = 48;
const dummy = new THREE.Object3D();

/**
 * Coins and power-ups floating above the lanes.
 *
 * They move with TRAFFIC (relSpeed), not with the road. Floating things don't show the
 * difference, and it means they keep their place among the cars: a pickup can never pass
 * through a car. They are placed only in lanes that are free around them, cars spawning
 * later avoid them (Pickups.blocks), and a car that changes lane onto them scoops them up.
 *
 * Coins are one InstancedMesh (one draw call for all of them).
 */
function coinGeometry() {
  // Standing disc facing the camera, with a raised rim; glows a little at night.
  const g = merge([
    cylinder(0.34, 0.34, 0.08, 0, 0, 0, '#ffcf2e', 14, 0.5),
    cylinder(0.24, 0.24, 0.1, 0, 0, 0, '#ffe27a', 14, 0.6),
  ]);
  g.rotateX(Math.PI / 2);
  return g;
}

/** Krating Daeng: a gold can with a red band (the original Thai energy drink). */
function canGeometry() {
  return merge([
    cylinder(0.24, 0.24, 0.62, 0, 0, 0, '#e8b923', 12, 0.5),
    cylinder(0.245, 0.245, 0.2, 0, 0.02, 0, '#d42030', 12, 0.5),
    cylinder(0.18, 0.2, 0.06, 0, 0.34, 0, '#c9ccd1', 12, 0.3),
    box(0.08, 0.1, 0.02, -0.07, 0.03, 0.245, '#ffd75e', 0.8), // two charging "bulls"
    box(0.08, 0.1, 0.02, 0.07, 0.03, 0.245, '#ffd75e', 0.8),
  ]);
}

/** Phra khrueang: a small gold-framed amulet on a red cord. */
function amuletGeometry() {
  return merge([
    box(0.5, 0.66, 0.08, 0, 0, 0, '#e3b23c', 0.5),
    box(0.38, 0.52, 0.1, 0, -0.02, 0, '#6b4a2b', 0.2),
    box(0.16, 0.3, 0.12, 0, -0.06, 0, '#e3b23c', 0.6), // seated figure, simplified
    box(0.24, 0.08, 0.12, 0, -0.2, 0, '#e3b23c', 0.6),
    box(0.04, 0.3, 0.04, -0.12, 0.45, 0, '#d42030'),
    box(0.04, 0.3, 0.04, 0.12, 0.45, 0, '#d42030'),
    box(0.28, 0.04, 0.04, 0, 0.6, 0, '#d42030'),
  ]);
}

function magnetGeometry() {
  return merge([
    box(0.16, 0.5, 0.16, -0.22, 0.05, 0, '#d42030', 0.4),
    box(0.16, 0.5, 0.16, 0.22, 0.05, 0, '#d42030', 0.4),
    box(0.6, 0.16, 0.16, 0, 0.32, 0, '#d42030', 0.4),
    box(0.17, 0.14, 0.17, -0.22, -0.26, 0, '#d9dde2', 0.6),
    box(0.17, 0.14, 0.17, 0.22, -0.26, 0, '#d9dde2', 0.6),
  ]);
}

/** x2: two big coins side by side. */
function doubleGeometry() {
  const a = coinGeometry().translate(-0.2, 0, 0);
  const b = coinGeometry().translate(0.2, 0.1, 0.05);
  return merge([a, b]).scale(1.15, 1.15, 1.15);
}

export class Pickups {
  constructor(scene) {
    this.coinMesh = new THREE.InstancedMesh(coinGeometry(), sharedMaterial, MAX_COINS);
    this.coinMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.coinMesh.frustumCulled = false;
    this.coinMesh.count = 0;
    scene.add(this.coinMesh);
    this.coins = []; // { lane, x, y, z, pulled }

    this.powerGeos = { boost: canGeometry(), shield: amuletGeometry(), magnet: magnetGeometry(), double: doubleGeometry() };
    this.power = new THREE.Mesh(this.powerGeos.boost, sharedMaterial);
    // A soft additive halo so a power-up stands out from coins and the street.
    const halo = new THREE.Mesh(
      new THREE.RingGeometry(0.55, 0.85, 24),
      new THREE.MeshBasicMaterial({ color: '#fff2b0', transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }),
    );
    this.power.add(halo);
    this.halo = halo;
    this.power.visible = false;
    scene.add(this.power);
    this.powerItem = null; // { kind, lane, x, z }
    // Loy Krathong lanterns to catch (glowing, floating a bit higher than coins).
    this.lanternMesh = new THREE.InstancedMesh(
      merge([box(0.55, 0.7, 0.55, 0, 0, 0, '#ffb347', 1.6), box(0.36, 0.1, 0.36, 0, -0.4, 0, '#ffe08a', 2.2)]),
      sharedMaterial, 8,
    );
    this.lanternMesh.frustumCulled = false;
    this.lanternMesh.count = 0;
    scene.add(this.lanternMesh);
    this.lanterns = [];
    this.lanternMode = false;
    this.events = [];
    this.reset();
  }

  reset() {
    this.coins.length = 0;
    this.coinMesh.count = 0;
    this.powerItem = null;
    this.power.visible = false;
    this.lanterns.length = 0;
    this.lanternMesh.count = 0;
    this.lanternMode = false;
    this.untilLantern = 0;
    this.untilTrail = P.firstTrailAt;
    this.untilPower = P.powerEvery[0] + random() * (P.powerEvery[1] - P.powerEvery[0]);
  }

  /** Used by Traffic.spawnRow: true = keep cars out of this lane at depth z. */
  blocks(lane, z) {
    for (const c of this.coins) if (c.lane === lane && Math.abs(c.z - z) < 4) return true;
    const p = this.powerItem;
    if (p && p.lane === lane && Math.abs(p.z - z) < 5) return true;
    for (const l of this.lanterns) if (l.lane === lane && Math.abs(l.z - z) < 4) return true;
    return false;
  }

  /** A lane is free for a pickup span [zFar, zNear] if no car is within reach of it. */
  laneFree(traffic, lane, zFar, zNear) {
    for (const car of traffic.cars) {
      const inLane = car.lane === lane || (car.state === 'shift' && car.fromLane === lane);
      if (!inLane || car.flying) continue;
      if (car.z + car.length / 2 + 3 > zFar && car.z - car.length / 2 - 3 < zNear) return false;
    }
    return true;
  }

  spawnTrail(traffic) {
    const n = P.trailCoins[0] + Math.floor(random() * (P.trailCoins[1] - P.trailCoins[0] + 1));
    const zNear = T.spawnZ - 2;
    const zFar = zNear - (n - 1) * P.coinSpacing;
    const start = Math.floor(random() * CONFIG.lanes.count);
    for (let i = 0; i < CONFIG.lanes.count; i++) {
      const lane = (start + i) % CONFIG.lanes.count;
      if (!this.laneFree(traffic, lane, zFar, zNear)) continue;
      for (let k = 0; k < n && this.coins.length < MAX_COINS; k++) {
        this.coins.push({ lane, x: laneX(lane), y: 1.0, z: zNear - k * P.coinSpacing, pulled: false });
      }
      traffic.backZ = Math.min(traffic.backZ, zFar); // obstacle zones wait for pickups too
      return true;
    }
    return false;
  }

  spawnPower(traffic) {
    const z = T.spawnZ - 3;
    const start = Math.floor(random() * CONFIG.lanes.count);
    for (let i = 0; i < CONFIG.lanes.count; i++) {
      const lane = (start + i) % CONFIG.lanes.count;
      if (!this.laneFree(traffic, lane, z - 2, z + 2)) continue;
      const kind = pick(P.powerMix);
      this.powerItem = { kind, lane, x: laneX(lane), z };
      this.power.geometry = this.powerGeos[kind];
      this.power.visible = true;
      traffic.backZ = Math.min(traffic.backZ, z - 2);
      return true;
    }
    return false;
  }

  /**
   * relSpeed moves pickups (with traffic). worldSpeed counts the distance for spawning.
   * magnet: true pulls coins in from every lane. Returns events: coin, power.
   */
  update(dt, time, relSpeed, worldSpeed, traffic, player, { spawning = true, magnet = false } = {}) {
    const ev = this.events;
    ev.length = 0;

    if (spawning && !traffic.paused) {
      this.untilTrail -= worldSpeed * dt;
      if (this.untilTrail <= 0) {
        this.untilTrail = this.spawnTrail(traffic) ? P.trailEvery[0] + random() * (P.trailEvery[1] - P.trailEvery[0]) : 10;
      }
      this.untilPower -= worldSpeed * dt;
      if (this.untilPower <= 0 && !this.powerItem) {
        this.untilPower = this.spawnPower(traffic) ? P.powerEvery[0] + random() * (P.powerEvery[1] - P.powerEvery[0]) : 10;
      }
    }

    if (spawning && !traffic.paused && this.lanternMode) {
      this.untilLantern -= worldSpeed * dt;
      if (this.untilLantern <= 0) {
        const L = CONFIG.events.loyKrathong;
        this.untilLantern = L.lanternEvery[0] + random() * (L.lanternEvery[1] - L.lanternEvery[0]);
        const z = T.spawnZ - 2;
        const start = Math.floor(random() * CONFIG.lanes.count);
        for (let i = 0; i < CONFIG.lanes.count && this.lanterns.length < 8; i++) {
          const lane = (start + i) % CONFIG.lanes.count;
          if (!this.laneFree(traffic, lane, z - 2, z + 2)) continue;
          this.lanterns.push({ lane, x: laneX(lane), z });
          traffic.backZ = Math.min(traffic.backZ, z - 2);
          break;
        }
      }
    }

    // Coins
    const px = player.x;
    const py = player.object.position.y;
    let n = 0;
    for (let i = this.coins.length - 1; i >= 0; i--) {
      const c = this.coins[i];
      c.z += relSpeed * dt;
      if (magnet && !c.pulled && c.z > -P.magnetReach && c.z < 2) c.pulled = true;
      if (c.pulled) {
        // Fly to the tuk-tuk: ease x/y/z toward it quickly.
        const k = 1 - Math.exp(-12 * dt);
        c.x += (px - c.x) * k;
        c.y += (py + 1.2 - c.y) * k;
        c.z += (0 - c.z) * k;
      }
      let gone = c.z > T.despawnZ;
      if (!gone && spawning && Math.abs(c.x - px) < CONFIG.lanes.width * 0.5 && Math.abs(c.z) < 1.5 && Math.abs(c.y - (py + 1)) < 1.6) {
        ev.push({ type: 'coin' });
        gone = true;
      }
      // A car that moved onto the coin scoops it up.
      if (!gone && !c.pulled) {
        for (const car of traffic.cars) {
          if (!car.flying && Math.abs(car.x - c.x) < car.width / 2 && Math.abs(car.z - c.z) < car.length / 2) { gone = true; break; }
        }
      }
      if (gone) { this.coins.splice(i, 1); continue; }
    }
    for (const c of this.coins) {
      dummy.position.set(c.x, c.y + Math.sin(time * 4 + c.z * 0.5) * 0.08, c.z);
      dummy.rotation.set(0, time * 3 + c.z * 0.3, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      this.coinMesh.setMatrixAt(n++, dummy.matrix);
    }
    this.coinMesh.count = n;
    this.coinMesh.instanceMatrix.needsUpdate = true;

    // Lanterns
    let ln = 0;
    for (let i = this.lanterns.length - 1; i >= 0; i--) {
      const l = this.lanterns[i];
      l.z += relSpeed * dt;
      let gone = l.z > T.despawnZ;
      if (!gone && spawning && Math.abs(l.x - px) < CONFIG.lanes.width * 0.5 && Math.abs(l.z) < 1.6) {
        ev.push({ type: 'lantern' });
        gone = true;
      }
      if (gone) this.lanterns.splice(i, 1);
    }
    for (const l of this.lanterns) {
      dummy.position.set(l.x, 1.6 + Math.sin(time * 2 + l.z) * 0.15, l.z);
      dummy.rotation.set(0, time + l.z, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      this.lanternMesh.setMatrixAt(ln++, dummy.matrix);
    }
    this.lanternMesh.count = ln;
    this.lanternMesh.instanceMatrix.needsUpdate = true;

    // Power-up
    const p = this.powerItem;
    if (p) {
      p.z += relSpeed * dt;
      this.power.position.set(p.x, 1.25 + Math.sin(time * 3) * 0.15, p.z);
      this.power.rotation.y = time * 2;
      this.halo.rotation.y = -time * 2; // the halo keeps facing the camera
      this.halo.scale.setScalar(1 + Math.sin(time * 6) * 0.08);
      let gone = p.z > T.despawnZ;
      if (!gone && spawning && Math.abs(p.x - px) < CONFIG.lanes.width * 0.5 && Math.abs(p.z) < 1.6 && py < 2.5) {
        ev.push({ type: 'power', kind: p.kind, x: p.x, z: p.z });
        gone = true;
      }
      if (!gone) {
        for (const car of traffic.cars) {
          if (!car.flying && Math.abs(car.x - p.x) < car.width / 2 && Math.abs(car.z - p.z) < car.length / 2) { gone = true; break; }
        }
      }
      if (gone) {
        this.powerItem = null;
        this.power.visible = false;
      }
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
