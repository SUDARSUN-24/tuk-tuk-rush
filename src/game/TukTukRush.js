import * as THREE from 'three';
import { CONFIG } from './config.js';
import { Road } from './road.js';
import { Player } from './player.js';
import { CameraRig } from './cameraRig.js';

/**
 * Tuk-Tuk Rush: owns the game state and wires the core services together.
 * States: 'start' (attract mode) -> 'playing' -> 'over'
 */
export class TukTukRush {
  constructor({ gfx, input }) {
    this.gfx = gfx;
    const { scene } = gfx;

    scene.background = new THREE.Color(CONFIG.world.skyColor);
    scene.fog = new THREE.Fog(CONFIG.world.skyColor, CONFIG.world.fogNear, CONFIG.world.fogFar);
    // Two cheap lights, no shadows: a sky/ground hemisphere fill and a sun for face shading.
    scene.add(new THREE.HemisphereLight('#ffffff', '#b59a74', 1.6));
    const sun = new THREE.DirectionalLight('#fff4dc', 1.6);
    sun.position.set(-6, 10, 4);
    scene.add(sun);

    this.road = new Road(scene);
    this.player = new Player(scene);
    this.rig = new CameraRig(gfx.camera);
    gfx.onResize((w, h) => this.rig.resize(w, h));

    this.state = 'start';
    this.time = 0;
    this.speed = CONFIG.speed.attract;

    input.on('left', () => this.steer(-1));
    input.on('right', () => this.steer(1));
  }

  steer(dir) {
    this.player.steer(dir);
  }

  update(dt) {
    this.time += dt;
    const speedFactor = (this.speed - CONFIG.speed.start) / (CONFIG.speed.max - CONFIG.speed.start);
    const sf = Math.max(0, Math.min(1, speedFactor));
    this.road.update(dt, this.speed);
    this.player.update(dt, this.time, sf);
    this.rig.update(dt, this.player.x, sf);
  }
}
