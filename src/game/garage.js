import { el } from '../core/ui.js';
import { CONFIG, tuktukById } from './config.js';

/**
 * The garage: four tabs (Tuk-tuks, Horns, Style, Upgrades), one carousel.
 * Coins are the saved `totalCoins` balance; buying spends them.
 *
 * Save keys (all checked on load, so an old or hand-edited save can never select
 * something that isn't owned):
 *   ownedTuktuks [ids] + tuktuk (id)      ownedHorns [ids] + horn (id)
 *   ownedStyles [ids] + style { glow, sticker }      upgrades { boost, magnet, horn, brakes } (0-3)
 */
const TABS = [
  { id: 'tuktuk', label: 'Tuk-tuks' },
  { id: 'horn', label: 'Horns' },
  { id: 'style', label: 'Style' },
  { id: 'upgrade', label: 'Upgrades' },
];

function ownedSet(save, key, list, free) {
  const raw = save.get(key, []);
  const set = new Set((Array.isArray(raw) ? raw : []).filter((id) => list.some((x) => x.id === id)));
  for (const id of free) set.add(id);
  return set;
}

export class Garage {
  constructor(ui, save, { onPreview, onBuy, onClose, onDenied }) {
    this.ui = ui;
    this.save = save;
    Object.assign(this, { onPreview, onBuy, onClose, onDenied });

    const freeOf = (list) => list.filter((x) => x.price === 0).map((x) => x.id);
    this.owned = {
      tuktuk: ownedSet(save, 'ownedTuktuks', CONFIG.tuktuks, [CONFIG.tuktuks[0].id]),
      horn: ownedSet(save, 'ownedHorns', CONFIG.horns, freeOf(CONFIG.horns)),
      style: ownedSet(save, 'ownedStyles', CONFIG.styles, freeOf(CONFIG.styles)),
    };
    const pickOwned = (value, set, fallback) => (set.has(value) ? value : fallback);
    this.selectedId = pickOwned(save.get('tuktuk', ''), this.owned.tuktuk, CONFIG.tuktuks[0].id);
    this.hornId = pickOwned(save.get('horn', ''), this.owned.horn, 'classic');
    const st = save.get('style', {}) || {};
    this.style = {
      glow: pickOwned(st.glow, this.owned.style, 'glow-none'),
      sticker: pickOwned(st.sticker, this.owned.style, 'sticker-none'),
    };
    const up = save.get('upgrades', {}) || {};
    this.levels = Object.fromEntries(CONFIG.upgrades.map((u) => [u.id, Math.max(0, Math.min(u.prices.length, Number(up[u.id]) || 0))]));

    this.tab = 'tuktuk';
    this.index = 0;
    this.build();
  }

  get coins() { return Number(this.save.get('totalCoins', 0)) || 0; }
  get selected() { return tuktukById(this.selectedId); }
  get items() {
    return { tuktuk: CONFIG.tuktuks, horn: CONFIG.horns, style: CONFIG.styles, upgrade: CONFIG.upgrades }[this.tab];
  }
  get current() { return this.items[this.index]; }

  /** What the upgrades add, e.g. { boost: 2, magnet: 4, horn: 30, brakes: 0.2 }. */
  get upgradeBonus() {
    return Object.fromEntries(CONFIG.upgrades.map((u) => [u.id, this.levels[u.id] * u.per]));
  }

  upgradePrice(u) { return this.levels[u.id] < u.prices.length ? u.prices[this.levels[u.id]] : null; }

  /** True if anything not owned yet (or an upgrade) is affordable now. */
  canAffordNew() {
    const c = this.coins;
    const unowned = (list, tab) => list.some((x) => !this.owned[tab].has(x.id) && x.price <= c);
    return unowned(CONFIG.tuktuks, 'tuktuk') || unowned(CONFIG.horns, 'horn') || unowned(CONFIG.styles, 'style')
      || CONFIG.upgrades.some((u) => { const p = this.upgradePrice(u); return p !== null && p <= c; });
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
    const tabs = el('div', 'garage-tabs');
    this.tabButtons = TABS.map((t) => {
      const b = el('button', 'garage-tab', t.label);
      b.type = 'button';
      b.addEventListener('click', (e) => { e.stopPropagation(); this.setTab(t.id); b.blur(); });
      tabs.append(b);
      return b;
    });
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
    info.append(this.nameText, this.perkText, this.dots);
    nav.append(arrow('‹', 'Previous', -1), info, arrow('›', 'Next', 1));

    this.actionBtn = el('button', 'btn');
    this.actionBtn.type = 'button';
    this.actionBtn.addEventListener('click', (e) => { e.stopPropagation(); this.primary(); this.actionBtn.blur(); });
    this.note = el('div', 'garage-note');
    const back = el('button', 'btn btn-secondary', 'Back');
    back.type = 'button';
    back.addEventListener('click', (e) => { e.stopPropagation(); this.onClose(); });
    panel.append(tabs, nav, this.actionBtn, this.note, back);

    root.append(top, panel);
    this.ui.addScreen('garage', root);
  }

  open() {
    this.setTab('tuktuk');
    this.ui.show('garage');
  }

  /** Index of the thing currently in use on this tab, so a tab opens on it. */
  activeIndex() {
    const list = this.items;
    const id = { tuktuk: this.selectedId, horn: this.hornId, style: this.style.glow, upgrade: null }[this.tab];
    return Math.max(0, list.findIndex((x) => x.id === id));
  }

