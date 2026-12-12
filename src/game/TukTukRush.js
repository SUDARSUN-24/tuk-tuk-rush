import * as THREE from 'three';
import { CONFIG } from './config.js';
import { Road } from './road.js';
import { Player } from './player.js';
import { Traffic } from './traffic.js';
import { Delivery } from './delivery.js';
import { CameraRig } from './cameraRig.js';
import { armNearMisses, checkTraffic } from './collision.js';
import { Hud } from './hud.js';
import { DayCycle } from './dayCycle.js';
import { Particles, SpeedLines } from './effects.js';
import { registerSounds, registerRadio } from './sounds.js';
import { Garage } from './garage.js';
import { Obstacles } from './obstacles.js';
import { Missions } from './missions.js';
import { Pickups } from './pickups.js';
import { Stunts } from './stunts.js';
import { Police } from './police.js';
import { Passengers } from './passengers.js';
import { Events } from './events.js';
import { random, seedRandom, unseedRandom } from '../core/rng.js';
import { createLeaderboard, todayUTC } from '../core/leaderboard.js';
import { Ghost } from './ghost.js';
import { LeaderboardScreen } from './leaderboardScreen.js';
import { makeScoreCard } from './scoreCard.js';
import { Tips } from './tips.js';
import { SettingsScreen, HowToScreen } from './menus.js';
import { DEBUG } from '../core/debug.js';

const clamp01 = (v) => Math.max(0, Math.min(1, v));
const tmpVec = new THREE.Vector3();

/**
 * Tuk-Tuk Rush: owns the game state and wires the core services together.
 * States: 'start' (attract mode) -> 'playing' <-> 'paused'
 *         'start' | 'over' -> 'garage' -> 'start'
 *         'playing' -> 'over' -> 'restarting' (midgame ad) -> 'playing'
 */
export class TukTukRush {
  constructor({ gfx, loop, input, save, audio, ui, platform }) {
    Object.assign(this, { gfx, loop, input, save, audio, ui, platform });
    const { scene } = gfx;

    scene.fog = new THREE.Fog(CONFIG.world.skyColor, CONFIG.world.fogNear, CONFIG.world.fogFar);
    // Two cheap lights, no shadows: a sky/ground hemisphere fill and a sun for face shading.
    // Their colours and strength follow the time of day (dayCycle.js).
    const hemi = new THREE.HemisphereLight('#ffffff', '#b59a74', 1.6);
    const sun = new THREE.DirectionalLight('#fff4dc', 1.6);
    sun.position.set(-6, 10, 4);
    scene.add(hemi, sun);
    this.dayCycle = new DayCycle(scene, gfx.camera, { hemi, sun });
    this.dayCycle.set(CONFIG.dayCycle.attract);
    registerSounds(audio);
    registerRadio(audio);
    // Radio station (index into CONFIG.radio.stations), saved. Luk Thung FM by default.
    const savedStation = Number(save.get('radio', 1));
    this.radioIndex = Number.isInteger(savedStation) && savedStation >= 0 && savedStation < CONFIG.radio.stations.length ? savedStation : 1;

    this.road = new Road(scene);
    this.player = new Player(scene);
    this.traffic = new Traffic(scene);
    this.delivery = new Delivery(scene);
    this.obstacles = new Obstacles(scene);
    this.delivery.obstacles = this.obstacles; // markers never land on an obstacle
    this.missions = new Missions(save);
    this.pickups = new Pickups(scene);
    this.stunts = new Stunts(this.player);
    this.police = new Police(scene);
    this.passengers = new Passengers();
    this.director = new Events(scene, gfx.camera); // storm, Loy Krathong
    this.board = createLeaderboard(save);
    this.ghost = new Ghost(scene, this.player);
    this.daily = null; // 'YYYY-MM-DD' during a daily challenge run
    // Traffic asks this before placing a car (or moving into a lane): never onto a
    // delivery marker, a coin trail or a power-up.
    this.avoid = (lane, z) => this.delivery.avoidLane(lane, z, this.speed, this.relSpeed) || this.pickups.blocks(lane, z);
    this.rig = new CameraRig(gfx.camera);
    gfx.onResize((w, h) => this.rig.resize(w, h));
    this.particles = new Particles(scene);
    this.speedLines = new SpeedLines(scene, gfx.camera);
    this.exhaustTimer = 0;
    this.timeScale = 1; // < 1 during close-call slow motion
    this.slowTimer = 0; // real seconds of slow motion left

    this.nearMisses = []; // reused every frame, no allocations
    this.profile = {}; // current traffic numbers, blended between districts (reused object)
    this.hornCooldown = 0;
    this.hornHeld = false;
    this.hornMinTime = 0;
    this.time = 0;
    this.speed = CONFIG.speed.attract;
    this.state = 'start';
    this.resetRun();

    this.hud = new Hud(ui, {
      onMuteToggle: () => this.toggleMute(),
      onPause: () => this.pause(),
      onPlayAgain: () => this.playAgain(),
      onGarage: () => this.openGarage(),
      onHorn: (down) => (down ? this.hornDown() : this.hornUp()),
      onHaggle: () => this.lockHaggle(),
      onRadio: () => this.nextStation(),
      onDaily: () => this.startDaily(),
      onLeaderboard: () => this.openLeaderboard(),
      onShare: () => this.shareCard(),
      onSettings: () => { if (this.state === 'playing') this.pause(); this.openMenu('settings'); },
      onHowTo: () => this.openMenu('howto'),
      onResume: () => this.resume(),
    });
    this.garage = new Garage(ui, save, {
      onPreview: (p) => this.onGaragePreview(p),
      onBuy: (item, tab) => this.onBuy(item, tab),
      onClose: () => this.closeGarage(),
      onDenied: () => { this.audio.play('fail'); this.rig.addShake(0.15); },
    });
    this.applyTukTuk();
    this.lbScreen = new LeaderboardScreen(ui, this.board, {
      onClose: () => this.closeLeaderboard(),
      onNameSaved: (name, msg) => this.onNameSaved(msg),
    });
    this.tips = new Tips(save, this.hud);
    this.settings = new SettingsScreen(ui, {
      getVolume: (bus) => this.audio.getVolume(bus),
      setVolume: (bus, v) => this.audio.setVolume(bus, v),
      getStation: () => CONFIG.radio.stations[this.radioIndex].id,
      nextStation: () => this.nextStation(),
      getVibration: () => this.save.get('vibration', true) !== false,
      setVibration: (on) => this.save.set('vibration', Boolean(on)),
      getGraphics: () => this.graphics,
      setGraphics: (mode) => this.setGraphics(mode),
      resetTips: () => this.tips.resetAll(),
      onClose: () => this.closeMenu(),
    });
    this.howto = new HowToScreen(ui, () => this.closeMenu());
    const g = save.get('graphics', 'auto');
    this.graphics = ['auto', 'high', 'low'].includes(g) ? g : 'auto';
    this.autoLow = false;
    this.applyGraphics();
    this.hud.attachNameBox(this.lbScreen.buildNameBox('over-name'));
    this.hud.setMuted(audio.isMuted());
    this.hud.setRadio(CONFIG.radio.stations[this.radioIndex]);
    audio.onChange((muted) => this.hud.setMuted(muted));
    this.showStart();

    // Tab hidden mid-run: show our pause screen. The loop has already stopped itself;
    // when the tab comes back, the player taps to resume instead of crashing straight away.
    loop.onVisibilityChange((hidden) => { if (hidden) this.pause(true); });

    // What this host allows (on CrazyGames: no own leaderboard, no share link).
    this.hostFeatures = platform.features();
    this.hud.setHostFeatures(this.hostFeatures);

    this.bindInput();
  }

  get bestScore() { return Number(this.save.get('bestScore', 0)) || 0; }
  get totalCoins() { return Number(this.save.get('totalCoins', 0)) || 0; }
  get bestDistrict() { return Math.min(CONFIG.districts.length - 1, Number(this.save.get('bestDistrict', 0)) || 0); }

