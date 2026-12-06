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

  update(dt, playerX, speedFactor) {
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

    cam.position.set(this.x + sx, C.height * this.heightMul * this.scale + sy, C.distance * this.scale);
    cam.lookAt(this.x * 0.6, 0.6, -C.lookAhead);
  }
}
