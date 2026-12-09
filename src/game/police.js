import * as THREE from 'three';
import { CONFIG, laneX } from './config.js';
import { sharedMaterial } from './geometry.js';
import { buildPolice } from './traffic.js';

const PO = CONFIG.police;
const V = CONFIG.vehicles;

/**
 * Police chase. Honk at a police car and a second police car comes up behind you,
 * siren on, for PO.seconds. If it sits right behind you, lined up, for PO.catchSeconds,
 * you're busted. Survive = escaped. So: keep changing lanes.
 *
 * Why it always heads for YOUR lane: it drives behind the tuk-tuk, where passed cars keep
 * scrolling toward the camera. Nothing can be in your lane right behind you (it would have
 * gone through you), so your lane is the one safe place for it. The "lag" that lets you
 * escape is its slower sideways slide. If something is in its way anyway (a car you jumped
 * over or smashed), it drops back out of view until the lane is clear.
 */
export class Police {
  constructor(scene) {
    this.mesh = new THREE.Mesh(buildPolice(), sharedMaterial);
    const lightGeo = new THREE.BoxGeometry(0.4, 0.16, 0.26);
    this.red = new THREE.Mesh(lightGeo, new THREE.MeshBasicMaterial({ color: '#ff2340' }));
    this.blue = new THREE.Mesh(lightGeo, new THREE.MeshBasicMaterial({ color: '#2f6bff' }));
    this.red.position.set(-0.22, V.car.height + 0.18, V.car.length * 0.06);
    this.blue.position.set(0.22, V.car.height + 0.18, V.car.length * 0.06);
    this.mesh.add(this.red, this.blue);
    this.mesh.visible = false;
    scene.add(this.mesh);
    this.reset();
  }

  reset() {
    this.active = false;
    this.leaving = false;
    this.mesh.visible = false;
    this.meter = 0;
    this.timeLeft = 0;
  }

  start(playerLane) {
    this.active = true;
    this.leaving = false;
    this.timeLeft = PO.seconds;
    this.meter = 0;
    this.lane = playerLane;
    this.wantLane = playerLane;
    this.laneTimer = 0;
    this.x = laneX(playerLane);
    this.vx = 0;
    this.z = 18; // starts behind the camera and drives up
    this.clock = 0;
    this.mesh.visible = true;
  }

  /** Busy = a car or obstacle in `lane` near depth z (both scroll toward +z past the player). */
  laneBusy(lane, z, traffic, obstacles, ahead = 0) {
    for (const c of traffic.cars) {
      if (c.flying) continue;
      const inLane = c.lane === lane || (c.state === 'shift' && c.fromLane === lane);
      if (inLane && c.z + c.length / 2 > z - 3.5 - ahead && c.z - c.length / 2 < z + 3.5) return true;
    }
    for (const o of obstacles.items) {
      if (o.flying || o.fleeing || o.kind === 'puddle') continue;
      if (o.lane === lane && o.z + o.length / 2 > z - 3 && o.z - o.length / 2 < z + 3) return true;
    }
    return false;
  }

  /** Returns 'busted', 'escaped' or null. */
  update(dt, player, traffic, obstacles) {
    if (!this.active) {
      if (this.leaving) {
        this.z += 14 * dt;
        this.place(dt);
        if (this.z > 24) { this.leaving = false; this.mesh.visible = false; }
      }
      return null;
    }
    this.clock += dt;
    this.timeLeft -= dt;
    if (this.timeLeft <= 0) {
      this.finish();
      return 'escaped';
    }

    this.lane = player.lane;
    // Look along the whole stretch between the tuk-tuk and us, in both the lane we are
    // sliding out of and the one we are sliding into.
    const fromLane = Math.round(this.x / CONFIG.lanes.width) + 1;
    const blocked = this.laneBusy(this.lane, this.z, traffic, obstacles, 6) || this.laneBusy(fromLane, this.z, traffic, obstacles, 6);
    this.dropped = blocked ? 1.2 : Math.max(0, (this.dropped || 0) - dt);
    // 3.4 m: right on your rear bumper (further back it would be below the camera's view).
    const zTarget = this.dropped > 0 ? 17 : 3.4;
    this.z += (zTarget - this.z) * (1 - Math.exp(-(zTarget > this.z ? 9 : 2) * dt));
    this.place(dt);

    // Busted = lined up right behind you for catchSeconds IN A ROW; any lane change
    // drains the meter fast. So weaving escapes and sitting still gets caught.
    const onYou = this.z < 7.5 && Math.abs(this.x - player.x) < 0.9;
    this.meter = onYou ? this.meter + dt / PO.catchSeconds : Math.max(0, this.meter - dt / 0.5);
    if (this.meter >= 1) {
      this.finish();
      return 'busted';
    }
    return null;
  }

  place(dt) {
    const w = 6; // lane-change spring, much softer than the player's: this lag is your escape
    const acc = w * w * (laneX(this.lane) - this.x) - 2 * w * this.vx;
    this.vx += acc * dt;
    this.x += this.vx * dt;
    this.mesh.position.set(this.x, 0, this.z);
    this.mesh.rotation.y = -this.vx * 0.03;
    const phase = (this.clock || 0) % 0.4 < 0.2;
    this.red.visible = phase;
    this.blue.visible = !phase;
    this.clock = (this.clock || 0) + (this.active ? 0 : dt);
  }

  finish() {
    this.active = false;
    this.leaving = true;
  }
}
