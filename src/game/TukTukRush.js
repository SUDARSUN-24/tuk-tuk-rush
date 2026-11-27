import * as THREE from 'three';
import { CONFIG } from './config.js';
import { Road } from './road.js';
import { Player } from './player.js';
import { Traffic } from './traffic.js';
import { Delivery } from './delivery.js';
import { CameraRig } from './cameraRig.js';
import { armNearMisses, checkTraffic } from './collision.js';
import { Hud } from './hud.js';
import { DEBUG } from '../core/debug.js';

const clamp01 = (v) => Math.max(0, Math.min(1, v));
const tmpVec = new THREE.Vector3();

/**
 * Tuk-Tuk Rush: owns the game state and wires the core services together.
 * States: 'start' (attract mode) -> 'playing' <-> 'paused'
 *         'playing' -> 'over' -> 'restarting' (midgame ad) -> 'playing'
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
    this.delivery = new Delivery(scene);
    // Traffic asks this before placing a car, so cars never sit on a delivery marker.
    this.avoid = (lane, z) => this.delivery.avoidLane(lane, z, this.speed, this.relSpeed);
    this.rig = new CameraRig(gfx.camera);
    gfx.onResize((w, h) => this.rig.resize(w, h));

    this.nearMisses = []; // reused every frame, no allocations
    this.time = 0;
    this.speed = CONFIG.speed.attract;
    this.state = 'start';
    this.resetRun();

    this.hud = new Hud(ui, {
      onMuteToggle: () => this.toggleMute(),
      onPause: () => this.pause(),
      onPlayAgain: () => this.playAgain(),
    });
    this.hud.setMuted(audio.isMuted());
    audio.onChange((muted) => this.hud.setMuted(muted));
    this.hud.showStart(this.bestScore);

    // Tab hidden mid-run: show our pause screen. The loop has already stopped itself;
    // when the tab comes back, the player taps to resume instead of crashing straight away.
    loop.onVisibilityChange((hidden) => { if (hidden) this.pause(); });

    this.bindInput();
  }

  get bestScore() { return Number(this.save.get('bestScore', 0)) || 0; }
  get totalCoins() { return Number(this.save.get('totalCoins', 0)) || 0; }

  // ---------------------------------------------------------------- input
  bindInput() {
    const { input } = this;
    // Handles "any input" states. Returns true if the input was used up.
    const common = () => {
      if (this.platform.isAdRunning()) return true; // ignore everything during ads
      if (this.state === 'start') { this.startRun(); return true; }
      if (this.state === 'paused') { this.resume(); return true; }
      return false;
    };
    input.on('left', () => { if (!common() && this.state === 'playing') this.steer(-1); });
    input.on('right', () => { if (!common() && this.state === 'playing') this.steer(1); });
    input.on('up', common);
    input.on('down', common);
    input.on('tap', common);
    input.on('confirm', () => { if (!common() && this.state === 'over') this.playAgain(); });
    input.on('key', ({ code }) => {
      if (code === 'KeyM') this.toggleMute();
      else if (code === 'KeyP' || code === 'Escape') {
        if (this.state === 'playing') this.pause();
        else if (this.state === 'paused') this.resume();
      } else if (code === 'KeyR' && DEBUG && this.state === 'playing') this.debugRewarded();
    });
  }

  toggleMute() {
    this.audio.toggleMute();
  }

  pause() {
    if (this.state !== 'playing' || this.platform.isAdRunning()) return;
    this.state = 'paused';
    this.loop.pause('user');
    this.hud.showPause(true);
    this.platform.gameplayStop();
  }

  resume() {
    if (this.state !== 'paused') return;
    this.state = 'playing';
    this.hud.showPause(false);
    this.loop.resume('user');
    this.platform.gameplayStart();
  }

  /** Called by the platform wrapper when an ad starts/ends. */
  onAdChange(running) {
    this.hud.showAd(running);
  }

  /** ?debug only: press R mid-run to test the rewarded-ad flow (+10 s). */
  async debugRewarded() {
    const rewarded = await this.platform.showRewardedAd();
    if (rewarded && this.state === 'playing') {
      this.timeLeft += 10;
      this.ui.popup('+10s', this.gfx.width / 2, this.gfx.height * 0.36, 'big');
    }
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
    this.deliveries = 0;
    this.timeLeft = CONFIG.run.startTime;
  }

  get difficulty() { return clamp01(this.elapsed / CONFIG.difficultyRampSeconds); }
  get relSpeed() { return this.speed - CONFIG.traffic.speed; }

  startRun() {
    this.resetRun();
    this.player.reset();
    this.traffic.reset();
    this.delivery.reset();
    this.speed = CONFIG.speed.start;
    this.traffic.prepopulate(0, this.avoid);
    this.state = 'playing';
    this.hud.showHud();
    this.platform.gameplayStart();
  }

  async playAgain() {
    // Short lock after the screen appears so a panicked swipe/tap can't skip it.
    if (this.state !== 'over' || this.overDelay > 0 || this.time - this.overShownAt < 0.3) return;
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

    const score = Math.floor(this.distance) + this.coins * CONFIG.score.coinValue;
    const prevBest = this.bestScore;
    const isNewBest = score > prevBest;
    if (isNewBest) this.save.set('bestScore', score);
    const totalCoins = this.totalCoins + this.coins;
    this.save.set('totalCoins', totalCoins);

    this.result = {
      reason,
      score,
      best: Math.max(score, prevBest),
      isNewBest,
      distance: this.distance,
      deliveries: this.deliveries,
      nearMisses: this.nearMissCount,
      coins: this.coins,
      totalCoins,
    };
    this.overDelay = 0.7; // let the crash land before covering it with the results
    this.hud.update(this.hudState());
  }

  // ---------------------------------------------------------------- frame
  update(dt) {
    this.time += dt;

    if (this.state === 'playing') this.updatePlaying(dt);
    else if (this.state === 'start') this.speed = CONFIG.speed.attract;
    else if (this.state === 'over' && this.overDelay > 0) {
      this.speed *= Math.exp(-8 * dt);
      this.overDelay -= dt;
      if (this.overDelay <= 0) {
        this.hud.showOver(this.result);
        this.overShownAt = this.time;
      }
    }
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

    this.traffic.update(dt, this.relSpeed, this.difficulty, true, this.avoid);

    const hit = checkTraffic(this.player, this.traffic.cars, this.nearMisses);
    if (hit) {
      this.gameOver('crash');
      return;
    }
    for (const car of this.nearMisses) this.onNearMiss(car);

    const events = this.delivery.update(dt, this.time, this.speed, this.relSpeed, this.player, this.traffic.cars);
    for (const ev of events) this.onDeliveryEvent(ev);

    this.timeLeft -= dt;
    if (this.timeLeft <= 0) {
      this.timeLeft = 0;
      this.gameOver('time');
      return;
    }
    this.hud.update(this.hudState());
  }

  hudState() {
    return {
      coins: this.coins,
      timeLeft: this.timeLeft,
      lowTime: CONFIG.run.lowTime,
      distance: this.distance,
      orderState: this.delivery.state,
      orderTimeLeft: this.delivery.orderTimeLeft,
    };
  }

  onDeliveryEvent(ev) {
    const D = CONFIG.delivery;
    const cx = this.gfx.width / 2;
    const cy = this.gfx.height * 0.36;
    switch (ev.type) {
      case 'pickedUp':
        this.audio.play('pickup');
        this.ui.popup('Passenger on board!', cx, cy, 'big');
        break;
      case 'delivered': {
        const coins = D.coins + Math.floor(ev.secondsLeft * D.coinsPerSecondLeft);
        this.deliveries++;
        this.addCoins(coins);
        this.timeLeft += D.timeBonus;
        this.audio.play('delivered');
        this.rig.addShake(0.2);
        this.ui.popup(`Delivered! +${coins}  +${D.timeBonus}s`, cx, cy, 'big');
        break;
      }
      case 'pickupMissed':
        this.ui.popup('Missed pickup', cx, cy, 'bad');
        break;
      case 'dropoffMissed':
        this.ui.popup('Missed the stop!', cx, cy, 'bad');
        break;
      case 'orderFailed':
        this.audio.play('fail');
        this.ui.popup('Order failed', cx, cy, 'bad');
        break;
    }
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