  showStart() {
    const furthest = this.bestDistrict > 0 ? CONFIG.districts[this.bestDistrict].name : '';
    this.hud.showStart(this.bestScore, this.totalCoins, this.garage.canAffordNew(), furthest);
    this.hud.setMissions(this.missions.summary());
  }

  // ---------------------------------------------------------------- input
  bindInput() {
    const { input } = this;
    // Handles "any input" states. Returns true if the input was used up.
    const common = () => {
      if (this.platform.isAdRunning()) return true; // ignore everything during ads
      if (this.menuOpen) return true; // Settings / How to play have their own buttons
      if (this.state === 'garage' || this.state === 'leaderboard') return true; // own controls
      if (this.state === 'start') { this.startRun(); return true; }
      if (this.state === 'paused') { this.resume(); return true; }
      return false;
    };
    const side = (dir) => {
      if (this.menuOpen) return;
      if (this.state === 'garage' && !this.platform.isAdRunning()) this.garageStep(dir);
      else if (!common() && this.state === 'playing') this.steer(dir);
    };
    input.on('left', () => side(-1));
    input.on('right', () => side(1));
    input.on('up', () => {
      if (this.state === 'garage' && !this.platform.isAdRunning()) this.garage.stepTab(-1);
      else if (!common() && this.state === 'playing') this.stunts.spin();
    });
    input.on('down', () => {
      if (this.state === 'garage' && !this.platform.isAdRunning()) this.garage.stepTab(1);
      else if (!common() && this.state === 'playing') this.brake();
    });
    input.on('tap', () => {
      if (this.state === 'playing' && this.passengers.haggle) this.lockHaggle();
      else common();
    });
    input.on('confirm', () => {
      if (this.state === 'playing' && this.passengers.haggle) this.lockHaggle();
      else if (this.state === 'garage') this.garage.primary();
      else if (!common() && this.state === 'over') this.playAgain();
    });
    input.on('keyup', ({ code }) => { if (code === 'KeyH' || code === '*') this.hornUp(); });
    input.on('key', ({ code }) => {
      if (this.platform.isAdRunning()) return;
      if (code === 'Escape' && !this.hostFeatures.escapeKey) return; // CrazyGames: Esc belongs to fullscreen
      if (this.menuOpen) { if (code === 'Escape' || code === 'Backspace') this.closeMenu(); return; }
      if (code === 'KeyM') this.toggleMute();
      else if (code === 'KeyF') this.nextStation();
      else if (code === 'KeyH') this.hornDown();
      else if (this.state === 'garage' && (code === 'Escape' || code === 'Backspace' || code === 'KeyG')) this.closeGarage();
      else if (this.state === 'leaderboard' && (code === 'Escape' || code === 'Backspace' || code === 'KeyL')) this.closeLeaderboard();
      else if (code === 'KeyL' && (this.state === 'start' || this.state === 'over')) this.openLeaderboard();
      else if (code === 'KeyG' && (this.state === 'start' || this.state === 'over')) this.openGarage();
      else if (code === 'KeyP' || code === 'Escape') {
        if (this.state === 'playing') this.pause();
        else if (this.state === 'paused') this.resume();
      } else if (code === 'KeyR' && DEBUG && this.state === 'playing') this.debugRewarded();
    });
  }

  /** Short phone vibration (Android browsers; iPhone Safari has no vibration API). Off when muted. */
  buzz(pattern) {
    if (this.audio.isMuted() || this.save.get('vibration', true) === false) return;
    if (typeof navigator === 'undefined' || !navigator.vibrate) return;
    try { navigator.vibrate(pattern); } catch { /* some browsers block it in iframes */ }
  }

  toggleMute() {
    this.audio.toggleMute();
  }

