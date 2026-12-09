import * as THREE from 'three';
import { glowUniform } from './geometry.js';
import { CONFIG } from './config.js';

/**
 * Time of day, from late afternoon (t = 0) to night (t = 1).
 *
 * Everything that changes is a keyframe below; set(t) blends the two keyframes
 * around t. It drives: a gradient sky dome (vertex colours, so changing the sky
 * means rewriting ~100 colours, no textures), the fog, the two lights, the glow
 * strength of signs and windows (glowUniform), a sun that sinks toward the end of
 * the road, and a moon and stars that fade in.
 */
const KEYS = [
  { t: 0.0, top: '#4f9fe0', horizon: '#bfe4f5', sun: '#fff4dc', sunI: 1.6, hemiSky: '#ffffff', hemiGround: '#b59a74', hemiI: 1.55, glow: 0.12, disc: '#fffbe8', sunY: 0.55, night: 0 },
  { t: 0.35, top: '#5c8fd0', horizon: '#ffd09a', sun: '#ffc27a', sunI: 1.45, hemiSky: '#ffe6c8', hemiGround: '#a88a6a', hemiI: 1.3, glow: 0.22, disc: '#ffe0a0', sunY: 0.22, night: 0 },
  { t: 0.55, top: '#3a3d7c', horizon: '#ff9566', sun: '#ff8a5a', sunI: 0.95, hemiSky: '#d6a6c0', hemiGround: '#7d6070', hemiI: 0.95, glow: 0.6, disc: '#ff7a45', sunY: 0.02, night: 0.15 },
  { t: 0.75, top: '#151a4a', horizon: '#5b4a8f', sun: '#8a95ff', sunI: 0.4, hemiSky: '#7d86c8', hemiGround: '#40384f', hemiI: 0.7, glow: 0.95, disc: '#ff5a3a', sunY: -0.12, night: 0.7 },
  { t: 1.0, top: '#060a1e', horizon: '#1d2552', sun: '#7480d0', sunI: 0.32, hemiSky: '#5a66a8', hemiGround: '#2a2433', hemiI: 0.62, glow: 1.0, disc: '#ff5a3a', sunY: -0.2, night: 1 },
];
const COLOR_KEYS = ['top', 'horizon', 'sun', 'hemiSky', 'hemiGround', 'disc'];
for (const k of KEYS) for (const c of COLOR_KEYS) k[c] = new THREE.Color(k[c]);

const SKY_RADIUS = 160;

const STORM_GREY = new THREE.Color('#59616c');
const FLASH = new THREE.Color('#e8f0ff');
const FOG_NEAR = CONFIG.world.fogNear;
const FOG_FAR = CONFIG.world.fogFar;

