import { el } from '../core/ui.js';

/**
 * All Tuk-Tuk Rush screens (DOM), built with the core UI helpers.
 * The HUD only writes to the DOM when a displayed value actually changes.
 * Writing text every frame would force needless style/layout work on phones.
 */
const ICONS = {
  soundOn: '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path fill="currentColor" d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round"/></svg>',
  soundOff: '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path fill="currentColor" d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16 9l6 6M22 9l-6 6" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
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
  constructor(ui, { onMuteToggle, onPause, onPlayAgain, onGarage }) {
    this.ui = ui;
    this.last = {};

    // ---------- start ----------
    const start = el('div', 'start');
    const title = el('h1', 'title');
    title.append('TUK-TUK', document.createElement('br'), 'RUSH');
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
    start.append(title, el('div', 'tap-to-start text-shadow', 'Tap to start'), hint, this.startBest, startGarage.b);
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
    this.order = el('div', 'order text-shadow');
    this.order.hidden = true;
    row.append(stats);
    hud.append(row, this.order);
    ui.addScreen('hud', hud);

    // ---------- pause ----------
    const pause = el('div', 'pause');
    pause.append(el('h2', 'text-shadow', 'Paused'), el('div', 'tap-to-start text-shadow', 'Tap to resume'));
    ui.addScreen('pause', pause);

    // ---------- game over ----------
    const over = el('div', 'over');
    this.overReason = el('h2', 'over-reason text-shadow');
    this.overScore = el('div', 'score-big text-shadow');
    this.newBest = el('div', 'new-best', 'NEW BEST!');
    this.overStats = el('div', 'over-stats');
    this.playAgainBtn = el('button', 'btn', 'Play again');
    this.playAgainBtn.type = 'button';
    this.playAgainBtn.addEventListener('click', (e) => { e.stopPropagation(); onPlayAgain(); });
    const overGarage = garageButton();
    this.overGarageBadge = overGarage.badge;
    this.unlockHint = el('div', 'unlock-hint', 'Enough coins for a new tuk-tuk!');
    over.append(
      this.overReason,
      el('div', 'score-label', 'Score'),
      this.overScore,
      this.newBest,
      this.overStats,
      this.unlockHint,
      this.playAgainBtn,
      overGarage.b,
      el('div', 'key-hint', 'Space / Enter: play again  ·  G: garage'),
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
    corner.append(this.pauseBtn, this.muteBtn);
    ui.root.appendChild(corner);
  }

  setMuted(muted) {
    this.muteBtn.innerHTML = muted ? ICONS.soundOff : ICONS.soundOn;
    this.muteBtn.setAttribute('aria-pressed', String(muted));
  }

  showStart(best, totalCoins = 0, canAffordNew = false) {
    this.startGarageBadge.hidden = !canAffordNew;
    const parts = [];
    if (best > 0) parts.push(`Best: ${best}`);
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

  showAd(visible) {
    this.ui.toggle('ad', visible);
  }

  /** Cheap per-frame update: touches the DOM only when text changes. */
  update({ coins, timeLeft, lowTime, distance, orderState, orderTimeLeft }) {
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
    else if (orderState === 'carrying') orderText = `Deliver! ${Math.ceil(orderTimeLeft)}s`;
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

  showOver({ reason, score, best, isNewBest, distance, deliveries, nearMisses, bestCombo, coins, totalCoins, canAffordNew }) {
    this.unlockHint.hidden = !canAffordNew;
    this.overGarageBadge.hidden = !canAffordNew;
    this.overReason.textContent = reason === 'crash' ? 'Crashed!' : 'Out of time!';
    this.overScore.textContent = String(score);
    this.newBest.hidden = !isNewBest;
    this.overStats.replaceChildren();
    const rows = [
      ['Best', best],
      ['Distance', `${Math.floor(distance)} m`],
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
