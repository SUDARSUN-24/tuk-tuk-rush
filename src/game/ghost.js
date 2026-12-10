import * as THREE from 'three';

const STEP = 0.1; // seconds of game time between samples

/**
 * Ghost race: every run is recorded (distance, sideways position and height every 0.1 s
 * of game time). Your best run is saved, and next time it drives alongside you as a
 * see-through tuk-tuk, exactly where you were at the same moment.
 *
 * Saved as plain number arrays (about 30 kB for a 5-minute run):
 *   ghost-best   = { score, d: [...], x: [...], y: [...] }
 *   ghost-daily  = { date, score, d, x, y }   (the daily challenge has its own ghost)
 */
export class Ghost {
  constructor(scene, player) {
    this.player = player;
    this.mat = new THREE.MeshBasicMaterial({ color: '#9fe8ff', transparent: true, opacity: 0.3, depthWrite: false });
    this.mesh = new THREE.Mesh(player.ghostGeometry(), this.mat);
    this.mesh.renderOrder = 3;
    this.mesh.visible = false;
    this.label = makeLabel('BEST');
    this.label.position.set(0, 3.1, 0);
    this.mesh.add(this.label);
    scene.add(this.mesh);
    this.data = null;
    this.reset();
  }

  reset() {
    this.rec = { d: [], x: [], y: [] };
    this.recTime = 0;
    this.data = null;
    this.mesh.visible = false;
  }

  /** Start a run: race this saved ghost (or none). */
  start(data, geometry) {
    this.reset();
    if (data && Array.isArray(data.d) && data.d.length > 10 && data.d.length === data.x.length) this.data = data;
    if (geometry) this.mesh.geometry = geometry;
  }

  /** Record the player and place the ghost for this moment. Returns metres ahead of the ghost (or null). */
  update(elapsed, distance, playerX, playerAir) {
    // record
    while (this.recTime <= elapsed) {
      this.rec.d.push(Math.round(distance * 10) / 10);
      this.rec.x.push(Math.round(playerX * 100) / 100);
      this.rec.y.push(Math.round(playerAir * 100) / 100);
      this.recTime += STEP;
    }
    // replay
    const g = this.data;
    if (!g) return null;
    const f = elapsed / STEP;
    const i = Math.floor(f);
    if (i >= g.d.length - 1) { this.mesh.visible = false; return null; } // the ghost's run ended here
    const k = f - i;
    const gd = g.d[i] + (g.d[i + 1] - g.d[i]) * k;
    const gx = g.x[i] + (g.x[i + 1] - g.x[i]) * k;
    const gy = g.y[i] + (g.y[i + 1] - g.y[i]) * k;
    const z = -(gd - distance); // ahead of you = further down the road (-z)
    this.mesh.position.set(gx, gy, z);
    this.mesh.visible = z > -140 && z < 9;
    return distance - gd;
  }

  /** The finished run's recording, ready to save. */
  recording(score) {
    return { score, d: this.rec.d, x: this.rec.x, y: this.rec.y };
  }
}

/** A text label drawn once on a canvas (no font or image files). */
function makeLabel(text) {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 48;
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(20, 28, 45, 0.7)';
  g.beginPath();
  if (g.roundRect) g.roundRect(4, 4, 120, 40, 12);
  else g.rect(4, 4, 120, 40); // older Safari
  g.fill();
  g.fillStyle = '#9fe8ff';
  g.font = '900 26px system-ui, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, 64, 25);
  const tex = new THREE.CanvasTexture(c);
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, fog: false }));
  sprite.scale.set(1.6, 0.6, 1);
  return sprite;
}