  /** fromHidden: the tab was hidden. Portals track that themselves, so no gameplayStop then. */
  pause(fromHidden = false) {
    if (this.state !== 'playing' || this.platform.isAdRunning()) return;
    this.state = 'paused';
    this.loop.pause('user');
    this.hud.showPause(true);
    if (!fromHidden) this.platform.gameplayStop();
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

  /** ?debug only: jump the time of day (0 = afternoon, 1 = night). */
  debugSetDayTime(t) {
    this.dayTimeOverride = t;
    this.dayCycle.set(t);
  }

  // ---------------------------------------------------------------- menus
  /** Settings / How to play, from the start screen or the pause screen. */
  openMenu(name) {
    if (this.menuOpen || (this.state !== 'start' && this.state !== 'paused' && this.state !== 'over')) return;
    this.menuOpen = name;
    this.menuFrom = this.state;
    if (name === 'settings') this.settings.open();
    this.ui.show(name); // hides the pause screen too
    this.hud.pauseBtn.hidden = true;
  }

  closeMenu() {
    if (!this.menuOpen) return;
    this.menuOpen = null;
    if (this.menuFrom === 'paused') {
      this.ui.show('hud');
      this.hud.showPause(true);
    } else if (this.menuFrom === 'over' && this.result) {
      this.hud.showOver(this.result);
    } else {
      this.showStart();
    }
  }

  /** Graphics: auto (High, drops to Low effects if the device struggles), high, low. */
  setGraphics(mode) {
    this.graphics = mode;
    this.save.set('graphics', mode);
    this.autoLow = false;
    this.applyGraphics();
  }

  get lowFx() { return this.graphics === 'low' || (this.graphics === 'auto' && this.autoLow); }

  applyGraphics() {
    const low = this.lowFx;
    this.particles.density = low ? 0.5 : 1;
    this.director.setLowDetail(low);
    if (this.graphics === 'low') this.gfx.setMaxPixelRatio(1);
    else if (this.graphics === 'high') this.gfx.setMaxPixelRatio(2);
  }

  /** Called by the adaptive-resolution check when even pixel ratio 1 is too slow. */
  onStillSlow() {
    if (this.graphics !== 'auto' || this.autoLow) return false;
    this.autoLow = true;
    this.applyGraphics();
    return true;
  }

  // ---------------------------------------------------------------- garage
  /** Paint and perks of the tuk-tuk the player drives. */
  applyTukTuk() {
    const tuk = this.garage.selected;
    this.player.setSkin(tuk.id, this.garage.style);
    // Daily challenge: everyone drives on equal terms, so perks and upgrades are off
    // (your paint and style still show).
    this.perk = this.daily ? {} : tuk.perk;
    this.player.laneSpring = this.perk.laneSpring || CONFIG.player.laneSpring;
    this.upgradeBonus = this.daily ? {} : this.garage.upgradeBonus; // { boost, magnet, horn, brakes }
  }

  // ---------------------------------------------------------------- online
  /** Daily challenge: the same seeded road for everyone today (UTC). */
  startDaily() {
    if (this.state !== 'start' && this.state !== 'over') return;
    this.startRun({ daily: true });
  }

  openLeaderboard() {
    if (!this.hostFeatures.onlineLeaderboard) return;
    if (this.state === 'over' && (this.overDelay > 0 || this.time - this.overShownAt < 0.3)) return;
    if (this.state !== 'start' && this.state !== 'over') return;
    this.state = 'leaderboard';
    this.lbScreen.open(this.daily ? 'daily' : 'all');
  }

  closeLeaderboard() {
    if (this.state !== 'leaderboard') return;
    this.state = 'start';
    this.showStart();
  }

  /** Grab the current frame (the crash) for the share card. Must run right after a render. */
  captureCard() {
    try {
      this.gfx.render();
      const src = this.gfx.renderer.domElement;
      const shot = document.createElement('canvas');
      const w = 720;
      shot.width = w;
      shot.height = Math.round((w * src.height) / src.width);
      shot.getContext('2d').drawImage(src, 0, 0, shot.width, shot.height);
      this.cardShot = shot;
    } catch {
      this.cardShot = null; // a blocked or lost WebGL canvas: the card just has no photo
    }
  }

  /** Share card: crash photo + score, as a PNG to share (phones) or download (desktop). */
  async shareCard() {
    const r = this.result;
    if (!r) return;
    const blob = await makeScoreCard(this.cardShot, r, this.board.name);
    const file = new File([blob], 'tuk-tuk-rush-score.png', { type: 'image/png' });
    const text = `I scored ${r.score} in Tuk-Tuk Rush (${r.district})! Can you beat me?`;
    const url = 'https://tuk-tuk-rush.pages.dev';
    try {
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: 'Tuk-Tuk Rush', text, url });
        return;
      }
    } catch (e) {
      if (e && e.name === 'AbortError') return; // the player closed the share sheet
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = file.name;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    this.ui.popup('Score card saved', this.gfx.width / 2, this.gfx.height * 0.2, 'big');
  }

  /** Name saved: if the last run is still waiting to be sent, send it now. */
  async onNameSaved(msg) {
    if (!this.pendingRun) return;
    const run = this.pendingRun;
    this.pendingRun = null;
    await this.sendRun(run);
    if (msg) msg.textContent = 'Saved and sent!';
  }

  async sendRun(run) {
    this.hud.setOnline('Sending to the leaderboard...');
    const res = await this.board.submit(run);
    if (res.ok) this.hud.setOnline(`${run.daily ? "Today's challenge" : 'World'} rank #${res.rank} of ${res.total}`, true);
    else this.hud.setOnline(res.error);
  }

  /** End of run: ghost, local daily best, leaderboard. */
  finishOnline(score) {
    const key = this.daily ? 'ghost-daily' : 'ghost-best';
    const old = this.save.get(key, null);
    const stale = this.daily && (!old || old.date !== this.daily);
    if (!old || stale || score > (old.score || 0)) {
      this.save.set(key, { ...this.ghost.recording(score), date: this.daily || undefined });
    }
    if (this.daily) {
      const best = this.save.get('dailyBest', null);
      if (!best || best.date !== this.daily || score > best.score) this.save.set('dailyBest', { date: this.daily, score });
    }
    const run = {
      distance: Math.floor(this.distance), coins: this.coins, district: this.districtIndex,
      elapsed: Math.round(this.elapsed * 10) / 10, daily: this.daily,
    };
    if (score <= 0) { this.hud.setOnline(''); return; }
    if (!this.hostFeatures.onlineLeaderboard) {
      // No online board on this host: show the local daily best instead.
      const best = this.save.get('dailyBest', null);
      this.hud.setOnline(this.daily && best ? `Today's best: ${best.score}` : '', true);
      return;
    }
    if (this.board.name) { this.pendingRun = null; this.sendRun(run); }
    else { this.pendingRun = run; this.hud.setOnline('Save a name to join the leaderboard:', false, true); }
  }

  get hornReach() { return CONFIG.horn.reach + (this.upgradeBonus?.horn || 0); }

  /** Garage browsing: show the paint/style, and play a horn when you look at it. */
  onGaragePreview({ tab, item, style, tuktuk }) {
    this.player.setSkin(tuktuk, style);
    if (tab === 'horn') this.hornPreview = { id: item.id, t: 1.1 };
  }

  /** Radio: Off -> Luk Thung FM -> T-Pop 99 -> Off (button or F). */
  nextStation() {
    this.radioIndex = (this.radioIndex + 1) % CONFIG.radio.stations.length;
    this.save.set('radio', this.radioIndex);
    const st = CONFIG.radio.stations[this.radioIndex];
    this.hud.setRadio(st);
    this.ui.popup(`📻 ${st.name}`, this.gfx.width / 2, this.gfx.height * 0.2, 'horn');
  }

  openGarage() {
    if (this.state === 'over' && (this.overDelay > 0 || this.time - this.overShownAt < 0.3)) return;
    if (this.state !== 'start' && this.state !== 'over') return;
    this.state = 'garage';
    this.rig.setCrashCam(false);
    // Clear the road so the showcase is just the tuk-tuk cruising down the street.
    this.traffic.reset();
    this.delivery.reset();
    this.obstacles.reset();
    this.pickups.reset();
    this.particles.clear();
    this.player.reset();
    this.dayTimeOverride = null;
    this.rig.setShowcase(true);
    this.garage.open();
  }

  garageStep(dir) {
    this.garage.step(dir);
    this.audio.play('swerve');
  }

  closeGarage() {
    if (this.state !== 'garage') return;
    this.applyTukTuk(); // back to the one you drive, if you were only looking
    this.rig.setShowcase(false);
    this.state = 'start';
    this.showStart();
  }

  onBuy(item, tab = 'tuktuk') {
    this.audio.play('delivered');
    this.applyTukTuk();
    if (tab === 'style') this.player.setSkin(this.garage.selectedId, this.garage.style);
    const x = this.player.x;
    this.particles.burst(x, 2.4, 0, 40, { speed: 5, up: 7, gravity: 9, life: 1.4, size: 0.16, color: '#ffcf2e' });
    this.particles.burst(x, 2.4, 0, 20, { speed: 4, up: 6, gravity: 9, life: 1.4, size: 0.14, color: '#ff7ad9' });
    const text = tab === 'upgrade' ? `${item.name}: level ${this.garage.levels[item.id]}!` : `${item.name} unlocked!`;
    this.ui.popup(text, this.gfx.width / 2, this.gfx.height * 0.18, 'big');
  }

  /**
   * Horn, held (H or the HONK button). The sound lasts as long as you hold it. The effect
   * (the nearest vehicle ahead in your lane pulls over if it safely can, see Traffic.honk;
   * dogs wake up) fires on press, then again every cooldown while you keep holding, so
   * leaning on the horn can't clear the whole road at once.
   */
  hornDown() {
    if (this.hornHeld || this.platform.isAdRunning()) return;
    this.hornHeld = true;
    this.hornMinTime = 0.14; // even a quick tap sounds like a horn, not a click
    if (this.state === 'playing') this.passengers.onHorn(); // the monk hears it
    this.hud.hornHeld(true);
    this.honk();
  }

  hornUp() {
    if (!this.hornHeld) return;
    this.hornHeld = false;
    this.hud.hornHeld(false);
  }

  /** Called on press and while held; does something only when the cooldown is over. */
  honk() {
    if (this.platform.isAdRunning() || this.hornCooldown > 0 || this.state === 'paused') return;
    this.hornCooldown = CONFIG.horn.cooldown;
    this.hud.hornUsed(CONFIG.horn.cooldown);
    if (this.state !== 'playing') return;
    // Honking at a police car is a bad idea.
    const ahead = this.traffic.nearestAhead(this.player.lane, this.hornReach);
    if (ahead && ahead.kind === 'police' && !this.police.active) {
      this.police.start(this.player.lane);
      this.chases++;
      this.audio.play('busted');
      const p = this.toScreen(ahead.x, 2.6, ahead.z);
      this.ui.popup('You honked at the POLICE!', p.x, p.y, 'bad');
      return;
    }
    const car = this.traffic.honk(this.player.lane, this.relSpeed, this.avoid, this.hornReach);
    if (car) {
      this.honks++;
      const p = this.toScreen(car.x, 2.4, car.z);
      this.ui.popup('Make way!', p.x, p.y, 'horn');
    }
    if (this.obstacles.elephantAhead(this.hornReach)) {
      this.ui.popup('The elephant ignores your horn.', this.gfx.width / 2, this.gfx.height * 0.4, 'horn');
    }
    // Every sleeping dog in earshot wakes up and trots off the road.
    const dogs = this.obstacles.honk();
    if (dogs) {
      this.dogs += dogs;
      this.addCoins(dogs * CONFIG.obstacles.dog.hornCoins);
      this.audio.play('woof');
      this.ui.popup(`Good dog! +${dogs * CONFIG.obstacles.dog.hornCoins}`, this.gfx.width / 2, this.gfx.height * 0.5, 'horn');
    }
  }

  steer(dir) {
    const from = this.player.steer(dir);
    if (from < 0) return;
    this.audio.play('swerve');
    this.stunts.onSwerve(dir, this.elapsed);
    this.passengers.onSwerve(this.elapsed);
    armNearMisses(from, this.player, this.traffic.cars, this.relSpeed);
  }

  // ---------------------------------------------------------------- run lifecycle
  resetRun() {
    this.elapsed = 0;
    this.distance = 0;
    this.coins = 0;
    this.nearMissCount = 0;
    this.combo = 0;
    this.bestCombo = 0;
    this.lastNearMissAt = -99;
    this.deliveries = 0;
    this.timeLeft = CONFIG.run.startTime + (this.perk?.startTime || 0);
    this.districtIndex = 0;
    this.districtStart = 0;
    this.honks = 0; // vehicles that pulled over for the horn
    this.dogs = 0; // dogs woken by the horn
    this.obstaclesPassed = 0;
    this.speedPenalty = 0; // share of speed lost after a puddle, recovering
    this.missionTimer = 0;
    this.destination = '';
    this.coinFraction = 0; // Golden Garuda's +20 % builds up here until it makes a whole coin
    // Power-ups: seconds left (shield is a single charge). grace = invulnerable after nitro/amulet.
    this.powers = { boost: 0, magnet: 0, double: 0, shield: false, grace: 0 };
    this.boostMul = 1; // eased speed multiplier while the nitro runs
    this.brakeMul = 1;
    this.brakeTimer = 0;
    this.brakeCooldown = 0;
    this.smashes = 0;
    this.flameTimer = 0;
    this.twoWheels = 0; // stunt counts, for missions
    this.jumps = 0;
    this.spins = 0;
    this.chases = 0;
    this.escapes = 0;
    this.photos = 0;
    this.merits = 0;
    this.arches = 0; // Songkran water arches driven through
    this.lanternsCaught = 0;
    this.thunderIn = 0;
    this.bestHaggle = 0; // highest fare multiplier agreed this run
    this.ride = null; // passenger type for the HUD
  }

  get invulnerable() { return this.powers.boost > 0 || this.powers.grace > 0; }

  /** Brake (swipe down, S, Down arrow): a short slowdown. */
  brake() {
    const B = CONFIG.brake;
    if (this.brakeCooldown > 0) return;
    this.brakeTimer = B.seconds;
    this.brakeCooldown = B.seconds + B.cooldown;
    this.audio.play('brake');
    this.passengers.onBrake();
    for (const s of [-1, 1]) {
      this.particles.burst(this.player.x + s * 0.62, 0.2, 0.9, 4, { speed: 1, up: 1, life: 0.6, size: 0.25, grow: 0.6, color: '#d6d2ca' });
    }
  }

  activatePower(kind, x, z) {
    const W = CONFIG.powers;
    const U = this.upgradeBonus || {};
    const label = { boost: 'KRATING DAENG!', shield: 'Lucky amulet!', magnet: 'Coin magnet!', double: 'Double coins!' }[kind];
    if (kind === 'boost') {
      this.powers.boost = W.boost.seconds + (U.boost || 0);
      this.audio.play('boost');
      this.rig.addShake(0.3);
    } else if (kind === 'shield') {
      this.powers.shield = true;
      this.audio.play('shield');
    } else {
      this.powers[kind] = W[kind].seconds + (U[kind] || 0);
      this.audio.play('powerup');
    }
    this.pickupsTaken = (this.pickupsTaken || 0) + 1;
    const p = this.toScreen(x, 2.2, z);
    this.ui.popup(label, p.x, p.y, 'power');
    this.particles.burst(this.player.x, 1.4, -0.5, 20, { speed: 4, up: 4, gravity: 8, life: 0.8, size: 0.12, color: kind === 'boost' ? '#ff7a1a' : '#ffe27a' });
  }

  /** Nitro or amulet: the vehicle you hit goes flying instead of ending the run. */
  smashCar(car) {
    const side = car.x === this.player.x ? (random() < 0.5 ? -1 : 1) : Math.sign(car.x - this.player.x);
    this.traffic.launch(car, side);
    this.smashes++;
    this.addCoins(CONFIG.powers.boost.smashCoins);
    this.audio.play('smash');
    this.rig.addShake(0.45);
    this.buzz(30);
    this.particles.burst(car.x, 1, car.z + car.length / 2, 18, { speed: 6, up: 5, gravity: 14, life: 0.6, size: 0.12, color: '#ffb02e' });
    const p = this.toScreen(car.x, 2.5, car.z);
    this.ui.popup(`SMASH! +${CONFIG.powers.boost.smashCoins}`, p.x, p.y, 'combo');
  }

  /** A crash the amulet absorbs. Returns true if it did. */
  useShield() {
    if (!this.powers.shield) return false;
    this.powers.shield = false;
    this.powers.grace = CONFIG.powers.shield.grace;
    this.audio.play('shield');
    this.particles.burst(this.player.x, 1.3, 0, 30, { speed: 5, up: 4, gravity: 6, life: 0.9, size: 0.14, color: '#ffd75e' });
    this.ui.popup('The amulet saved you!', this.gfx.width / 2, this.gfx.height * 0.4, 'power');
    return true;
  }

  get district() { return CONFIG.districts[this.districtIndex]; }

  /** Traffic numbers for this moment: this district's, sliding toward the next one's. */
  trafficProfile() {
    const Ds = CONFIG.districts;
    const a = Ds[this.districtIndex];
    const b = Ds[Math.min(this.districtIndex + 1, Ds.length - 1)];
    const t = Number.isFinite(a.length) ? clamp01((this.distance - this.districtStart) / a.length) : 0;
    const pr = this.profile;
    for (const k of ['gap', 'two', 'change', 'moto', 'bus', 'van', 'ramp', 'police']) pr[k] = a[k] + (b[k] - a[k]) * t;
    return pr;
  }

  enterDistrict(index) {
    this.districtIndex = index;
    this.districtStart = this.distance;
    const B = CONFIG.districtBonus;
    this.timeLeft += B.time;
    this.addCoins(B.coins);
    this.audio.play('district');
    this.rig.addShake(0.15);
    this.particles.burst(this.player.x, 2.4, -2, 30, { speed: 5, up: 6, gravity: 9, life: 1.2, size: 0.15, color: '#ffcf2e' });
    this.hud.showDistrict(this.district, index, CONFIG.districts.length, `+${B.time}s  +${B.coins} coins`);
  }

  /** ?debug only: jump to a district (0-based) mid-run. */
  debugDistrict(i) {
    if (this.state === 'playing') this.enterDistrict(Math.max(0, Math.min(CONFIG.districts.length - 1, i)));
  }
  get relSpeed() { return this.speed - CONFIG.traffic.speed; }

  startRun({ daily = false } = {}) {
    // Seed the run first: every random choice after this follows the seed.
    this.daily = daily ? todayUTC() : null;
    this.rig.setCrashCam(false);
    this.crashSlow = 0;
    if (this.daily) seedRandom(`tuktuk-${this.daily}`);
    else unseedRandom();
    this.applyTukTuk();
    this.resetRun();
    this.player.reset();
    this.traffic.reset();
    this.delivery.reset();
    this.obstacles.reset();
    this.pickups.reset();
    this.stunts.reset();
    this.police.reset();
    this.passengers.reset();
    this.director.reset();
    this.missions.startRun();
    this.speed = CONFIG.speed.start;
    this.traffic.prepopulate(this.trafficProfile(), this.avoid);
    this.particles.clear();
    this.player.setPassenger(false);
    this.timeScale = 1;
    this.slowTimer = 0;
    this.dayTimeOverride = null;
    this.dayCycle.set(CONFIG.dayCycle.start); // not last run's night (Loy Krathong would fire at once)
    this.state = 'playing';
    this.hud.showHud();
    this.hud.setStuntPrompt(null);
    this.hud.setChase(null);
    this.tips.startRun();
    this.hud.showDistrict(this.district, 0, CONFIG.districts.length, this.daily ? `Daily challenge ${this.daily}: same road for everyone` : 'Sawasdee! Drive safe.');
    this.hud.setDaily(Boolean(this.daily));
    // Race your best run (the daily challenge has its own ghost, for today only).
    const ghostData = this.daily ? this.save.get('ghost-daily', null) : this.save.get('ghost-best', null);
    this.ghost.start(this.daily && ghostData && ghostData.date !== this.daily ? null : ghostData, this.player.ghostGeometry());
    this.platform.gameplayStart();
  }

  async playAgain() {
    // Short lock after the screen appears so a panicked swipe/tap can't skip it.
    if (this.state !== 'over' || this.overDelay > 0 || this.time - this.overShownAt < 0.3) return;
    this.state = 'restarting'; // ignore extra presses while the ad runs
    await this.platform.showMidgameAd();
    this.startRun({ daily: Boolean(this.daily) });
  }

  /** What the missions look at. */
  runStats() {
    return {
      distance: this.distance,
      deliveries: this.deliveries,
      bestCombo: this.bestCombo,
      closeCalls: this.nearMissCount,
      coins: this.coins,
      district: this.districtIndex,
      honks: this.honks,
      twoWheels: this.twoWheels,
      jumps: this.jumps,
      spins: this.spins,
      smashes: this.smashes,
      escapes: this.escapes,
      photos: this.photos,
      merits: this.merits,
      arches: this.arches,
      lanterns: this.lanternsCaught,
      dogs: this.dogs,
      obstacles: this.obstaclesPassed,
    };
  }

  gameOver(reason, title = null) {
    this.state = 'over';
    this.player.object.visible = true; // in case it was blinking
    this.hud.setPowers(null);
    this.hud.setStuntPrompt(null);
    this.hud.setChase(null);
    this.tips.stop();
    this.hud.hideHaggle();
    this.hud.setRidePrompt(null);
    this.passengers.reset();
    this.rig.wobble = 0;
    if (this.police.active) this.police.finish();
    this.stunts.land();
    this.player.leanTarget = 0;
    this.overReason = reason;
    this.platform.gameplayStop();
    if (reason === 'crash') {
      // Crash cam: a moment of slow motion from a low side angle.
      this.crashSlow = CONFIG.crashCam.slowSeconds;
      this.rig.setCrashCam(true, this.player.x <= 0 ? 1 : -1); // look from the open side of the road
      this.speed = -4; // bounce back off the car instead of sliding into it
      this.player.kick(0.35);
      this.rig.addShake(1);
      this.audio.play('crash');
      this.buzz([60, 40, 120]);
      const p = this.player.object.position;
      this.particles.burst(p.x, 0.9, p.z - 1.4, 26, { speed: 7, up: 5, gravity: 14, life: 0.7, size: 0.13, color: '#ffb02e' });
      // smaller puffs: the crash cam is close, big cubes would read as grey blocks
      this.particles.burst(p.x, 0.6, p.z - 1.2, 10, { speed: 2.5, up: 1.5, life: 1.0, size: 0.22, grow: 0.45, color: '#6b6e75' });
    }
    this.timeScale = 1;
    this.slowTimer = 0;
    this.player.setPassenger(false);

    // Missions: a last check with the final numbers, then lifetime totals and refills.
    for (const m of this.missions.check(this.runStats())) this.onMissionDone(m);
    const missionsDone = this.missions.endRun(this.runStats());

    const score = Math.floor(this.distance) + this.coins * CONFIG.score.coinValue;
    const prevBest = this.bestScore;
    const isNewBest = score > prevBest;
    if (isNewBest) this.save.set('bestScore', score);
    if (this.districtIndex > this.bestDistrict) this.save.set('bestDistrict', this.districtIndex);
    this.finishOnline(score);
    const totalCoins = this.totalCoins + this.coins;
    this.save.set('totalCoins', totalCoins);

    this.result = {
      reason,
      title,
      missions: missionsDone,
      score,
      best: Math.max(score, prevBest),
      isNewBest,
      distance: this.distance,
      deliveries: this.deliveries,
      nearMisses: this.nearMissCount,
      bestCombo: this.bestCombo,
      district: `${this.district.name} (${this.districtIndex + 1}/${CONFIG.districts.length})`,
      coins: this.coins,
      totalCoins,
    };
    this.result.canAffordNew = this.garage.canAffordNew();
    this.result.daily = this.daily;
    this.overDelay = 0.7; // let the crash land before covering it with the results
    this.hud.update(this.hudState());
  }

  // ---------------------------------------------------------------- frame
  update(realDt) {
    if (this.hornCooldown > 0) this.hornCooldown = Math.max(0, this.hornCooldown - realDt);
    if (this.hornMinTime > 0) this.hornMinTime -= realDt;
    if (this.hornHeld && this.hornCooldown <= 0) this.honk(); // still holding: honk again
    const hornOn = (this.hornHeld || this.hornMinTime > 0) && this.state !== 'paused' && !this.platform.isAdRunning();
    // The equipped horn sounds while held; browsing horns in the garage plays a preview.
    const preview = this.hornPreview && this.hornPreview.t > 0 ? this.hornPreview : null;
    if (preview) preview.t -= realDt;
    for (const h of CONFIG.horns) {
      const on = (hornOn && h.id === this.garage.hornId) || (preview !== null && h.id === preview.id);
      this.audio.setLoop(`horn-${h.id}`, { on });
    }
    this.audio.setLoop('radio', { station: CONFIG.radio.stations[this.radioIndex].id });
    this.audio.setLoop('siren', { on: this.police.active && this.state === 'playing' });
    // Close-call slow motion: the world runs slower for a moment, timed in REAL seconds
    // so the slow motion itself can't stretch. Camera shake keeps real time too.
    if (this.crashSlow > 0) {
      this.crashSlow -= realDt;
      this.timeScale = CONFIG.crashCam.slowScale;
    } else if (this.state === 'playing' && this.tips.update(realDt, this)) {
      this.timeScale = CONFIG.tips.slowScale; // a new coach tip: slow down so it can be read
    } else if (this.state === 'playing' && this.passengers.haggle) {
      // Haggling: the world nearly stops while the needle sweeps (real time).
      this.passengers.updateHaggle(realDt);
      if (this.passengers.haggle) {
        this.timeScale = CONFIG.haggle.slowScale;
        this.hud.updateHaggle(this.passengers.haggle.needle, this.passengers.price(this.passengers.haggle.needle).baht);
      }
    } else if (this.slowTimer > 0) {
      this.slowTimer -= realDt;
      this.timeScale = CONFIG.nearMiss.slowScale;
    } else {
      this.timeScale += (1 - this.timeScale) * (1 - Math.exp(-10 * realDt));
    }
    const dt = realDt * this.timeScale;
    this.time += dt;

    if (this.state === 'playing') this.updatePlaying(dt);
    else if (this.state === 'start' || this.state === 'garage') this.speed = CONFIG.speed.attract;
    else if (this.state === 'over' && this.overDelay > 0) {
      this.speed *= Math.exp(-8 * dt);
      this.overDelay -= dt;
      if (this.overDelay <= 0) {
        this.hud.showOver(this.result);
        this.captureCard(); // freeze this frame for the share card
        if (this.result.isNewBest) {
          this.platform.happytime(); // a special moment for the portal (used sparingly)
          // Celebrate a new best: fanfare + gold confetti above the tuk-tuk.
          this.audio.play('delivered');
          this.particles.burst(this.player.x, 2.5, -1, 40, { speed: 5, up: 7, gravity: 9, life: 1.4, size: 0.16, color: '#ffcf2e' });
          this.particles.burst(this.player.x, 2.5, -1, 20, { speed: 4, up: 6, gravity: 9, life: 1.4, size: 0.14, color: '#ff7ad9' });
        }
        this.overShownAt = this.time;
      }
    }
    else this.speed *= Math.exp(-8 * dt); // game over: world brakes to a stop

    const sf = clamp01((this.speed - CONFIG.speed.start) / (CONFIG.speed.max - CONFIG.speed.start));
    this.road.update(dt, this.speed);
    // Outside play, cars move with the road (everyone stops together after a crash).
    if (this.state !== 'playing') {
      this.traffic.update(dt, this.speed, 0, false);
      this.obstacles.update(dt, this.speed, this.traffic, this.district, this.player, false);
      this.pickups.update(dt, this.time, this.state === 'over' ? this.speed : 0, this.speed, this.traffic, this.player, { spawning: false });
    }
    // Storm and Loy Krathong (run in every state so the weather fades out after a run).
    const playing = this.state === 'playing';
    for (const ev of this.director.update(dt, { distance: this.distance, district: this.district, night: this.dayCycle.night, worldSpeed: Math.max(0, this.speed), playing })) {
      if (playing) this.onDirectorEvent(ev);
    }
    if (this.thunderIn > 0) {
      this.thunderIn -= realDt;
      if (this.thunderIn <= 0) { this.audio.play('thunder'); this.rig.addShake(0.15); }
    }
    // Wet road: steering gets sluggish in the storm.
    const baseSpring = (this.perk && this.perk.laneSpring) || CONFIG.player.laneSpring;
    this.player.laneSpring = baseSpring * (1 - (1 - CONFIG.events.storm.steering) * this.director.weather);
    this.audio.setLoop('rain', { level: this.director.weather });

    this.player.update(dt, this.time, sf, this.speed);
    if (this.state !== 'playing') {
      this.police.update(dt, this.player, this.traffic, this.obstacles);
      if (this.stunts.airborne) { this.stunts.update(dt); this.stunts.take(); } // fall back to the road
    }
    this.rig.update(realDt, this.player.x, sf, this.player.air);
    this.updateAtmosphere(dt, sf);
  }

  /** Time of day, exhaust smoke, particles, speed lines and the engine sound. */
  updateAtmosphere(dt, sf) {
    const C = CONFIG.dayCycle;
    let t = C.attract;
    if (this.dayTimeOverride != null) t = this.dayTimeOverride;
    else if (this.state === 'garage') t = CONFIG.garage.dayTime;
    else if (this.state !== 'start') t = C.start + (1 - C.start) * clamp01(this.elapsed / C.seconds);
    this.dayCycle.set(t);
    this.dayCycle.setWeather(this.director.weather, this.director.lightning);
    this.dayCycle.update();
    this.player.setNight(this.dayCycle.night);

    const moving = this.speed > 1;
    if (moving && !this.lowFx && this.state !== 'over' && this.state !== 'garage') { // no smoke clouding the showcase
      this.exhaustTimer -= dt * (0.6 + sf);
      if (this.exhaustTimer <= 0) {
        this.exhaustTimer += 1 / CONFIG.effects.exhaustPerSecond;
        const e = this.player.exhaustPosition(tmpVec);
        const night = this.dayCycle.night;
        this.particles.spawn(e.x, e.y, e.z, (Math.random() - 0.5) * 0.6, 0.5 + Math.random() * 0.4, 1.5, {
          life: 0.7, size: 0.12, grow: 0.55, color: night > 0.5 ? '#5b5f73' : '#c9c6bf',
        });
      }
    }
    this.particles.update(dt, Math.max(0, this.speed));

    const S = CONFIG.effects.speedLinesFrom;
    const nitro = this.state === 'playing' && this.powers.boost > 0;
    let lines = this.state === 'playing' ? clamp01((sf - S) / (1 - S)) + (this.slowTimer > 0 ? 0.4 : 0) + (nitro ? 0.8 : 0) : 0;
    if (this.lowFx) lines = 0; // Low graphics: no speed lines
    this.speedLines.update(dt, Math.max(0, this.speed), clamp01(lines));

    const idle = this.state === 'start' || this.state === 'garage';
    this.audio.setLoop('engine', { speed: idle ? 0.1 : sf + (this.boostMul - 1) * 0.8, on: this.state === 'playing' || idle });
  }

  updatePlaying(dt) {
    this.elapsed += dt;
    const S = CONFIG.speed;
    this.speedPenalty *= Math.exp(-1.5 * dt); // puddle slowdown wears off
    this.updatePowers(dt);
    this.speed = Math.min(S.max, S.start + S.rampPerSecond * this.elapsed) * (1 - this.speedPenalty) * this.boostMul * this.brakeMul;
    this.distance += this.speed * dt;

    if (this.distance - this.districtStart >= this.district.length) this.enterDistrict(this.districtIndex + 1);
    this.traffic.update(dt, this.relSpeed, this.trafficProfile(), true, this.avoid);

    this.stunts.update(dt);
    for (const ev of this.stunts.take()) if (this.onStuntEvent(ev)) return;

    const hit = checkTraffic(this.player, this.traffic.cars, this.nearMisses);
    if (hit && hit.kind === 'ramp' && Math.abs(this.player.x - hit.x) < 1.0 && !this.stunts.airborne) {
      hit.passed = true; // straight up the ramp: launch instead of a crash
      this.stunts.jump();
    } else if (hit) {
      if (this.invulnerable) this.smashCar(hit);
      else if (this.useShield()) this.smashCar(hit);
      else if (!this.god) {
        this.gameOver('crash');
        return;
      }
    }

    for (const ev of this.pickups.update(dt, this.time, this.relSpeed, this.speed, this.traffic, this.player, { magnet: this.powers.magnet > 0 })) {
      if (ev.type === 'coin') this.addCoins(this.powers.double > 0 ? 2 : 1);
      else if (ev.type === 'lantern') this.onLantern();
      else this.activatePower(ev.kind, ev.x, ev.z);
    }
    for (const car of this.nearMisses) this.onNearMiss(car);

    for (const ev of this.obstacles.update(dt, this.speed, this.traffic, this.district, this.player, true)) {
      if (this.onObstacleEvent(ev)) return; // crashed
    }

    const chase = this.police.update(dt, this.player, this.traffic, this.obstacles);
    if (chase === 'busted') this.onBusted();
    else if (chase === 'escaped') {
      this.escapes++;
      this.addCoins(CONFIG.police.escapeCoins);
      this.audio.play('mission');
      this.ui.popup(`Escaped the police! +${CONFIG.police.escapeCoins}`, this.gfx.width / 2, this.gfx.height * 0.35, 'big');
    }
    this.hud.setChase(this.police.active ? { timeLeft: this.police.timeLeft, meter: this.police.meter } : null);

    this.hud.setGhost(this.ghost.update(this.elapsed, this.distance, this.player.x, this.player.air));

    this.missionTimer -= dt;
    if (this.missionTimer <= 0) {
      this.missionTimer = 0.25;
      for (const m of this.missions.check(this.runStats())) this.onMissionDone(m);
    }

    const events = this.delivery.update(dt, this.time, this.speed, this.relSpeed, this.player, this.traffic.cars);
    for (const ev of events) this.onDeliveryEvent(ev);
    this.passengers.update(dt);
    for (const ev of this.passengers.take()) this.onPassengerEvent(ev);
    this.rig.wobble = this.passengers.wobble;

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
      destination: this.destination,
      rider: this.passengers.ride ? this.passengers.ride.type.name : '',
      districtName: this.district.name,
      districtProgress: Number.isFinite(this.district.length) ? clamp01((this.distance - this.districtStart) / this.district.length) : 1,
    };
  }

  onDeliveryEvent(ev) {
    const D = CONFIG.delivery;
    const cx = this.gfx.width / 2;
    const cy = this.gfx.height * 0.36;
    switch (ev.type) {
      case 'pickedUp': {
        this.audio.play('pickup');
        const type = this.passengers.board();
        this.player.setPassenger(true, type.id);
        const list = D.destinations;
        this.destination = list[Math.floor(random() * list.length)];
        this.hud.showHaggle(type, this.destination);
        break;
      }
      case 'delivered': {
        const base = D.coins + (this.perk.deliveryCoins || 0) + Math.floor(ev.secondsLeft * D.coinsPerSecondLeft);
        const pay = this.passengers.payout(base, ev.secondsLeft, this.orderTime || D.orderTime);
        this.deliveries++;
        this.addCoins(pay.coins);
        if (pay.time) this.merits++;
        this.player.setPassenger(false);
        this.timeLeft += D.timeBonus + pay.time;
        this.particles.burst(this.player.x, 1.4, 0.6, 18, { speed: 4, up: 5, gravity: 9, life: 0.9, size: 0.14, color: '#ffcf2e' });
        this.audio.play('delivered');
        this.rig.addShake(0.2);
        this.hud.setRidePrompt(null);
        const notes = pay.notes.length ? `  (${pay.notes.join(', ')})` : '';
        this.ui.popup(`Khop khun! +${pay.coins}  +${D.timeBonus + pay.time}s`, cx, cy, 'big');
        if (notes) this.ui.popup(notes.trim(), cx, cy + 40, '');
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
        this.passengers.reset();
        this.hud.setRidePrompt(null);
        this.player.setPassenger(false);
        this.ui.popup('Order failed', cx, cy, 'bad');
        break;
    }
  }

  /** Songkran: a bucket of water over the tuk-tuk (and the screen). */
  soak() {
    this.audio.play('splash');
    this.hud.splash();
    this.particles.burst(this.player.x, 2.2, -0.5, 26, { speed: 3, up: 3, gravity: 12, life: 0.8, size: 0.12, color: '#9fd8ff' });
  }

  onLantern() {
    const L = CONFIG.events.loyKrathong;
    this.lanternsCaught++;
    this.timeLeft += L.lanternTime;
    this.addCoins(L.lanternCoins);
    this.audio.play('shield');
    this.particles.burst(this.player.x, 2, -0.5, 16, { speed: 3, up: 4, gravity: 3, life: 1, size: 0.12, color: '#ffb347' });
    this.ui.popup(`Make a wish! +${L.lanternTime}s +${L.lanternCoins}`, this.gfx.width / 2, this.gfx.height * 0.36, 'power');
  }

  /** Storm and festival moments from the event director. */
  onDirectorEvent(ev) {
    const cx = this.gfx.width / 2;
    switch (ev.type) {
      case 'stormStart':
        this.storms = (this.storms || 0) + 1;
        this.ui.popup('Monsoon storm! Slippery road', cx, this.gfx.height * 0.3, 'warn');
        break;
      case 'thunder':
        this.hud.lightning();
        this.thunderIn = ev.delay;
        break;
      case 'loyStart':
        this.audio.play('district');
        this.pickups.lanternMode = true;
        this.hud.showDistrict({ name: 'Loy Krathong', thai: 'ลอยกระทง', fact: 'Sky lanterns fill the night. Catch one and make a wish!' }, -1, 0, '');
        break;
      case 'loyEnd':
        this.pickups.lanternMode = false;
        break;
    }
  }

  lockHaggle() {
    if (this.state === 'playing' && this.passengers.haggle) this.passengers.lock();
  }

  /** Haggle results and ride-rule moments. */
  onPassengerEvent(ev) {
    const cx = this.gfx.width / 2;
    const cy = this.gfx.height * 0.36;
    const PA = CONFIG.passengers;
    switch (ev.type) {
      case 'accepted': {
        this.hud.hideHaggle();
        const t = ev.passenger;
        this.orderTime = t.orderTime || CONFIG.delivery.orderTime;
        this.delivery.orderTimeLeft = this.orderTime;
        this.bestHaggle = Math.max(this.bestHaggle, ev.mul);
        this.audio.play(ev.timeout ? 'tick' : 'coin', { pitch: 0.8 + ev.mul * 0.3 });
        this.ui.popup(ev.timeout ? `Meter price: ฿${ev.baht}` : `Deal! ฿${ev.baht} (x${ev.mul.toFixed(1)})`, cx, cy, 'big');
        break;
      }
      case 'refused':
        this.hud.hideHaggle();
        this.audio.play('fail');
        this.delivery.cancel();
        this.player.setPassenger(false);
        this.ui.popup(`฿${ev.baht}?! Mai ao! (No way!) They walk off.`, cx, cy, 'bad');
        break;
      case 'photoStop':
        this.audio.play('tick');
        this.hud.setRidePrompt(`📷 ${ev.place}! Brake (↓) for a photo`);
        break;
      case 'photoTaken':
        this.photos++;
        this.addCoins(PA.photo.coins);
        this.audio.play('camera');
        this.hud.flash();
        this.hud.setRidePrompt(null);
        this.ui.popup(`Nice photo! +${PA.photo.coins}`, cx, cy, 'big');
        break;
      case 'photoMissed':
        this.hud.setRidePrompt(null);
        this.ui.popup('Missed the photo...', cx, cy, 'bad');
        break;
      case 'meritLost':
        this.ui.popup('The monk frowns at your horn... no merit', cx, cy, 'bad');
        break;
      case 'scold':
        this.audio.play('fail');
        this.ui.popup(`Yai: "Cha cha!" (slowly!) -${Math.round(PA.gentle.penalty * 100)}% fare`, cx, cy, 'bad');
        break;
    }
  }

  /** Returns true if the run ended. */
  onObstacleEvent(ev) {
    const O = CONFIG.obstacles;
    const o = ev.obstacle;
    const cx = this.gfx.width / 2;
    switch (ev.type) {
      case 'zoneStart':
        this.audio.play('tick');
        this.ui.popup(CONFIG.zones[ev.theme].title, cx, this.gfx.height * 0.3, 'warn');
        return false;
      case 'passed':
        if (o.kind !== 'arch') this.obstaclesPassed++;
        return false;
      case 'crowdSplash':
        if (Math.random() < CONFIG.events.songkran.splashChance) this.soak();
        return false;
      case 'hit':
        if (o.kind === 'ramp') {
          if (!this.stunts.airborne) this.stunts.jump();
          return false;
        }
        if (o.kind === 'arch') {
          this.arches++;
          this.addCoins(CONFIG.events.songkran.archCoins);
          this.soak();
          this.ui.popup(`Sanuk! +${CONFIG.events.songkran.archCoins}`, cx, this.gfx.height * 0.36, 'big');
          return false;
        }
        if (o.hard) {
          if (o.kind === 'elephant' && (this.invulnerable || this.useShield())) {
            this.ui.popup('Phew! The elephant barely noticed.', cx, this.gfx.height * 0.4, 'power');
            return false; // you squeeze past; nobody smashes an elephant
          }
          if (this.invulnerable || this.useShield()) {
            this.obstacles.launch(o, o.x >= this.player.x ? 1 : -1);
            this.audio.play('smash');
            this.rig.addShake(0.4);
            return false;
          }
          if (this.god) return false;
          const titles = { cart: 'Hit a food cart!', elephant: "You can't out-honk an elephant!" };
          this.gameOver('crash', titles[o.kind] || 'Crashed into roadworks!');
          return true;
        }
        if (this.invulnerable) { // nitro: splash through, no penalty
          if (o.kind === 'puddle') this.audio.play('splash');
          return false;
        }
        this.combo = 0;
        if (o.kind === 'puddle') {
          this.timeLeft = Math.max(0.1, this.timeLeft - O.puddle.time);
          this.speedPenalty = O.puddle.slow;
          this.audio.play('splash');
          this.rig.addShake(0.25);
          this.particles.burst(this.player.x, 0.3, -1.2, 24, { speed: 4, up: 5, gravity: 12, life: 0.7, size: 0.13, color: '#8cc8ee' });
          this.ui.popup(`Splash! -${O.puddle.time}s`, cx, this.gfx.height * 0.4, 'bad');
        } else {
          this.timeLeft = Math.max(0.1, this.timeLeft - O.dog.time);
          this.player.kick(0.18);
          this.audio.play('woof');
          this.ui.popup(`Woof! -${O.dog.time}s  (honk with H!)`, cx, this.gfx.height * 0.4, 'bad');
        }
        this.buzz(40);
        return false;
    }
    return false;
  }

  /** Power-up timers, nitro speed and flames, brake easing. */
  updatePowers(dt) {
    const pw = this.powers;
    for (const k of ['boost', 'magnet', 'double', 'grace']) {
      if (pw[k] > 0) {
        const before = pw[k];
        pw[k] = Math.max(0, pw[k] - dt);
        if (k === 'boost' && before > 0 && pw[k] === 0) pw.grace = Math.max(pw.grace, CONFIG.powers.boost.grace);
      }
    }
    const boostTarget = pw.boost > 0 ? CONFIG.powers.boost.speed : 1;
    this.boostMul += (boostTarget - this.boostMul) * (1 - Math.exp(-4 * dt));
    this.brakeTimer = Math.max(0, this.brakeTimer - dt);
    this.brakeCooldown = Math.max(0, this.brakeCooldown - dt);
    const brakeTarget = this.brakeTimer > 0 ? 1 - CONFIG.brake.strength - (this.upgradeBonus?.brakes || 0) : 1;
    this.brakeMul += (brakeTarget - this.brakeMul) * (1 - Math.exp(-(this.brakeTimer > 0 ? 9 : 4) * dt));

    if (pw.boost > 0) {
      this.rig.kickFov(9);
      this.obstacles.honk(); // nitro roar: dogs ahead scramble off the road
      this.flameTimer -= dt;
      if (this.flameTimer <= 0) {
        this.flameTimer = 0.025;
        const e = this.player.exhaustPosition(tmpVec);
        this.particles.spawn(e.x, e.y, e.z, (Math.random() - 0.5) * 0.8, 0.4, 3, {
          life: 0.35, size: 0.22, grow: -0.4, color: Math.random() < 0.5 ? '#ff7a1a' : '#ffd23f',
        });
      }
    }
    // Blink while invulnerable after the nitro or an amulet save.
    this.player.object.visible = !(pw.grace > 0 && Math.floor(pw.grace * 12) % 2 === 0);
    this.hud.setPowers(pw);
  }

  /** Two-wheel tricks, jumps and spins. Returns true if the run ended. */
  onStuntEvent(ev) {
    const S = CONFIG.stunts;
    const cx = this.gfx.width / 2;
    switch (ev.type) {
      case 'twoWheelUp': {
        this.twoWheels++;
        this.audio.play('screech');
        this.rig.addShake(0.2);
        this.ui.popup('TWO WHEELS!', cx, this.gfx.height * 0.42, 'combo');
        this.hud.setStuntPrompt(`Swerve ${ev.side < 0 ? '←' : '→'} to land`);
        break;
      }
      case 'twoWheelCoin':
        this.addCoins(this.powers.double > 0 ? 2 : 1);
        break;
      case 'twoWheelLand': {
        const bonus = ev.clean ? S.twoWheel.landBonus : 2;
        this.addCoins(bonus);
        this.audio.play('land');
        this.rig.addShake(0.25);
        this.ui.popup(ev.clean ? `Clean landing! +${bonus}` : `Landed +${bonus}`, cx, this.gfx.height * 0.42, 'big');
        this.hud.setStuntPrompt(null);
        break;
      }
      case 'tipover':
        this.hud.setStuntPrompt(null);
        if (this.invulnerable || this.useShield()) {
          this.ui.popup('Phew! Back on three wheels', cx, this.gfx.height * 0.42, 'power');
          break;
        }
        if (this.god) break;
        this.player.kick(0.8);
        this.gameOver('crash', 'Tipped over!');
        return true;
      case 'jump':
        this.jumps++;
        this.audio.play('jump');
        this.rig.addShake(0.2);
        this.ui.popup('AIRTIME!', cx, this.gfx.height * 0.3, 'power');
        if (this.jumps <= 2 && this.save.get('spinsEver', 0) < 3) this.hud.setStuntPrompt('Swipe ↑ to spin!');
        break;
      case 'spinStart':
        this.audio.play('spin');
        break;
      case 'spinDone': {
        this.spins++;
        this.save.set('spinsEver', (Number(this.save.get('spinsEver', 0)) || 0) + 1);
        this.addCoins(S.jump.spinCoins);
        this.ui.popup(`360! +${S.jump.spinCoins}`, cx, this.gfx.height * 0.36, 'combo');
        break;
      }
      case 'landed':
        this.audio.play('land');
        this.rig.addShake(0.35);
        this.hud.setStuntPrompt(null);
        this.particles.burst(this.player.x, 0.2, 0.5, 12, { speed: 3, up: 1.5, life: 0.5, size: 0.25, grow: 0.5, color: '#cfc8b8' });
        if (ev.sloppy) this.ui.popup('Sloppy landing', cx, this.gfx.height * 0.42, 'bad');
        break;
    }
    return false;
  }

  onBusted() {
    const PO = CONFIG.police;
    const lost = Math.floor(this.coins * PO.bustedCoins);
    this.coins -= lost;
    this.timeLeft = Math.max(0.5, this.timeLeft - PO.bustedTime);
    this.audio.play('fail');
    this.rig.addShake(0.5);
    this.buzz([40, 30, 40]);
    this.ui.popup(`BUSTED! -${PO.bustedTime}s  -${lost} coins`, this.gfx.width / 2, this.gfx.height * 0.38, 'bad');
  }

  onMissionDone(m) {
    this.audio.play('mission');
    this.hud.missionToast(m);
  }

  onNearMiss(car) {
    const N = CONFIG.nearMiss;
    this.nearMissCount++;
    // Chained close calls build a combo that multiplies the coins.
    const comboWindow = N.comboWindow + (this.perk.comboWindow || 0);
    this.combo = this.elapsed - this.lastNearMissAt < comboWindow ? Math.min(N.maxCombo, this.combo + 1) : 1;
    this.lastNearMissAt = this.elapsed;
    this.bestCombo = Math.max(this.bestCombo, this.combo);
    const coins = N.coins * this.combo;
    this.addCoins(coins);
    this.rig.addShake(N.shake);
    this.rig.kickFov(N.fovKick);
    this.slowTimer = N.slowSeconds; // newest close call restarts the slow motion
    this.audio.play('nearmiss', { combo: this.combo });
    this.buzz(15 + this.combo * 5);
    const mx = (this.player.x + car.mesh.position.x) / 2;
    this.particles.burst(mx, 1.2, 0, 8 + this.combo * 3, { speed: 3, up: 3, gravity: 6, life: 0.5, size: 0.1, color: this.combo > 1 ? '#ff7ad9' : '#ffe14d' });
    // Popup between the player and the car it just dodged.
    const p = this.toScreen(mx, 1.8, 0);
    this.ui.popup(this.combo > 1 ? `Close call x${this.combo}! +${coins}` : `+${coins} Close call!`, p.x, p.y, this.combo > 1 ? 'combo' : '');
  }

  addCoins(n) {
    this.coinFraction += n * (this.perk.coinBonus || 0);
    const extra = Math.floor(this.coinFraction);
    this.coinFraction -= extra;
    this.coins += n + extra;
    this.audio.play('coin', { pitch: 1 + Math.min(this.combo, 5) * 0.06 });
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
