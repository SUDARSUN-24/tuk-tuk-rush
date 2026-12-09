import { el } from '../core/ui.js';
import { CONFIG, tuktukById } from './config.js';

/**
 * The garage: which tuk-tuks the player owns, which one they drive, and the screen to
 * buy and choose them. Coins are the saved `totalCoins` balance; buying spends them.
 *
 * Save keys: 'ownedTuktuks' (array of ids) and 'tuktuk' (selected id). Both are checked
 * on load, so a hand-edited or old save can never select a tuk-tuk that isn't owned.
 */
export class Garage {
  constructor(ui, save, { onPreview, onBuy, onClose, onDenied }) {
    this.ui = ui;
    this.save = save;
    Object.assign(this, { onPreview, onBuy, onClose, onDenied });

    const owned = this.save.get('ownedTuktuks', []);
    this.owned = new Set((Array.isArray(owned) ? owned : []).filter((id) => CONFIG.tuktuks.some((t) => t.id === id)));
    this.owned.add(CONFIG.tuktuks[0].id); // the first one is free
    const selected = this.save.get('tuktuk', CONFIG.tuktuks[0].id);
    this.selectedId = this.owned.has(selected) ? selected : CONFIG.tuktuks[0].id;
    this.index = 0;

    this.build();
  }

  get coins() { return Number(this.save.get('totalCoins', 0)) || 0; }
  get selected() { return tuktukById(this.selectedId); }
  get current() { return CONFIG.tuktuks[this.index]; }

  /** True if some tuk-tuk is not owned yet but the balance can pay for it. */
  canAffordNew() {
    const coins = this.coins;
    return CONFIG.tuktuks.some((t) => !this.owned.has(t.id) && t.price <= coins);
  }

  build() {
    const root = el('div', 'garage');

    const top = el('div', 'garage-top');
    top.append(el('h2', 'garage-title text-shadow', 'Garage'));
    const coinChip = el('div', 'chip');
    coinChip.append(el('span', 'dot'));
    this.coinText = el('span', '', '0');
    coinChip.append(this.coinText);
    top.append(coinChip);

    const panel = el('div', 'garage-panel');
    const nav = el('div', 'garage-nav');
    const arrow = (text, label, dir) => {
      const b = el('button', 'arrow-btn', text);
      b.type = 'button';
      b.setAttribute('aria-label', label);
      b.addEventListener('click', (e) => { e.stopPropagation(); this.step(dir); b.blur(); });
      return b;
    };
    const info = el('div', 'garage-info');
    this.nameText = el('div', 'garage-name');
    this.perkText = el('div', 'garage-perk');
    this.dots = el('div', 'garage-dots');
    this.dotNodes = CONFIG.tuktuks.map(() => this.dots.appendChild(el('span')));
    info.append(this.nameText, this.perkText, this.dots);
    nav.append(arrow('‹', 'Previous tuk-tuk', -1), info, arrow('›', 'Next tuk-tuk', 1));

    this.actionBtn = el('button', 'btn');
    this.actionBtn.type = 'button';
    this.actionBtn.addEventListener('click', (e) => { e.stopPropagation(); this.primary(); this.actionBtn.blur(); });
    this.note = el('div', 'garage-note');
    const back = el('button', 'btn btn-secondary', 'Back');
    back.type = 'button';
    back.addEventListener('click', (e) => { e.stopPropagation(); this.onClose(); });
    panel.append(nav, this.actionBtn, this.note, back);

    root.append(top, panel);
    this.ui.addScreen('garage', root);
  }

  open() {
    this.index = Math.max(0, CONFIG.tuktuks.findIndex((t) => t.id === this.selectedId));
    this.refresh();
    this.ui.show('garage');
    this.onPreview(this.current.id);
  }

  step(dir) {
    const n = CONFIG.tuktuks.length;
    this.index = (this.index + dir + n) % n;
    this.refresh();
    this.onPreview(this.current.id, dir);
  }

  /** The big button: drive it if owned, buy it if affordable. */
  primary() {
    const tuk = this.current;
    if (this.owned.has(tuk.id)) {
      if (this.selectedId === tuk.id) { this.onClose(); return; } // already driving: done
      this.select(tuk.id);
      return;
    }
    const coins = this.coins;
    if (tuk.price > coins) { this.onDenied(tuk); return; }
    this.save.set('totalCoins', coins - tuk.price);
    this.owned.add(tuk.id);
    this.save.set('ownedTuktuks', [...this.owned]);
    this.select(tuk.id);
    this.onBuy(tuk);
  }

  select(id) {
    this.selectedId = id;
    this.save.set('tuktuk', id);
    this.refresh();
  }

  refresh() {
    const tuk = this.current;
    const coins = this.coins;
    const owned = this.owned.has(tuk.id);
    const driving = this.selectedId === tuk.id;
    this.coinText.textContent = String(coins);
    this.nameText.textContent = tuk.name;
    this.perkText.textContent = tuk.perkText;
    this.dotNodes.forEach((d, i) => {
      d.className = `${i === this.index ? 'on' : ''} ${this.owned.has(CONFIG.tuktuks[i].id) ? 'owned' : ''}`;
    });

    const btn = this.actionBtn;
    btn.classList.remove('locked', 'driving');
    if (driving) {
      btn.textContent = 'Driving ✓';
      btn.classList.add('driving');
      this.note.textContent = 'Your current ride';
    } else if (owned) {
      btn.textContent = 'Drive this one';
      this.note.textContent = 'You own this tuk-tuk';
    } else {
      btn.replaceChildren('Buy  ', el('span', 'dot'), ` ${tuk.price}`);
      const short = tuk.price - coins;
      if (short > 0) btn.classList.add('locked');
      this.note.textContent = short > 0 ? `Need ${short} more coins` : 'You can afford this!';
    }
  }
}
