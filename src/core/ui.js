/**
 * Minimal DOM UI helpers. HTML/CSS is the cheapest way to draw crisp text and
 * buttons over a WebGL canvas: no font atlases, it's accessible, and it scales on any screen.
 *
 * - screens: named overlay elements; show('over') hides the others.
 * - popups: floating "+1" texts, pooled so frequent popups never create new nodes.
 */
export function el(tag, className = '', text = '') {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

export function createUI(root) {
  const screens = new Map();
  let current = null;

  const popupLayer = el('div', 'popup-layer');
  root.appendChild(popupLayer);
  const popupPool = [];
  for (let i = 0; i < 8; i++) {
    const p = el('div', 'popup');
    p.addEventListener('animationend', () => { p.hidden = true; });
    p.hidden = true;
    popupLayer.appendChild(p);
    popupPool.push(p);
  }
  let popupIndex = 0;

  return {
    root,

    addScreen(name, node) {
      node.classList.add('screen');
      node.hidden = true;
      root.appendChild(node);
      screens.set(name, node);
      return node;
    },

    /** Show one screen (or null for none). Other screens hide. */
    show(name) {
      current = name;
      for (const [key, node] of screens) node.hidden = key !== name;
    },

    /** Show/hide a screen without hiding the others (e.g. HUD under the pause screen). */
    toggle(name, visible) {
      const node = screens.get(name);
      if (node) node.hidden = !visible;
    },

    get current() { return current; },

    /**
     * Floating text at screen position (x, y) in CSS pixels.
     * Reuses a fixed set of nodes in a ring; restarting the CSS animation
     * needs a reflow, which is cheap for a single element.
     */
    popup(text, x, y, variant = '') {
      const p = popupPool[popupIndex];
      popupIndex = (popupIndex + 1) % popupPool.length;
      p.textContent = text;
      p.className = `popup ${variant}`;
      p.style.left = `${x}px`;
      p.style.top = `${y}px`;
      p.hidden = false;
      p.style.animation = 'none';
      void p.offsetWidth; // force reflow so the animation restarts
      p.style.animation = '';
    },
  };
}
