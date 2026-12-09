import * as THREE from 'three';
import { random } from '../core/rng.js';
import { CONFIG } from './config.js';
import { box, merge, sharedMaterial } from './geometry.js';

const E = CONFIG.events;
const LANTERNS = 70;
const DROPS = 220;
const dummy = new THREE.Object3D();

/**
 * Sky lanterns (khom loi) for Loy Krathong night: glowing paper lanterns drifting up over
 * the street. One InstancedMesh, recycled as they rise out of view.
 */
class SkyLanterns {
  constructor(scene) {
    const geo = merge([
      box(0.7, 0.9, 0.7, 0, 0, 0, '#ffb347', 1.6),
      box(0.5, 0.12, 0.5, 0, -0.5, 0, '#ffd27a', 2.2), // the flame's glow at the bottom
    ]);
    this.mesh = new THREE.InstancedMesh(geo, sharedMaterial, LANTERNS);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    scene.add(this.mesh);
    this.items = Array.from({ length: LANTERNS }, () => this.respawn({}, true));
    this.amount = 0; // 0..1 fade
  }

  respawn(l, anywhere = false) {
    const side = Math.random() < 0.5 ? -1 : 1;
    l.x = side * (7 + Math.random() * 30);
    l.z = -20 - Math.random() * 140;
    l.y = anywhere ? 6 + Math.random() * 50 : 4 + Math.random() * 6;
    l.vy = 0.8 + Math.random() * 1.2;
    l.phase = Math.random() * 6;
    l.s = 0.7 + Math.random() * 0.8;
    return l;
  }

  update(dt, worldSpeed, on) {
    this.amount += ((on ? 1 : 0) - this.amount) * (1 - Math.exp(-0.8 * dt));
    this.mesh.visible = this.amount > 0.02;
    if (!this.mesh.visible) return;
    let i = 0;
    for (const l of this.items) {
      l.y += l.vy * dt;
      l.z += worldSpeed * 0.25 * dt; // far away: they drift past slowly (parallax)
      if (l.y > 70 || l.z > 0) this.respawn(l);
      dummy.position.set(l.x + Math.sin(l.phase + l.y * 0.2) * 0.8, l.y, l.z);
      dummy.rotation.set(0, l.phase + l.y * 0.05, 0);
      dummy.scale.setScalar(l.s * Math.min(1, this.amount * 1.5));
      dummy.updateMatrix();
      this.mesh.setMatrixAt(i++, dummy.matrix);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

/** Monsoon rain: thin streaks around the camera, falling and blown toward it. */
class Rain {
  constructor(scene, camera) {
    this.camera = camera;
    this.mat = new THREE.MeshBasicMaterial({ color: '#c9d6e6', transparent: true, opacity: 0, depthWrite: false });
    this.mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.025, 0.9, 0.025), this.mat, DROPS);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    scene.add(this.mesh);
    this.drops = Array.from({ length: DROPS }, () => ({
      x: (Math.random() - 0.5) * 26, y: Math.random() * 14, z: -Math.random() * 40, v: 16 + Math.random() * 8,
    }));
  }

  update(dt, worldSpeed, amount) {
    this.mat.opacity = amount * 0.55;
    this.mesh.visible = amount > 0.02;
    if (!this.mesh.visible) return;
    const cam = this.camera.position;
    let i = 0;
    for (const d of this.drops) {
      d.y -= d.v * dt;
      d.z += worldSpeed * 0.6 * dt;
      if (d.y < 0 || d.z > 4) {
        d.y = 8 + Math.random() * 6;
        d.x = (Math.random() - 0.5) * 26;
        d.z = -Math.random() * 40;
      }
      dummy.position.set(cam.x + d.x, d.y, cam.z - 4 + d.z);
      dummy.rotation.set(0.25, 0, 0); // slanted by the wind and our speed
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      this.mesh.setMatrixAt(i++, dummy.matrix);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

/**
 * Event director for a run: when the monsoon storm hits and when Loy Krathong starts.
 * The game reads `weather` (0..1), `lightning` (0..1 flash) and `lanterns` (bool) and
 * reacts to the events it returns: stormStart, stormEnd, thunder, loyStart, loyEnd.
 */
export class Events {
  constructor(scene, camera) {
    this.sky = new SkyLanterns(scene);
    this.rain = new Rain(scene, camera);
    this.setLowDetail(false);
    this.events = [];
    this.reset();
  }

  /** Low graphics: half the rain streaks and sky lanterns. */
  setLowDetail(low) {
    this.rain.mesh.count = low ? DROPS / 2 : DROPS;
    this.sky.mesh.count = low ? LANTERNS / 2 : LANTERNS;
  }

  reset() {
    this.storm = { state: 'waiting', at: E.storm.after[0] + random() * (E.storm.after[1] - E.storm.after[0]), t: 0 };
    this.weather = 0;
    this.lightning = 0;
    this.nextFlash = 0;
    this.loy = { state: 'waiting', t: 0 };
    this.lanterns = false;
    this.events.length = 0;
  }

  /** Storms only come where the monsoon floods: districts with a 'monsoon' zone. */
  update(dt, { distance, district, night, worldSpeed, playing }) {
    const ev = this.events;
    const S = E.storm;
    const st = this.storm;
    if (playing) {
      if (st.state === 'waiting' && distance >= st.at && district.zones?.includes('monsoon')) {
        st.state = 'on';
        st.t = 0;
        this.nextFlash = 2;
        ev.push({ type: 'stormStart' });
      } else if (st.state === 'on') {
        st.t += dt;
        if (st.t >= S.seconds) {
          st.state = 'done';
          ev.push({ type: 'stormEnd' });
        }
      }
      const loy = this.loy;
      if (loy.state === 'waiting' && night >= E.loyKrathong.atNight) {
        loy.state = 'on';
        loy.t = 0;
        this.lanterns = true;
        ev.push({ type: 'loyStart' });
      } else if (loy.state === 'on') {
        loy.t += dt;
        if (loy.t >= E.loyKrathong.seconds) {
          loy.state = 'done';
          this.lanterns = false;
          ev.push({ type: 'loyEnd' });
        }
      }
    }
    // Storm strength fades in and out.
    let target = 0;
    if (st.state === 'on') target = Math.min(1, st.t / S.fade, (S.seconds - st.t) / S.fade);
    this.weather += (target - this.weather) * (1 - Math.exp(-3 * dt));
    if (this.weather < 0.005) this.weather = 0;

    // Lightning: a sharp flash that fades, thunder follows a moment later.
    this.lightning *= Math.exp(-9 * dt);
    if (this.lightning < 0.01) this.lightning = 0;
    if (st.state === 'on' && this.weather > 0.6) {
      this.nextFlash -= dt;
      if (this.nextFlash <= 0) {
        this.nextFlash = S.lightningEvery[0] + Math.random() * (S.lightningEvery[1] - S.lightningEvery[0]);
        this.lightning = 1;
        ev.push({ type: 'thunder', delay: 0.2 + Math.random() * 0.8 });
      }
    }

    this.rain.update(dt, worldSpeed, this.weather);
    this.sky.update(dt, worldSpeed, this.lanterns);
    // Two arrays take turns (no allocation per frame).
    this.events = this.spare || [];
    this.events.length = 0;
    this.spare = ev;
    return ev;
  }
}
