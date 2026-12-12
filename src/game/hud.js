import { el } from '../core/ui.js';

/**
 * All Tuk-Tuk Rush screens (DOM), built with the core UI helpers.
 * The HUD only writes to the DOM when a displayed value actually changes.
 * Writing text every frame would force needless style/layout work on phones.
 */
const ICONS = {
  soundOn: '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path fill="currentColor" d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round"/></svg>',
  soundOff: '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path fill="currentColor" d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16 9l6 6M22 9l-6 6" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
  gear: '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path fill="currentColor" d="M10.3 2h3.4l.5 2.6 1.8.8 2.2-1.5 2.4 2.4-1.5 2.2.8 1.8 2.6.5v3.4l-2.6.5-.8 1.8 1.5 2.2-2.4 2.4-2.2-1.5-1.8.8-.5 2.6h-3.4l-.5-2.6-1.8-.8-2.2 1.5-2.4-2.4 1.5-2.2-.8-1.8L2 13.7v-3.4l2.6-.5.8-1.8-1.5-2.2 2.4-2.4 2.2 1.5 1.8-.8zM12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z"/></svg>',
  radio: '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><rect x="3" y="8" width="18" height="12" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="15.5" cy="14" r="3" fill="currentColor"/><path d="M6 12h5M6 15.5h5M7 8l9-5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
  pause: '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="currentColor" d="M6 5h4v14H6zM14 5h4v14h-4z"/></svg>',
};

function iconButton(label, onClick) {
  const b = el('button', 'icon-btn');
  b.type = 'button';
  b.setAttribute('aria-label', label);
  b.addEventListener('click', (e) => {
    e.stopPropagation();
    onClick();
    b.blur(); // so Space/Enter go to the game, not this button
  });
  return b;
}

