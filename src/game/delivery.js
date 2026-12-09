import * as THREE from 'three';
import { random } from '../core/rng.js';
import { CONFIG, laneX } from './config.js';

const D = CONFIG.delivery;

/**
 * Delivery loop:
 *   idle --(delay)--> pickup marker on the road
 *   drive through it --> carrying: order countdown starts, dropoff markers appear
 *   drive through a dropoff before the countdown ends --> delivered (+coins, +time)
 *   miss a dropoff marker --> another appears shortly, while the countdown lasts
 *   countdown ends --> order failed (no penalty beyond losing the reward)
 *
 * Markers are fixed to the road (they move at world speed) while traffic moves
 * slower. To keep a car from sitting exactly on a marker, both sides check
 * ARRIVAL TIMES at the player (z = 0): a car and a marker in the same lane may not
 * arrive within CONFIG.delivery.safety seconds of each other.
 */
class Marker {
  constructor(scene, color) {
    this.group = new THREE.Group();
    const ringMat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, depthWrite: false });
    // fog: false keeps the beam visible from far away, so players can line up early.
    const beamMat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.28, depthWrite: false, fog: false, side: THREE.DoubleSide });
    const iconMat = new THREE.MeshLambertMaterial({ color, emissive: color, emissiveIntensity: 0.4 });

    const ring = new THREE.Mesh(new THREE.RingGeometry(0.75, 1.15, 28).rotateX(-Math.PI / 2), ringMat);
    ring.position.y = 0.03;
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.0, 8, 16, 1, true), beamMat);
    beam.position.y = 4;
    this.icon = new THREE.Mesh(new THREE.OctahedronGeometry(0.45), iconMat);
    this.icon.position.y = 2.6;
    this.group.add(ring, beam, this.icon);
    this.group.visible = false;
    scene.add(this.group);

    this.active = false;
    this.lane = 0;
    this.z = 0;
  }

  place(lane, z) {
    this.active = true;
    this.lane = lane;
    this.z = z;
    this.group.position.set(laneX(lane), 0, z);
    this.group.visible = true;
  }

  hide() {
    this.active = false;
    this.group.visible = false;
  }

  update(dt, worldSpeed, time) {
    this.z += worldSpeed * dt;
    this.group.position.z = this.z;
    this.icon.rotation.y = time * 2.5;
    this.icon.position.y = 2.6 + Math.sin(time * 4) * 0.2;
  }
}

export class Delivery {
  constructor(scene) {
    this.pickup = new Marker(scene, '#35d07f');
    this.dropoff = new Marker(scene, '#ff8a3d');
    this.events = []; // reused: [{ type, ... }] for this frame
    this.reset();
  }

  reset() {
    this.state = 'idle';
    this.timer = D.firstDelay;
    this.orderTimeLeft = 0;
    this.pickup.hide();
    this.dropoff.hide();
  }

  /** The passenger walked off (haggled too hard): back to waiting for the next pickup. */
  cancel() {
    this.dropoff.hide();
    this.state = 'idle';
    this.timer = D.nextDelay;
    this.orderTimeLeft = 0;
  }

  /** The marker currently on the road, if any. */
  get activeMarker() {
    if (this.pickup.active) return this.pickup;
    if (this.dropoff.active) return this.dropoff;
    return null;
  }

  /** Passed to Traffic.spawnRow: true = don't put a car in this lane at depth z. */
  avoidLane(lane, z, worldSpeed, relSpeed) {
    const m = this.activeMarker;
    if (!m || m.lane !== lane) return false;
    return Math.abs(-z / relSpeed - -m.z / worldSpeed) < D.safety;
  }

  laneIsSafe(lane, cars, worldSpeed, relSpeed) {
    // Obstacles stand still like markers, so they keep their distance: just don't overlap.
    if (this.obstacles && this.obstacles.laneBlockedNear(lane, D.markerZ, 12)) return false;
    const markerArrival = -D.markerZ / worldSpeed;
    for (const car of cars) {
      if (car.lane !== lane) continue;
      if (Math.abs(-car.z / relSpeed - markerArrival) < D.safety) return false;
    }
    return true;
  }

  trySpawn(marker, cars, worldSpeed, relSpeed) {
    const start = Math.floor(random() * CONFIG.lanes.count);
    for (let i = 0; i < CONFIG.lanes.count; i++) {
      const lane = (start + i) % CONFIG.lanes.count;
      if (this.laneIsSafe(lane, cars, worldSpeed, relSpeed)) {
        marker.place(lane, D.markerZ);
        return true;
      }
    }
    return false; // all lanes busy: try again next frame
  }

  touches(marker, player) {
    return (
      Math.abs(player.x - laneX(marker.lane)) < CONFIG.lanes.width * 0.5 &&
      Math.abs(marker.z) < player.length / 2 + 1.0
    );
  }

  passed(marker, player) {
    return marker.z > player.length / 2 + 1.0;
  }

  update(dt, time, worldSpeed, relSpeed, player, cars) {
    const ev = this.events;
    ev.length = 0;
    if (this.pickup.active) this.pickup.update(dt, worldSpeed, time);
    if (this.dropoff.active) this.dropoff.update(dt, worldSpeed, time);

    switch (this.state) {
      case 'idle':
        this.timer -= dt;
        if (this.timer <= 0 && this.trySpawn(this.pickup, cars, worldSpeed, relSpeed)) {
          this.state = 'pickup';
          ev.push({ type: 'pickupShown' });
        }
        break;

      case 'pickup':
        if (this.touches(this.pickup, player)) {
          this.pickup.hide();
          this.state = 'carrying';
          this.orderTimeLeft = D.orderTime;
          this.timer = D.dropoffDelay;
          ev.push({ type: 'pickedUp' });
        } else if (this.passed(this.pickup, player)) {
          this.pickup.hide();
          this.state = 'idle';
          this.timer = D.retryDelay;
          ev.push({ type: 'pickupMissed' });
        }
        break;

      case 'carrying':
        this.orderTimeLeft -= dt;
        if (this.orderTimeLeft <= 0) {
          this.dropoff.hide();
          this.state = 'idle';
          this.timer = D.nextDelay;
          ev.push({ type: 'orderFailed' });
          break;
        }
        if (!this.dropoff.active) {
          this.timer -= dt;
          if (this.timer <= 0) this.trySpawn(this.dropoff, cars, worldSpeed, relSpeed);
        } else if (this.touches(this.dropoff, player)) {
          this.dropoff.hide();
          this.state = 'idle';
          this.timer = D.nextDelay;
          ev.push({ type: 'delivered', secondsLeft: this.orderTimeLeft });
        } else if (this.passed(this.dropoff, player)) {
          this.dropoff.hide();
          this.timer = D.retryDelay;
          ev.push({ type: 'dropoffMissed' });
        }
        break;
    }
    return ev;
  }
}
