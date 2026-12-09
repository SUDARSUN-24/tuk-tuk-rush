import { el } from '../core/ui.js';
import { CONFIG } from './config.js';

/**
 * Settings and How-to-play screens. Both open from the start screen or the pause screen
 * and go back to where they came from (the game handles that via onClose).
 */
function button(text, cls, fn) {
  const b = el('button', cls, text);
  b.type = 'button';
  b.addEventListener('click', (e) => { e.stopPropagation(); fn(); b.blur(); });
  return b;
}

export class SettingsScreen {
  /**
   * actions: { getVolume(bus), setVolume(bus, v), getStation(), nextStation(), getVibration(),
   *            setVibration(on), getGraphics(), setGraphics(mode), resetTips(), onClose() }
   */
  constructor(ui, actions) {
    this.a = actions;
    const root = el('div', 'settings');
    root.append(el('h2', 'menu-title text-shadow', 'Settings'));
    const list = el('div', 'settings-list');

    const slider = (label, bus) => {
      const row = el('label', 'set-row');
      const input = el('input', 'set-slider');
      input.type = 'range';
      input.min = '0';
      input.max = '100';
      input.step = '5';
      const value = el('span', 'set-value');
      input.addEventListener('input', () => {
        this.a.setVolume(bus, Number(input.value) / 100);
        value.textContent = `${input.value}%`;
      });
      row.append(el('span', 'set-label', label), input, value);
      return { row, sync: () => { input.value = String(Math.round(this.a.getVolume(bus) * 100)); value.textContent = `${input.value}%`; } };
    };
    this.sfx = slider('Sound effects', 'sfx');
    this.music = slider('Radio music', 'music');

    const choice = (label, fn) => {
      const row = el('div', 'set-row');
      const b = button('', 'btn btn-secondary set-choice', fn);
      row.append(el('span', 'set-label', label), b);
      return { row, b };
    };
    this.station = choice('Radio station', () => { this.a.nextStation(); this.sync(); });
    this.vibration = choice('Vibration', () => { this.a.setVibration(!this.a.getVibration()); this.sync(); });
    const modes = ['auto', 'high', 'low'];
    this.graphics = choice('Graphics', () => {
      const i = modes.indexOf(this.a.getGraphics());
      this.a.setGraphics(modes[(i + 1) % modes.length]);
      this.sync();
    });
    const tipsRow = el('div', 'set-row');
    this.tipsMsg = el('span', 'set-value', '');
    tipsRow.append(el('span', 'set-label', 'Tutorial tips'), button('Show again', 'btn btn-secondary set-choice', () => {
      this.a.resetTips();
      this.tipsMsg.textContent = 'On';
    }), this.tipsMsg);

    list.append(this.sfx.row, this.music.row, this.station.row, this.vibration.row, this.graphics.row, tipsRow);
    root.append(list, el('div', 'key-hint', 'Graphics Auto lowers detail by itself if a phone struggles.'), button('Back', 'btn btn-secondary', () => this.a.onClose()));
    ui.addScreen('settings', root);
  }

  sync() {
    this.sfx.sync();
    this.music.sync();
    this.station.b.textContent = CONFIG.radio.stations.find((s) => s.id === this.a.getStation())?.name || 'Radio off';
    this.vibration.b.textContent = this.a.getVibration() ? 'On' : 'Off';
    this.graphics.b.textContent = { auto: 'Auto', high: 'High', low: 'Low (faster)' }[this.a.getGraphics()];
  }

  open() {
    this.tipsMsg.textContent = '';
    this.sync();
  }
}

/** All the rules on one scrollable page. */
const HOWTO = [
  ['Drive', 'Swipe ← → or use the arrow keys / A D to change lanes. Crash = game over; the timer running out also ends the run.'],
  ['Coins and score', 'Score = metres + 10 × coins. Close calls (swerving away just before a car), deliveries, coin trails, stunts and missions give coins.'],
  ['Deliveries', 'Drive through the green beam to pick up a passenger, haggle the fare (tap to lock the needle, too greedy and they walk), then reach the orange beam in time. Each passenger has a rule: tourists want photo stops (brake), monks hate the horn, grandma wants a gentle ride, office workers pay triple if you are fast.'],
  ['Horn', 'Hold HONK or H. The car ahead pulls over if it can, sleeping dogs wake up. Never honk at police: they chase you for 20 s, keep changing lanes to escape.'],
  ['Brake', 'Swipe ↓ or S / ↓: a short slowdown.'],
  ['Power-ups', 'Krating Daeng = nitro (smash through cars), amulet = one free crash, magnet pulls coins, x2 doubles them.'],
  ['Stunts', 'Swerve twice quickly to ride on two wheels, then swerve back to land (the same way again tips you over). Drive straight up a ramp truck to jump; swipe ↑ or W in the air to spin.'],
  ['Districts and events', 'Drive far enough to reach the next district: more traffic, more bonuses. Watch out for street-market and roadworks zones, monsoon storms (slippery!), Songkran water fights, Loy Krathong lanterns at night and the odd elephant (horns won\'t move it).'],
  ['Garage and missions', 'Spend coins on tuk-tuks, horns, styles and upgrades. Three missions at a time pay extra coins.'],
  ['Daily challenge', 'The same road for everyone today, perks off. Race the ghost of your best run.'],
  ['Keys', 'P pause · M mute · F radio · G garage · L leaderboard · H horn.'],
];

export class HowToScreen {
  constructor(ui, onClose) {
    const root = el('div', 'howto');
    root.append(el('h2', 'menu-title text-shadow', 'How to play'));
    const list = el('div', 'howto-list');
    for (const [title, text] of HOWTO) {
      const item = el('div', 'howto-item');
      item.append(el('div', 'howto-head', title), el('div', 'howto-text', text));
      list.append(item);
    }
    root.append(list, button('Back', 'btn btn-secondary', onClose));
    ui.addScreen('howto', root);
  }
}