export class Hud {
  constructor(ui, { onMuteToggle, onPause, onPlayAgain, onGarage, onHorn, onHaggle, onRadio, onDaily, onLeaderboard, onShare, onSettings, onHowTo, onResume }) {
    this.ui = ui;
    this.last = {};

    // ---------- start ----------
    const start = el('div', 'start');
    const title = el('h1', 'title');
    title.setAttribute('aria-label', 'Bangkok Tuk-Tuk Rush');
    title.append(el('span', 'title-kicker', 'BANGKOK'), 'TUK-TUK', document.createElement('br'), 'RUSH');
    const hint = el('div', 'swipe-hint text-shadow');
    hint.append(el('span', '', '‹'), el('span', 'finger'), el('span', '', '›'));
    this.startBest = el('div', 'best-line text-shadow');
    const garageButton = () => {
      const b = el('button', 'btn btn-secondary garage-btn', 'Garage');
      b.type = 'button';
      const badge = el('span', 'badge', 'NEW');
      badge.hidden = true;
      b.append(badge);
      b.addEventListener('click', (e) => { e.stopPropagation(); onGarage(); });
      return { b, badge };
    };
    const startGarage = garageButton();
    this.startGarageBadge = startGarage.badge;
    // Daily challenge + leaderboard buttons.
    const actions = el('div', 'start-actions');
    const actionBtn = (text, fn, cls = '') => {
      const b = el('button', `btn btn-secondary ${cls}`, text);
      b.type = 'button';
      b.addEventListener('click', (e) => { e.stopPropagation(); fn(); });
      return b;
    };
    this.dailyBtn = actionBtn('Daily challenge', onDaily, 'daily-btn');
    this.installBtn = actionBtn('Install app', () => this.installFn && this.installFn(), 'install-btn');
    this.installBtn.hidden = true;
    this.lbStartBtn = actionBtn('Leaderboard', onLeaderboard);
    actions.append(this.dailyBtn, this.lbStartBtn, actionBtn('How to play', onHowTo), this.installBtn);
    this.missionList = el('div', 'missions');
    start.append(title, el('div', 'tap-to-start text-shadow', 'Tap to start'), hint, this.startBest, actions, startGarage.b, this.missionList);
    this.onLeaderboard = onLeaderboard;
    ui.addScreen('start', start);

    // ---------- HUD ----------
    const hud = el('div', 'hud');
    const row = el('div', 'hud-row');
    const stats = el('div', 'hud-stats');
    const coinChip = el('div', 'chip');
    this.coinChip = coinChip;
    coinChip.append(el('span', 'dot'));
    this.coins = el('span', '', '0');
    coinChip.append(this.coins);
    this.timerChip = el('div', 'chip timer');
    this.timer = el('span', '', '0');
    this.timerChip.append('⏱ ', this.timer);
    const distChip = el('div', 'chip');
    this.distance = el('span', '', '0 m');
    distChip.append(this.distance);
    stats.append(coinChip, this.timerChip, distChip);
    // Active power-ups: a chip each with a draining bar.
    this.powerRow = el('div', 'power-row');
    this.powerChips = {};
    for (const [key, label] of [['boost', 'NITRO'], ['magnet', 'MAGNET'], ['double', 'x2 COINS'], ['shield', 'AMULET']]) {
      const chip = el('div', `power-chip ${key}`);
      const bar = el('div', 'power-bar');
      chip.append(el('span', '', label), bar);
      chip.hidden = true;
      this.powerRow.append(chip);
      this.powerChips[key] = { chip, bar, last: -1 };
    }
    this.order = el('div', 'order text-shadow');
    this.order.hidden = true;
    row.append(stats);
    // District name + progress bar to the next district.
    const districtBar = el('div', 'district-bar');
    this.districtName = el('div', 'district-name text-shadow');
    const track = el('div', 'district-track');
    this.districtFill = el('div', 'district-fill');
    track.append(this.districtFill);
    districtBar.append(this.districtName, track);
    // Big banner when a district starts.
    this.banner = el('div', 'district-banner');
    this.banner.hidden = true;
    this.bannerStep = el('div', 'banner-step');
    this.bannerName = el('div', 'banner-name');
    this.bannerThai = el('div', 'banner-thai');
    this.bannerFact = el('div', 'banner-fact');
    this.bannerBonus = el('div', 'banner-bonus');
    this.banner.append(this.bannerStep, this.bannerName, this.bannerThai, this.bannerFact, this.bannerBonus);
    this.banner.addEventListener('animationend', () => { this.banner.hidden = true; });
    // Horn button (H on a keyboard), with a cooldown ring.
    this.hornBtn = el('button', 'horn-btn');
    this.hornBtn.type = 'button';
    this.hornBtn.setAttribute('aria-label', 'Horn (H)');
    this.hornBtn.textContent = 'HONK';
    // Hold to honk: press starts the horn, release (or the finger sliding off) stops it.
    this.hornBtn.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      e.preventDefault();
      this.hornBtn.setPointerCapture?.(e.pointerId);
      onHorn(true);
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      this.hornBtn.addEventListener(type, (e) => { e.stopPropagation(); onHorn(false); });
    }
    this.stuntPrompt = el('div', 'stunt-prompt');
    this.stuntPrompt.hidden = true;
    this.chaseChip = el('div', 'chase-chip');
    this.chaseText = el('span', '', '');
    this.chaseBar = el('div', 'chase-bar');
    const chaseTrack = el('div', 'chase-track');
    chaseTrack.append(this.chaseBar);
    this.chaseChip.append(this.chaseText, chaseTrack);
    this.chaseChip.hidden = true;
    // Haggle panel: who, where, a price bar with a sweeping needle; tap anywhere to lock.
    this.haggle = el('div', 'haggle');
    this.haggle.hidden = true;
    this.haggleWho = el('div', 'haggle-who');
    this.haggleIntro = el('div', 'haggle-intro');
    const bar = el('div', 'haggle-bar');
    this.haggleNeedle = el('div', 'haggle-needle');
    bar.append(this.haggleNeedle);
    this.hagglePrice = el('div', 'haggle-price');
    const lockBtn = el('button', 'btn haggle-btn', 'Deal!');
    lockBtn.type = 'button';
    lockBtn.addEventListener('pointerdown', (e) => { e.stopPropagation(); e.preventDefault(); onHaggle(); });
    this.haggle.append(this.haggleWho, this.haggleIntro, bar, this.hagglePrice, lockBtn, el('div', 'haggle-hint', 'Tap / Space to lock the price. Too greedy and they walk!'));
    this.ridePrompt = el('div', 'ride-prompt');
    this.ridePrompt.hidden = true;
    this.splashEl = el('div', 'water-splash');
    this.splashEl.hidden = true;
    this.splashEl.addEventListener('animationend', () => { this.splashEl.hidden = true; });
    this.boltEl = el('div', 'lightning-flash');
    this.boltEl.hidden = true;
    this.boltEl.addEventListener('animationend', () => { this.boltEl.hidden = true; });
    this.flashEl = el('div', 'camera-flash');
    this.flashEl.hidden = true;
    this.flashEl.addEventListener('animationend', () => { this.flashEl.hidden = true; });
    this.ghostChip = el('div', 'ghost-chip');
    this.ghostChip.hidden = true;
    this.tipEl = el('div', 'coach-tip');
    this.tipEl.hidden = true;
    this.toast = el('div', 'mission-toast');
    this.toast.hidden = true;
    this.toast.addEventListener('animationend', () => { this.toast.hidden = true; });
    districtBar.append(this.ghostChip);
    hud.append(row, this.powerRow, districtBar, this.order, this.banner, this.stuntPrompt, this.chaseChip, this.hornBtn, this.toast, this.haggle, this.ridePrompt, this.flashEl, this.splashEl, this.boltEl, this.tipEl);
    ui.addScreen('hud', hud);