  setTab(tab) {
    this.tab = tab;
    this.index = this.activeIndex();
    this.tabButtons.forEach((b, i) => b.classList.toggle('on', TABS[i].id === tab));
    this.dots.replaceChildren(...this.items.map(() => el('span')));
    this.refresh();
    this.preview();
  }

  /** Up / down on the keyboard (or swipes) move between tabs. */
  stepTab(dir) {
    const i = TABS.findIndex((t) => t.id === this.tab);
    this.setTab(TABS[(i + dir + TABS.length) % TABS.length].id);
  }

  step(dir) {
    const n = this.items.length;
    this.index = (this.index + dir + n) % n;
    this.refresh();
    this.preview(dir);
  }

  preview(dir = 0) {
    this.onPreview({ tab: this.tab, item: this.current, style: this.previewStyle(), tuktuk: this.tab === 'tuktuk' ? this.current.id : this.selectedId, dir });
  }

  /** The style to show: on the Style tab, the item you're looking at replaces its group's choice. */
  previewStyle() {
    if (this.tab !== 'style') return { ...this.style };
    return { ...this.style, [this.current.group]: this.current.id };
  }

  isOwned(item) {
    if (this.tab === 'upgrade') return false;
    return this.owned[this.tab].has(item.id);
  }

  inUse(item) {
    if (this.tab === 'tuktuk') return this.selectedId === item.id;
    if (this.tab === 'horn') return this.hornId === item.id;
    if (this.tab === 'style') return this.style[item.group] === item.id;
    return false;
  }

  price(item) { return this.tab === 'upgrade' ? this.upgradePrice(item) : item.price; }

  /** The big button: use it if owned, buy it if affordable, upgrade a level. */
  primary() {
    const item = this.current;
    if (this.tab !== 'upgrade' && this.isOwned(item)) {
      if (this.inUse(item)) { if (this.tab === 'tuktuk') this.onClose(); return; }
      this.use(item);
      return;
    }
    const price = this.price(item);
    if (price === null) return; // upgrade maxed
    const coins = this.coins;
    if (price > coins) { this.onDenied(item); return; }
    this.save.set('totalCoins', coins - price);
    if (this.tab === 'upgrade') {
      this.levels[item.id]++;
      this.save.set('upgrades', { ...this.levels });
    } else {
      this.owned[this.tab].add(item.id);
      const key = { tuktuk: 'ownedTuktuks', horn: 'ownedHorns', style: 'ownedStyles' }[this.tab];
      this.save.set(key, [...this.owned[this.tab]]);
      this.use(item);
    }
    this.refresh();
    this.onBuy(item, this.tab);
  }

  use(item) {
    if (this.tab === 'tuktuk') { this.selectedId = item.id; this.save.set('tuktuk', item.id); }
    else if (this.tab === 'horn') { this.hornId = item.id; this.save.set('horn', item.id); }
    else if (this.tab === 'style') { this.style[item.group] = item.id; this.save.set('style', { ...this.style }); }
    this.refresh();
    this.preview();
  }

  /** Kept for older callers (tests): select a tuk-tuk by id. */
  select(id) {
    this.selectedId = id;
    this.save.set('tuktuk', id);
    this.refresh();
  }

  refresh() {
    const item = this.current;
    const coins = this.coins;
    this.coinText.textContent = String(coins);
    this.nameText.textContent = item.name;
    this.perkText.textContent = this.tab === 'tuktuk' ? item.perkText : item.text;
    [...this.dots.children].forEach((d, i) => {
      const it = this.items[i];
      const owned = this.tab === 'upgrade' ? this.levels[it.id] > 0 : this.owned[this.tab].has(it.id);
      d.className = `${i === this.index ? 'on' : ''} ${owned ? 'owned' : ''}`;
    });

    const btn = this.actionBtn;
    btn.classList.remove('locked', 'driving');
    const buy = (price) => {
      btn.replaceChildren('Buy  ', el('span', 'dot'), ` ${price}`);
      const short = price - coins;
      if (short > 0) btn.classList.add('locked');
      return short > 0 ? `Need ${short} more coins` : 'You can afford this!';
    };
    if (this.tab === 'upgrade') {
      const lvl = this.levels[item.id];
      const price = this.upgradePrice(item);
      const levelText = `Level ${lvl} / ${item.prices.length}`;
      if (price === null) {
        btn.textContent = 'Maxed ✓';
        btn.classList.add('driving');
        this.note.textContent = levelText;
      } else {
        btn.replaceChildren('Upgrade  ', el('span', 'dot'), ` ${price}`);
        if (price > coins) btn.classList.add('locked');
        this.note.textContent = price > coins ? `${levelText} · need ${price - coins} more` : levelText;
      }
      return;
    }
    if (this.inUse(item)) {
      btn.textContent = this.tab === 'tuktuk' ? 'Driving ✓' : 'Equipped ✓';
      btn.classList.add('driving');
      this.note.textContent = this.tab === 'tuktuk' ? 'Your current ride' : 'In use';
    } else if (this.isOwned(item)) {
      btn.textContent = this.tab === 'tuktuk' ? 'Drive this one' : 'Equip';
      this.note.textContent = 'You own this';
    } else {
      this.note.textContent = buy(item.price);
    }
  }
}
