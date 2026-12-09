import * as THREE from 'three';

/**
 * Creates the WebGL renderer, scene and camera, and keeps them sized to the window.
 *
 * Performance choices (mid-range phones):
 * - Pixel ratio capped at 2: a 3x phone would otherwise render 2.25x more pixels for
 *   a difference you can barely see.
 * - MSAA antialiasing only on low-DPI screens. On a 2x screen the pixels are already
 *   tiny, so antialiasing costs a lot of fill-rate for little visible gain.
 * - Shadow maps off. Games built on this core fake shadows with cheap "blob" quads.
 */
export function createRenderer(canvas, { maxPixelRatio = 2, fov = 60, near = 0.1, far = 200 } = {}) {
  const dpr = window.devicePixelRatio || 1;
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: dpr < 2,
    powerPreference: 'high-performance',
    stencil: false,
  });
  renderer.shadowMap.enabled = false;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(fov, 1, near, far);

  const resizeListeners = [];
  let width = 1;
  let height = 1;

  function resize() {
    width = Math.max(1, window.innerWidth);
    height = Math.max(1, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxPixelRatio));
    // false = don't touch the canvas CSS size; the stylesheet makes it fill the screen.
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    for (const fn of resizeListeners) fn(width, height);
  }

  window.addEventListener('resize', resize);
  resize();

  return {
    renderer,
    scene,
    camera,
    get width() { return width; },
    get maxPixelRatio() { return maxPixelRatio; },
    /** Lower (or raise) the pixel-ratio cap at runtime, e.g. when the device is too slow. */
    setMaxPixelRatio(value) {
      maxPixelRatio = value;
      resize();
    },
    get height() { return height; },
    /** Register a callback (width, height) that runs now and on every resize. */
    onResize(fn) {
      resizeListeners.push(fn);
      fn(width, height);
    },
    render() {
      renderer.render(scene, camera);
    },
  };
}
