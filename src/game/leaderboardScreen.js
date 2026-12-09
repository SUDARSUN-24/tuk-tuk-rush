import { el } from '../core/ui.js';
import { CONFIG } from './config.js';
import { todayUTC } from '../core/leaderboard.js';

/**
 * Leaderboard screen (All-time / Today's challenge) and the name box.
 * Uses the core leaderboard client; shows friendly messages when offline.
 */
export class LeaderboardScreen {
  constructor(ui, board, { onClose, onNameSaved }) {
    this.ui = ui;
    this.board = board;
    this.onNameSaved = onNameSaved;
    this.tab = 'all';

    const root = el('div', 'leaderboard');
    root.append(el('h2', 'lb-title text-shadow', 'Leaderboard'));
    const tabs = el('div', 'garage-tabs');
    this.tabBtns = [['all', 'All-time'], ['daily', "Today's challenge"]].map(([id, label]) => {
      const b = el('button', 'garage-tab', label);
      b.type = 'button';
      b.addEventListener('click', (e) => { e.stopPropagation(); this.show(id); });
      tabs.append(b);
      return [id, b];
    });
    this.status = el('div', 'lb-status');
    this.list = el('ol', 'lb-list');
    this.mine = el('div', 'lb-mine');
    this.nameBox = this.buildNameBox('lb-name');
    const back = el('button', 'btn btn-secondary', 'Back');
    back.type = 'button';
    back.addEventListener('click', (e) => { e.stopPropagation(); onClose(); });
    root.append(tabs, this.status, this.list, this.mine, this.nameBox.root, back);
    ui.addScreen('leaderboard', root);
  }

  /** A name input + Save button (used here and on the results screen). */
  buildNameBox(cls) {
    const root = el('form', `name-box ${cls}`);
    const label = el('span', 'name-label', 'Your name:');
    const input = el('input', 'name-input');
    input.maxLength = 14;
    input.placeholder = 'e.g. Somchai';
    input.autocomplete = 'nickname';
    input.enterKeyHint = 'done';
    input.setAttribute('data-ui-control', '');
    const save = el('button', 'btn name-save', 'Save');
    save.type = 'submit';
    const msg = el('div', 'name-msg');
    root.append(label, input, save, msg);
    root.addEventListener('pointerdown', (e) => e.stopPropagation());
    root.addEventListener('submit', (e) => {
      e.preventDefault();
      const v = input.value.replace(/\s+/g, ' ').trim();
      if (!v) { msg.textContent = 'Type a name first.'; return; }
      this.board.setName(v);
      input.blur();
      msg.textContent = 'Saved!';
      this.onNameSaved(v, msg);
    });
    return { root, input, msg, fill: () => { input.value = this.board.name; msg.textContent = ''; } };
  }

  open(tab = 'all') {
    this.nameBox.fill();
    this.ui.show('leaderboard');
    this.show(tab);
  }

  async show(tab) {
    this.tab = tab;
    for (const [id, b] of this.tabBtns) b.classList.toggle('on', id === tab);
    this.status.textContent = 'Loading...';
    this.list.replaceChildren();
    this.mine.textContent = '';
    const res = await this.board.top(tab, tab === 'daily' ? todayUTC() : '');
    if (this.tab !== tab) return; // switched tabs meanwhile
    if (!res.ok) { this.status.textContent = res.error; return; }
    this.status.textContent = res.total ? `${res.total} player${res.total === 1 ? '' : 's'}` : 'No scores yet. Be the first!';
    for (const r of res.top) {
      const li = el('li', r.me ? 'me' : '');
      li.append(el('span', 'lb-rank', `#${r.rank}`), el('span', 'lb-name', r.name), el('span', 'lb-district', CONFIG.districts[r.district]?.name || ''), el('span', 'lb-score', String(r.score)));
      this.list.append(li);
    }
    if (res.me) this.mine.textContent = `Your best: #${res.me.rank} with ${res.me.score}`;
    else if (!this.board.name) this.mine.textContent = 'Save a name below to join.';
  }
}
