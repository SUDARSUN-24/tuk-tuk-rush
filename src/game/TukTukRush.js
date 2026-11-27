import * as THREE from 'three';
import { CONFIG } from './config.js';
import { Road } from './road.js';
import { Player } from './player.js';
import { Traffic } from './traffic.js';
import { CameraRig } from './cameraRig.js';
import { armNearMisses, checkTraffic } from './collision.js';

const clamp01 = (v) => Math.max(0, Math.min(1, v));
const tmpVec = new THREE.Vector3();

/**
 * Tuk-Tuk Rush: owns the game state and wires the core services together.
 * States: 'start' (attract mode) -> 'playing' -> 'over' -> 'playing' ...
 */
export class TukTukRush {
  constructor({ gfx, loop, input, save, audio, ui, platform }) {
    Object.assign(this, { gfx, loop, input, save, audio, ui, platform });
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
    this.traffic = new Traffic(scene);
    this.rig = new CameraRig(gfx.camera);
    gfx.onResize((w, h) => this.rig.resize(w, h));

    this.nearMisses = []; // reused every frame, no allocations
    this.time = 0;
    this.speed = CONFIG.speed.attract;
    this.state = 'start';
    this.resetRun();

    this.bindInput();
  }

  // ---------------------------------------------------------------- input
  bindInput() {
    const { input } = this;
    const begin = () => { if (this.state === 'start') this.startRun(); };
    input.on('left', () => (this.state === 'playing' ? this.steer(-1) : begin()));
    input.on('right', () => (this.state === 'playing' ? this.steer(1) : begin()));
    input.on('up', begin);
    input.on('down', begin);
    input.on('tap', begin);
    input.on('confirm', () => {
      if (this.state === 'start') this.startRun();
      else if (this.state === 'over') this.playAgain();
    });
  }

  steer(dir) {
    const from = this.player.steer(dir);
    if (from < 0) return;
    this.audio.play('swerve');
    armNearMisses(from, this.player, this.traffic.cars, this.relSpeed);
  }

  // ---------------------------------------------------------------- run lifecycle
  resetRun() {
    this.elapsed = 0;
    this.distance = 0;
    this.coins = 0;
    this.nearMissCount = 0;
  }

  get difficulty() { return clamp01(this.elapsed / CONFIG.difficultyRampSeconds); }
  get relSpeed() { return this.speed - CONFIG.traffic.speed; }

  startRun() {
    this.resetRun();
    this.player.reset();
    this.traffic.reset();
    this.speed = CONFIG.speed.start;
    this.traffic.prepopulate(0);
    this.state = 'playing';
    this.platform.gameplayStart();
  }

  async playAgain() {
    if (this.state !== 'over') return;
    this.state = 'restarting'; // ignore extra presses while the ad runs
    await this.platform.showMidgameAd();
    this.startRun();
  }

  gameOver(reason) {
    this.state = 'over';
    this.overReason = reason;
    this.platform.gameplayStop();
    if (reason === 'crash') {
      this.speed = -4; // bounce back off the car instead of sliding into it
      this.player.kick(0.35);
      this.rig.addShake(1);
      this.audio.play('crash');
    }
    console.log('[game] over', reason, { distance: Math.floor(this.distance), coins: this.coins });
  }

  // ---------------------------------------------------------------- frame
  update(dt) {
    this.time += dt;

    if (this.state === 'playing') this.updatePlaying(dt);
    else if (this.state === 'start') this.speed = CONFIG.speed.attract;
    else this.speed *= Math.exp(-8 * dt); // game over: world brakes to a stop

    const sf = clamp01((this.speed - CONFIG.speed.start) / (CONFIG.speed.max - CONFIG.speed.start));
    this.road.update(dt, this.speed);
    // Outside play, cars move with the road (everyone stops together after a crash).
    if (this.state !== 'playing') this.traffic.update(dt, this.speed, 0, false);
    this.player.update(dt, this.time, sf);
    this.rig.update(dt, this.player.x, sf);
  }

  updatePlaying(dt) {
    this.elapsed += dt;
    const S = CONFIG.speed;
    this.speed = Math.min(S.max, S.start + S.rampPerSecond * this.elapsed);
    this.distance += this.speed * dt;

    this.traffic.update(dt, this.relSpeed, this.difficulty, true);

    const hit = checkTraffic(this.player, this.traffic.cars, this.nearMisses);
    if (hit) {
      this.gameOver('crash');
      return;
    }
    for (const car of this.nearMisses) this.onNearMiss(car);
  }

  onNearMiss(car) {
    this.nearMissCount++;
    this.addCoins(CONFIG.nearMiss.coins);
    this.rig.addShake(CONFIG.nearMiss.shake);
    this.audio.play('nearmiss');
    // Popup between the player and the car it just dodged.
    const p = this.toScreen((this.player.x + car.mesh.position.x) / 2, 1.8, 0);
    this.ui.popup(`+${CONFIG.nearMiss.coins} Close call!`, p.x, p.y);
  }

  addCoins(n) {
    this.coins += n;
    this.audio.play('coin');
  }

  /** World position -> CSS pixel position, for popups. */
  toScreen(x, y, z) {
    tmpVec.set(x, y, z).project(this.gfx.camera);
    return {
      x: (tmpVec.x * 0.5 + 0.5) * this.gfx.width,
      y: (-tmpVec.y * 0.5 + 0.5) * this.gfx.height,
    };
  }
}