    // ---------- pause ----------
    const pause = el('div', 'pause');
    const pauseBtns = el('div', 'start-actions');
    const pBtn = (text, fn, cls = 'btn btn-secondary') => {
      const b = el('button', cls, text);
      b.type = 'button';
      b.addEventListener('click', (e) => { e.stopPropagation(); fn(); });
      return b;
    };
    pauseBtns.append(pBtn('Settings', onSettings), pBtn('How to play', onHowTo));
    pause.append(el('h2', 'text-shadow', 'Paused'), pBtn('Resume', onResume, 'btn'), pauseBtns, el('div', 'key-hint', 'or tap anywhere / press P'));
    ui.addScreen('pause', pause);

    // ---------- game over ----------
    const over = el('div', 'over');
    this.overReason = el('h2', 'over-reason text-shadow');
    this.overScore = el('div', 'score-big text-shadow');
    this.newBest = el('div', 'new-best', 'NEW BEST!');
    this.overStats = el('div', 'over-stats');
    this.overMissions = el('div', 'over-missions');
    this.playAgainBtn = el('button', 'btn', 'Play again');
    this.playAgainBtn.type = 'button';
    this.playAgainBtn.addEventListener('click', (e) => { e.stopPropagation(); onPlayAgain(); });
    const overGarage = garageButton();
    this.onlineLine = el('div', 'online-line');
    this.overLbBtn = el('button', 'btn btn-secondary', 'Leaderboard');
    this.overLbBtn.type = 'button';
    this.overLbBtn.addEventListener('click', (e) => { e.stopPropagation(); onLeaderboard(); });
    this.overNameSlot = el('div', 'over-name-slot');
    this.overGarageBadge = overGarage.badge;
    this.unlockHint = el('div', 'unlock-hint', 'Enough coins for a new tuk-tuk!');
    over.append(
      this.overReason,
      el('div', 'score-label', 'Score'),
      this.overScore,
      this.newBest,
      this.overStats,
      this.overMissions,
      this.unlockHint,
      this.onlineLine,
      this.overNameSlot,
      this.playAgainBtn,
      (() => {
        const row = el('div', 'over-row');
        const share = el('button', 'btn btn-secondary', 'Share');
        this.shareBtn = share;
        share.type = 'button';
        share.addEventListener('click', (e) => { e.stopPropagation(); onShare(); });
        row.append(overGarage.b, this.overLbBtn, share);
        return row;
      })(),
      (this.overKeyHint = el('div', 'key-hint keys-only', 'Space / Enter: play again  ·  G: garage  ·  L: leaderboard')),
    );
    ui.addScreen('over', over);

