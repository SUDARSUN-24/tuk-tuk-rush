/**
 * Debug tools, enabled only with ?debug in the URL (e.g. http://192.168.1.5:5173/?debug).
 * Players never see this; it's for testing performance on real phones.
 */
export const DEBUG = new URLSearchParams(window.location.search).has('debug');

/** FPS + draw-call counter, updated twice per second (updating every frame would cost frames itself). */
export function createFpsCounter(parent, renderer) {
  const node = document.createElement('div');
  node.className = 'fps-counter';
  parent.appendChild(node);

  let frames = 0;
  let elapsed = 0;
  let worst = 0;

  return {
    tick(dt) {
      frames++;
      elapsed += dt;
      worst = Math.max(worst, dt);
      if (elapsed >= 0.5) {
        const fps = Math.round(frames / elapsed);
        const calls = renderer.info.render.calls;
        const tris = renderer.info.render.triangles;
        node.textContent = `${fps} fps | worst ${(worst * 1000).toFixed(0)} ms | ${calls} calls | ${tris} tris`;
        frames = 0;
        elapsed = 0;
        worst = 0;
      }
    },
  };
}