export class DayCycle {
  constructor(scene, camera, { hemi, sun }) {
    this.scene = scene;
    this.camera = camera;
    this.hemi = hemi;
    this.sun = sun;
    this.state = { top: new THREE.Color(), horizon: new THREE.Color(), sun: new THREE.Color(), hemiSky: new THREE.Color(), hemiGround: new THREE.Color(), disc: new THREE.Color() };

    // Sky dome: a low-poly sphere around the camera, coloured per vertex by height.
    const geo = new THREE.SphereGeometry(SKY_RADIUS, 16, 10);
    this.skyHeights = [];
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) this.skyHeights.push(Math.max(0, pos.getY(i) / SKY_RADIUS));
    geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(pos.count * 3), 3));
    this.sky = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }));
    this.sky.renderOrder = -10;
    scene.add(this.sky);

    // Sun / moon discs and stars live in the same camera-following group.
    this.group = new THREE.Group();
    scene.add(this.group);
    this.sunDisc = new THREE.Mesh(new THREE.CircleGeometry(9, 20), new THREE.MeshBasicMaterial({ fog: false, depthWrite: false, transparent: true }));
    this.moon = new THREE.Mesh(new THREE.CircleGeometry(4, 16), new THREE.MeshBasicMaterial({ color: '#f4f1e0', fog: false, depthWrite: false, transparent: true }));
    this.moon.position.set(-55, 70, -120);
    this.moon.lookAt(0, 0, 0);
    const starPos = [];
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 220; i++) {
      const a = rnd() * Math.PI * 2;
      const y = 0.15 + rnd() * 0.85;
      const r = Math.sqrt(1 - y * y);
      starPos.push(Math.cos(a) * r * 150, y * 150, Math.sin(a) * r * 150);
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.Float32BufferAttribute(starPos, 3));
    this.stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: '#ffffff', size: 1.6, sizeAttenuation: false, fog: false, transparent: true, depthWrite: false }));
    for (const m of [this.sunDisc, this.moon, this.stars]) m.renderOrder = -9;
    this.group.add(this.stars, this.sunDisc, this.moon);

    this.t = -1;
    this.night = 0;
    this.weather = 0; // 0 clear .. 1 full monsoon storm
    this.lightning = 0; // 0..1 flash
    this.set(0);
  }

  /** Storm and lightning change the light on top of the time of day. */
  setWeather(weather, lightning) {
    if (Math.abs(weather - this.weather) < 0.002 && Math.abs(lightning - this.lightning) < 0.01) return;
    this.weather = weather;
    this.lightning = lightning;
    const t = this.t;
    this.t = -1; // force a recompute
    this.set(t);
  }

  set(t) {
    t = Math.max(0, Math.min(1, t));
    if (Math.abs(t - this.t) < 0.0005) return;
    this.t = t;
    let i = 0;
    while (i < KEYS.length - 2 && t > KEYS[i + 1].t) i++;
    const a = KEYS[i];
    const b = KEYS[i + 1];
    const f = (t - a.t) / (b.t - a.t);
    const s = this.state;
    for (const c of COLOR_KEYS) s[c].copy(a[c]).lerp(b[c], f);
    const mix = (k) => a[k] + (b[k] - a[k]) * f;

    // Sky gradient: horizon colour low down, top colour overhead.
    const col = this.sky.geometry.attributes.color;
    const tmp = new THREE.Color();
    for (let v = 0; v < this.skyHeights.length; v++) {
      tmp.copy(s.horizon).lerp(s.top, Math.pow(this.skyHeights[v], 0.6));
      col.setXYZ(v, tmp.r, tmp.g, tmp.b);
    }
    col.needsUpdate = true;

    // Storm: grey it all down, thicker fog, wet neon shines a bit more. Lightning: a flash.
    const w = this.weather || 0;
    const fl = this.lightning || 0;
    if (w > 0) {
      const grey = STORM_GREY;
      for (let v = 0; v < this.skyHeights.length; v++) {
        tmp.fromBufferAttribute(col, v).lerp(grey, 0.65 * w);
        col.setXYZ(v, tmp.r, tmp.g, tmp.b);
      }
    }
    if (this.scene.fog) {
      this.scene.fog.color.copy(s.horizon).lerp(STORM_GREY, 0.6 * w).lerp(FLASH, fl * 0.5);
      this.scene.fog.near = FOG_NEAR * (1 - 0.45 * w);
      this.scene.fog.far = FOG_FAR * (1 - 0.35 * w);
    }
    this.scene.background = null;
    this.hemi.color.copy(s.hemiSky);
    this.hemi.groundColor.copy(s.hemiGround);
    this.hemi.intensity = mix('hemiI') * (1 - 0.35 * w) + fl * 2.2;
    this.sun.color.copy(s.sun);
    this.sun.intensity = mix('sunI') * (1 - 0.7 * w);
    glowUniform.value = mix('glow') + 0.35 * w;

    // The sun sits low over the far end of the road and sinks below the horizon.
    const sunY = mix('sunY');
    this.sunDisc.position.set(18, sunY * 150, -145);
    this.sunDisc.lookAt(0, 0, 0);
    this.sunDisc.material.color.copy(s.disc);
    this.sunDisc.material.opacity = Math.max(0, Math.min(1, (sunY + 0.06) * 12));
    this.night = mix('night');
    this.stars.material.opacity = Math.max(0, (this.night - 0.3) / 0.7);
    this.moon.material.opacity = Math.max(0, (this.night - 0.2) / 0.8);
  }

  /** Keep the sky centred on the camera so it never gets closer. */
  update() {
    this.sky.position.copy(this.camera.position);
    this.group.position.copy(this.camera.position);
  }
}