    // ---------- ad placeholder ----------
    const ad = el('div', 'ad');
    ad.append(el('div', '', 'Ad break'), el('div', 'key-hint', 'placeholder: no real ads yet'));
    ui.addScreen('ad', ad);

    // ---------- corner buttons (always above screens) ----------
    const corner = el('div', 'corner-buttons');
    this.muteBtn = iconButton('Toggle sound', onMuteToggle);
    this.pauseBtn = iconButton('Pause', onPause);
    this.pauseBtn.innerHTML = ICONS.pause;
    this.radioBtn = iconButton('Radio (F)', onRadio);
    this.radioBtn.innerHTML = ICONS.radio;
    this.settingsBtn = iconButton('Settings', onSettings);
    this.settingsBtn.innerHTML = ICONS.gear;
    corner.append(this.pauseBtn, this.settingsBtn, this.radioBtn, this.muteBtn);
    ui.root.appendChild(corner);
  }

  /** Show the Install button (fn) or hide it (null). */
  offerInstall(fn) {
    this.installFn = fn;
    this.installBtn.hidden = !fn;
  }

  /** Hide what this host doesn't allow (e.g. on CrazyGames: own leaderboard, share link). */
  setHostFeatures(f) {
    for (const b of [this.lbStartBtn, this.overLbBtn]) b.hidden = !f.onlineLeaderboard;
    if (this.shareBtn) this.shareBtn.hidden = !f.share;
    if (!f.onlineLeaderboard) this.overKeyHint.textContent = 'Space / Enter: play again  ·  G: garage';
  }

  attachNameBox(box) {
    this.nameBox = box;
    this.overNameSlot.append(box.root);
    this.overNameSlot.hidden = true;
  }

  /** Results screen: online rank / errors; askName shows the name box. */
  setOnline(text, good = false, askName = false) {
    this.onlineLine.textContent = text;
    this.onlineLine.classList.toggle('good', good);
    this.overNameSlot.hidden = !askName;
    if (askName) this.nameBox.fill();
  }

  setDaily(on) { this.dailyRun = on; this.last.district = null; }

  /** Metres ahead (+) or behind (-) your best run's ghost, or null. */
  setGhost(gap) {
    if (gap === null) { if (!this.ghostChip.hidden) this.ghostChip.hidden = true; return; }
    const m = Math.round(gap);
    const t = m >= 0 ? `+${m} m vs best` : `${m} m vs best`;
    if (this.last.ghost !== t) {
      this.last.ghost = t;
      this.ghostChip.hidden = false;
      this.ghostChip.textContent = t;
      this.ghostChip.classList.toggle('behind', m < 0);
    }
  }

  setRadio(station) {
    this.radioBtn.classList.toggle('off', station.id === 'off');
    this.radioBtn.setAttribute('aria-label', `Radio: ${station.name} (F)`);
  }

  setMuted(muted) {
    this.muteBtn.innerHTML = muted ? ICONS.soundOff : ICONS.soundOn;
    this.muteBtn.setAttribute('aria-pressed', String(muted));
  }

  showStart(best, totalCoins = 0, canAffordNew = false, furthest = '') {
    this.startGarageBadge.hidden = !canAffordNew;
    const parts = [];
    if (best > 0) parts.push(`Best: ${best}`);
    if (furthest) parts.push(`Furthest: ${furthest}`);
    if (totalCoins > 0) parts.push(`Coins: ${totalCoins}`);
    this.startBest.textContent = parts.join('  ·  ');
    this.ui.show('start');
    this.pauseBtn.hidden = true;
  }

  showHud() {
    this.last = {};
    this.ui.show('hud');
    this.pauseBtn.hidden = false;
  }

  showPause(visible) {
    this.ui.toggle('pause', visible);
    this.pauseBtn.hidden = visible;
  }

  /** District banner: "District 2 of 5 / Yaowarat / เยาวราช / fact / bonus". */
  showDistrict(district, index, total, bonus) {
    this.bannerStep.textContent = index < 0 ? 'Festival' : `District ${index + 1} of ${total}`;
    this.bannerName.textContent = district.name;
    this.bannerThai.textContent = district.thai;
    this.bannerFact.textContent = district.fact;
    this.bannerBonus.textContent = bonus;
    this.banner.hidden = false;
    this.banner.style.animation = 'none';
    void this.banner.offsetWidth; // restart the CSS animation
    this.banner.style.animation = '';
  }

  /** Start screen: the three active missions with progress and reward. */
  setMissions(list) {
    this.missionList.replaceChildren(el('div', 'missions-title', 'Missions'));
    for (const m of list) {
      const row = el('div', 'mission');
      const coin = el('span', 'mission-reward');
      coin.append(el('span', 'dot'), ` ${m.reward}`);
      const prog = m.run ? '' : `${Math.floor(m.progress)}/${m.target}`;
      row.append(el('span', 'mission-text', m.text), el('span', 'mission-progress', prog), coin);
      this.missionList.append(row);
    }
  }

  /** Mid-run "Mission complete" toast. */
  missionToast(m) {
    this.toast.replaceChildren(el('b', '', 'Mission complete! '), `${m.text}  `, el('span', 'toast-reward', `+${m.reward}`));
    this.toast.hidden = false;
    this.toast.style.animation = 'none';
    void this.toast.offsetWidth;
    this.toast.style.animation = '';
  }

  /** pw = { boost, magnet, double (seconds left), shield (bool) } or null to hide all. */
  setPowers(pw) {
    const max = { boost: 6, magnet: 12, double: 14 };
    for (const [key, c] of Object.entries(this.powerChips)) {
      const v = !pw ? 0 : key === 'shield' ? (pw.shield ? 1 : 0) : pw[key];
      const shown = v > 0;
      if (c.chip.hidden === shown) c.chip.hidden = !shown;
      if (shown && key !== 'shield') {
        const pct = Math.round(Math.min(1, v / max[key]) * 50) * 2; // 2 % steps: few DOM writes
        if (pct !== c.last) { c.last = pct; c.bar.style.width = `${pct}%`; }
      }
    }
  }

  showHaggle(type, destination) {
    this.haggleWho.textContent = `${type.name} → ${destination}`;
    this.haggleIntro.textContent = type.intro;
    this.haggle.hidden = false;
    this.last.needle = null;
  }

  updateHaggle(needle, baht) {
    const left = `${Math.round(needle * 100)}%`;
    if (this.last.needle !== left) {
      this.last.needle = left;
      this.haggleNeedle.style.left = left;
      this.hagglePrice.textContent = `฿${baht}`;
    }
  }

  hideHaggle() { this.haggle.hidden = true; }

  setRidePrompt(text) {
    if (this.last.ride === text) return;
    this.last.ride = text;
    this.ridePrompt.hidden = !text;
    if (text) this.ridePrompt.textContent = text;
  }

  /** Songkran: water drops all over the screen, running off. */
  splash() { this.replay(this.splashEl); }

  lightning() { this.replay(this.boltEl); }

  replay(node) {
    node.hidden = false;
    node.style.animation = 'none';
    void node.offsetWidth;
    node.style.animation = '';
  }

  /** Camera flash for a tourist photo. */
  flash() {
    this.flashEl.hidden = false;
    this.flashEl.style.animation = 'none';
    void this.flashEl.offsetWidth;
    this.flashEl.style.animation = '';
  }

  /** Coach tip (tutorial) text, or null to hide. */
  setTip(text) {
    this.tipEl.hidden = !text;
    if (text) this.tipEl.textContent = text;
  }

  setStuntPrompt(text) {
    if (this.last.stunt === text) return;
    this.last.stunt = text;
    this.stuntPrompt.hidden = !text;
    if (text) this.stuntPrompt.textContent = text;
  }

  /** Police chase: seconds left and the "busted" meter (0..1), or null to hide. */
  setChase(c) {
    if (!c) { if (!this.chaseChip.hidden) this.chaseChip.hidden = true; this.last.chase = null; return; }
    this.chaseChip.hidden = false;
    const t = `POLICE! ${Math.ceil(c.timeLeft)}s`;
    if (this.last.chase !== t) { this.last.chase = t; this.chaseText.textContent = t; }
    const pct = `${Math.round(c.meter * 50) * 2}%`;
    if (this.last.chaseBar !== pct) { this.last.chaseBar = pct; this.chaseBar.style.width = pct; }
  }

  hornHeld(on) {
    this.hornBtn.classList.toggle('held', on);
  }

  /** Grey the horn button out and refill it over the cooldown. */
  hornUsed(seconds) {
    const b = this.hornBtn;
    b.style.setProperty('--cool', `${seconds}s`);
    b.classList.remove('cooling');
    void b.offsetWidth;
    b.classList.add('cooling');
  }

  showAd(visible) {
    this.ui.toggle('ad', visible);
  }

  /** Cheap per-frame update: touches the DOM only when text changes. */
  update({ coins, timeLeft, lowTime, distance, orderState, orderTimeLeft, destination, rider, districtName, districtProgress }) {
    this.set('district', this.districtName, this.dailyRun ? `★ Daily · ${districtName}` : districtName);
    const pct = `${Math.round(districtProgress * 100)}%`;
    if (this.last.pct !== pct) {
      this.last.pct = pct;
      this.districtFill.style.width = pct;
    }
    if (this.set('coins', this.coins, String(coins)) && coins > 0) {
      // Restart the pop animation (removing the class + a reflow lets it replay).
      this.coinChip.classList.remove('pop');
      void this.coinChip.offsetWidth;
      this.coinChip.classList.add('pop');
    }
    this.set('timer', this.timer, String(Math.ceil(timeLeft)));
    this.set('distance', this.distance, `${Math.floor(distance)} m`);
    const low = timeLeft < lowTime;
    if (this.last.low !== low) {
      this.last.low = low;
      this.timerChip.classList.toggle('low', low);
    }

    let orderText = '';
    if (orderState === 'pickup') orderText = 'Pick up the passenger!';
    else if (orderState === 'carrying') orderText = `${rider ? `${rider}: to` : 'To'} ${destination}! ${Math.ceil(orderTimeLeft)}s`;
    if (this.last.order !== orderText) {
      this.last.order = orderText;
      this.order.textContent = orderText;
      this.order.hidden = !orderText;
      this.order.className = `order text-shadow ${orderState === 'carrying' ? 'dropoff' : 'pickup'}`;
    }
  }

  /** Returns true when the text actually changed. */
  set(key, node, text) {
    if (this.last[key] === text) return false;
    const first = !(key in this.last);
    this.last[key] = text;
    node.textContent = text;
    return !first;
  }

  showOver({ reason, title, missions = [], score, best, isNewBest, distance, district, deliveries, nearMisses, bestCombo, coins, totalCoins, canAffordNew }) {
    this.unlockHint.hidden = !canAffordNew;
    this.overGarageBadge.hidden = !canAffordNew;
    this.overReason.textContent = title || (reason === 'crash' ? 'Crashed!' : 'Out of time!');
    this.overMissions.replaceChildren();
    for (const m of missions) this.overMissions.append(el('div', 'over-mission', `✓ ${m.text}  +${m.reward}`));
    this.overScore.textContent = String(score);
    this.newBest.hidden = !isNewBest;
    this.overStats.replaceChildren();
    const rows = [
      ['Best', best],
      ['Distance', `${Math.floor(distance)} m`],
      ['District', district],
      ['Deliveries', deliveries],
      ['Close calls', nearMisses],
      ['Best combo', bestCombo > 1 ? `x${bestCombo}` : '-'],
      ['Coins this run', coins],
      ['Coins to spend', totalCoins],
    ];
    for (const [label, value] of rows) this.overStats.append(el('span', '', label), el('span', '', String(value)));
    this.ui.show('over');
    this.pauseBtn.hidden = true;
  }
}
