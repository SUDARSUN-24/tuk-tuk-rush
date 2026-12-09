import * as THREE from 'three';
import { CONFIG } from './config.js';

/**
 * Cheap visual effects, each ONE draw call:
 *
 * Particles: an InstancedMesh of small cubes. Exhaust smoke, crash sparks and
 * close-call sparkles all come from one fixed pool: a particle is just numbers in
 * typed arrays, and spawning reuses the oldest slot. No objects are created during play.
 * Particles live in world space and scroll with the road (like everything else),
 * so smoke drifts back behind the tuk-tuk naturally.
 *
 * Speed lines: thin white streaks around the camera that rush past at high speed.
 */
const MAX = CONFIG.effects.maxParticles;
const dummy = new THREE.Object3D();
const tmpColor = new THREE.Color();

export class Particles {
  constructor(scene) {
    const geo = new THREE.BoxGeometry(1, 1, 1);
    const mat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
    this.mesh = new THREE.InstancedMesh(geo, mat, MAX);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false; // instances move all over; one bounding sphere would be wrong
    for (let i = 0; i < MAX; i++) this.mesh.setColorAt(i, tmpColor.set('#ffffff'));
    scene.add(this.mesh);

    this.pos = new Float32Array(MAX * 3);
    this.vel = new Float32Array(MAX * 3);
    this.life = new Float32Array(MAX); // seconds left (0 = dead)
    this.maxLife = new Float32Array(MAX);
    this.size = new Float32Array(MAX);
    this.grow = new Float32Array(MAX); // size change per second
    this.gravity = new Float32Array(MAX);
    this.next = 0;
    this.clear();
  }

  clear() {
    this.life.fill(0);
    dummy.scale.setScalar(0);
    dummy.updateMatrix();
    for (let i = 0; i < MAX; i++) this.mesh.setMatrixAt(i, dummy.matrix);
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  spawn(x, y, z, vx, vy, vz, { life = 0.6, size = 0.2, grow = 0, gravity = 0, color = '#ffffff' } = {}) {
    const i = this.next;
    this.next = (this.next + 1) % MAX;
    this.pos.set([x, y, z], i * 3);
    this.vel.set([vx, vy, vz], i * 3);
    this.life[i] = life;
    this.maxLife[i] = life;
    this.size[i] = size;
    this.grow[i] = grow;
    this.gravity[i] = gravity;
    this.mesh.setColorAt(i, tmpColor.set(color));
    this.mesh.instanceColor.needsUpdate = true;
  }

  /** A burst of `count` particles flying out from a point. */
  burst(x, y, z, count, { speed = 6, up = 3, ...opts } = {}) {
    count = Math.ceil(count * (this.density ?? 1)); // Low graphics: fewer particles
    for (let k = 0; k < count; k++) {
      const a = Math.random() * Math.PI * 2;
      const s = speed * (0.4 + Math.random() * 0.6);
      this.spawn(x, y, z, Math.cos(a) * s, up * (0.5 + Math.random()), Math.sin(a) * s, opts);
    }
  }

  /** worldSpeed: the road scrolls toward +z, and particles go with it. */
  update(dt, worldSpeed) {
    let any = false;
    for (let i = 0; i < MAX; i++) {
      if (this.life[i] <= 0) continue;
      any = true;
      this.life[i] -= dt;
      const p = i * 3;
      this.vel[p + 1] -= this.gravity[i] * dt;
      this.pos[p] += this.vel[p] * dt;
      this.pos[p + 1] = Math.max(0.05, this.pos[p + 1] + this.vel[p + 1] * dt);
      this.pos[p + 2] += (this.vel[p + 2] + worldSpeed) * dt;
      this.size[i] = Math.max(0, this.size[i] + this.grow[i] * dt);
      const fade = Math.max(0, this.life[i] / this.maxLife[i]);
      dummy.position.set(this.pos[p], this.pos[p + 1], this.pos[p + 2]);
      dummy.rotation.set(this.pos[p] * 3, this.pos[p + 2] * 2, 0);
      dummy.scale.setScalar(this.size[i] * Math.min(1, fade * 2.5));
      dummy.updateMatrix();
      this.mesh.setMatrixAt(i, dummy.matrix);
    }
    if (any || this.wasAny) this.mesh.instanceMatrix.needsUpdate = true;
    this.wasAny = any;
  }
}

const LINES = 26;

export class SpeedLines {
  constructor(scene, camera) {
    this.camera = camera;
    const geo = new THREE.BoxGeometry(0.03, 0.03, 1);
    this.mat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0, depthWrite: false, fog: false });
    this.mesh = new THREE.InstancedMesh(geo, this.mat, LINES);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;
    scene.add(this.mesh);
    this.lines = Array.from({ length: LINES }, () => this.respawn({}, true));
  }

  respawn(line, anywhere = false) {
    // A ring around the view axis, never straight in front of the player.
    const a = Math.random() * Math.PI * 2;
    const r = 2.6 + Math.random() * 3.5;
    line.x = Math.cos(a) * r * 1.4;
    line.y = 2.2 + Math.sin(a) * r * 0.7;
    line.z = anywhere ? -Math.random() * 40 : -40 - Math.random() * 10;
    line.len = 2 + Math.random() * 3;
    return line;
  }

  /** amount 0..1 */
  update(dt, worldSpeed, amount) {
    this.mat.opacity = amount * 0.55;
    this.mesh.visible = amount > 0.01;
    if (!this.mesh.visible) return;
    const camZ = this.camera.position.z;
    const camX = this.camera.position.x;
    this.lines.forEach((line, i) => {
      line.z += worldSpeed * 2.2 * dt;
      if (line.z > 4) this.respawn(line);
      dummy.position.set(camX + line.x, line.y, camZ - 6 + line.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, line.len * (0.6 + amount));
      dummy.updateMatrix();
      this.mesh.setMatrixAt(i, dummy.matrix);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
