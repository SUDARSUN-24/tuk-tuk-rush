import { CONFIG } from './config.js';

const C = CONFIG.camera;
const DEG = Math.PI / 180;

/**
 * Chase camera behind the tuk-tuk.
 *
 * Portrait fix: a perspective camera's VERTICAL field of view is fixed, so on a tall,
 * narrow phone the horizontal view gets very narrow and the outer lanes fall off
 * screen. On resize we work out how wide the view must be at the tuk-tuk's depth
 * (3 lanes + margin + sideways camera follow), then widen the FOV a little and pull
 * the camera back until it fits.
 *
 * Shake uses "trauma": events add trauma (0..1), it decays over time, and the
 * offset is trauma^2. Small bumps stay subtle and big hits feel big.
 */
export class CameraRig {
  constructor(camera) {
    this.camera = camera;
    this.trauma = 0;
    this.scale = 1;
    this.follow = C.follow;
    this.baseFov = C.fov;
    this.x = 0;
    this.heightMul = 1;
    this.fovKick = 0; // extra degrees after a close call, decaying
    this.showcase = false; // garage: orbit around the tuk-tuk instead of chasing it
    this.showBlend = 0; // 0 = chase view, 1 = garage orbit
    this.orbit = 2.2; // orbit angle: starts behind-left, then swings round to the side and front
  }

  /** Crash cam: swing out to a low side angle looking at the crash (side = -1 / 1). */
  setCrashCam(on, side = 1) {
    this.crash = on;
    if (on) this.crashSide = side;
  }

  setShowcase(on) {
    if (on && !this.showcase) this.orbit = 2.2;
    this.showcase = on;
  }

  resize(width, height) {
    const aspect = width / height;
    const portrait = Math.min(1, Math.max(0, (1 - aspect) / 0.55)); // 0 = square/landscape, 1 = very tall
    this.baseFov = C.fov + C.portraitFovBoost * portrait;
    this.follow = aspect < 1 ? C.followPortrait : C.follow;
    this.heightMul = 1 + C.portraitHeightBoost * portrait;

    const halfWidthNeeded = (CONFIG.lanes.count * CONFIG.lanes.width) / 2 + C.sideMargin + this.follow * CONFIG.lanes.width;
    const tanHalfH = Math.tan((this.baseFov * DEG) / 2) * aspect;
    const depthNeeded = halfWidthNeeded / tanHalfH;

    // Depth of the tuk-tuk (origin) along the camera's view direction, for a given pull-back scale.
    const depthAt = (s) => {
      const h = C.height * this.heightMul * s;
      const d = C.distance * s;
      const viewLen = Math.hypot(h, d + C.lookAhead);
      return (h * h + d * (d + C.lookAhead)) / viewLen;
    };
    let s = 1;
    for (let i = 0; i < 5; i++) {
      const depth = depthAt(s);
      if (depth >= depthNeeded) break;
      s *= depthNeeded / depth;
    }
    this.scale = Math.min(C.maxPullback, s);
  }

  /** Widen the view for a moment: a cheap "whoosh" punch. */
  kickFov(degrees) {
    this.fovKick = Math.max(this.fovKick, degrees);
  }

  addShake(amount) {
    this.trauma = Math.min(1, this.trauma + amount);
  }

  update(dt, playerX, speedFactor, playerAir = 0) {
    const cam = this.camera;
    this.fovKick *= Math.exp(-5 * dt);
    if (this.fovKick < 0.05) this.fovKick = 0;
    const fov = this.baseFov + C.speedFovBoost * speedFactor + this.fovKick;
    if (Math.abs(cam.fov - fov) > 0.02) {
      cam.fov = fov;
      cam.updateProjectionMatrix();
    }

    const targetX = playerX * this.follow;
    this.x += (targetX - this.x) * (1 - Math.exp(-6 * dt));

    this.trauma = Math.max(0, this.trauma - C.shakeDecay * dt);
    const s = this.trauma * this.trauma * C.shakeMax;
    const sx = s ? (Math.random() * 2 - 1) * s : 0;
    const sy = s ? (Math.random() * 2 - 1) * s : 0;

    const G = CONFIG.garage;
    const target = this.showcase ? 1 : 0;
    this.showBlend += (target - this.showBlend) * (1 - Math.exp(-G.blend * dt));
    if (Math.abs(target - this.showBlend) < 0.001) this.showBlend = target;

    let px = this.x + sx;
    // Follow jumps up a little so the tuk-tuk stays in frame.
    this.air = (this.air || 0) + (playerAir - (this.air || 0)) * (1 - Math.exp(-6 * dt));
    let py = C.height * this.heightMul * this.scale + sy + this.air * 0.55;
    let pz = C.distance * this.scale;
    let lx = this.x * 0.6;
    let ly = 0.6 + this.air * 0.7;
    let lz = -C.lookAhead;
    if (this.showBlend > 0) {
      // Orbit radius: far enough that the 2.6 m tuk-tuk fits the screen width.
      this.orbit -= G.orbitSpeed * dt;
      const tanHalfW = Math.tan((cam.fov * DEG) / 2) * cam.aspect;
      const r = Math.max(G.orbitRadius, 2.3 / tanHalfW);
      // Smoothstep so the move starts and ends gently.
      const b = this.showBlend * this.showBlend * (3 - 2 * this.showBlend);
      const lerp = (a, c) => a + (c - a) * b;
      // Elliptical orbit: sideways it never goes past the sidewalk (beyond it the camera
      // would end up inside the shophouses and the screen goes black).
      px = lerp(px, playerX - Math.sin(this.orbit) * Math.min(r, G.maxSide));
      py = lerp(py, G.orbitHeight);
      pz = lerp(pz, -Math.cos(this.orbit) * r);
      lx = lerp(lx, playerX);
      ly = lerp(ly, G.lookY);
      lz = lerp(lz, 0);
    }
    // Party passenger: the whole view sways (wobble 0..1, eased in and out).
    this.wobbleAmt = (this.wobbleAmt || 0) + ((this.wobble || 0) - (this.wobbleAmt || 0)) * (1 - Math.exp(-2 * dt));
    this.clock = (this.clock || 0) + dt;
    if (this.wobbleAmt > 0.01) {
      px += Math.sin(this.clock * 1.7) * 0.6 * this.wobbleAmt;
      lx += Math.sin(this.clock * 1.3 + 1) * 0.9 * this.wobbleAmt;
    }
    // Crash cam blend (eased like the garage orbit).
    const CC = CONFIG.crashCam;
    this.crashBlend = (this.crashBlend || 0) + ((this.crash ? 1 : 0) - (this.crashBlend || 0)) * (1 - Math.exp(-CC.blend * dt));
    if (this.crashBlend > 0.001) {
      const b = this.crashBlend * this.crashBlend * (3 - 2 * this.crashBlend);
      const lerp = (a, c) => a + (c - a) * b;
      px = lerp(px, playerX + this.crashSide * CC.side);
      py = lerp(py, CC.height);
      pz = lerp(pz, CC.back);
      lx = lerp(lx, playerX);
      ly = lerp(ly, 0.9);
      lz = lerp(lz, -2);
    }
    cam.position.set(px, py, pz);
    cam.lookAt(lx, ly, lz);
    if (this.wobbleAmt > 0.01) cam.rotateZ(Math.sin(this.clock * 2.1) * 0.07 * this.wobbleAmt);
  }
}
