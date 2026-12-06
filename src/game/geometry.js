import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Helpers for building the low-poly art as ONE merged mesh per object.
 *
 * Why merge: every separate mesh is a draw call, which is CPU work per frame.
 * A car built from 6 boxes would be 6 calls; merged it's 1. Colours are stored per
 * vertex ("vertex colours"), so the whole game can share a single material.
 *
 * Glow: each vertex also stores a `glow` value (0 = normal, 1 = fully lit). The shared
 * material adds `colour x glow x glowUniform` as emitted light, so neon signs, lit
 * windows and lamps shine at night without their own material or draw call.
 * `glowUniform.value` is set by the day/night cycle.
 */
export const glowUniform = { value: 0.15 };

export const sharedMaterial = new THREE.MeshLambertMaterial({ vertexColors: true });
sharedMaterial.onBeforeCompile = (shader) => {
  shader.uniforms.uGlow = glowUniform;
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nattribute float glow;\nvarying float vGlow;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = glow;');
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\nuniform float uGlow;\nvarying float vGlow;')
    .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vColor.rgb * vGlow * uGlow;');
};

const tmpColor = new THREE.Color();

/** Fill a geometry's vertex colours with one colour (and a glow amount). */
export function paint(geometry, color, glow = 0) {
  if (geometry.index) geometry = geometry.toNonIndexed(); // mergeGeometries needs all-or-none indexed
  tmpColor.set(color);
  const count = geometry.attributes.position.count;
  const colors = new Float32Array(count * 3);
  const glows = new Float32Array(count).fill(glow);
  for (let i = 0; i < count; i++) {
    colors[i * 3] = tmpColor.r;
    colors[i * 3 + 1] = tmpColor.g;
    colors[i * 3 + 2] = tmpColor.b;
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.setAttribute('glow', new THREE.BufferAttribute(glows, 1));
  geometry.deleteAttribute('uv'); // not used by a vertex-colour material; keeps merges consistent
  return geometry;
}

/** Box with its centre at (x, y, z). */
export function box(w, h, d, x, y, z, color, glow = 0) {
  const g = new THREE.BoxGeometry(w, h, d);
  g.translate(x, y, z);
  return paint(g, color, glow);
}

/** Box rotated around x, then y, then z (radians) before it is moved to (x, y, z). */
export function tiltedBox(w, h, d, x, y, z, rx, ry, rz, color, glow = 0) {
  const g = new THREE.BoxGeometry(w, h, d);
  g.rotateX(rx).rotateY(ry).rotateZ(rz);
  g.translate(x, y, z);
  return paint(g, color, glow);
}

/** Upright cylinder (a cone when rTop != rBottom) with its centre at (x, y, z). */
export function cylinder(rTop, rBottom, h, x, y, z, color, segments = 8, glow = 0) {
  const g = new THREE.CylinderGeometry(rTop, rBottom, h, segments);
  g.translate(x, y, z);
  return paint(g, color, glow);
}

/** Low-poly ball. */
export function ball(r, x, y, z, color, glow = 0) {
  const g = new THREE.IcosahedronGeometry(r, 0);
  g.translate(x, y, z);
  return paint(g, color, glow);
}

/** Wheel: a cylinder lying on its side (axle along x). */
export function wheel(radius, width, x, y, z, color = '#24262b') {
  const g = new THREE.CylinderGeometry(radius, radius, width, 10);
  g.rotateZ(Math.PI / 2);
  g.translate(x, y, z);
  return paint(g, color);
}

/**
 * Gable roof: a triangular prism running along z, `w` wide at the eaves, ridge `h`
 * above them, `d` long. `ry` turns it (Math.PI / 2 = ridge along x). Temple roofs.
 */
export function gable(w, h, d, x, y, z, color, ry = 0) {
  const shape = new THREE.Shape([new THREE.Vector2(-w / 2, 0), new THREE.Vector2(w / 2, 0), new THREE.Vector2(0, h)]);
  const g = new THREE.ExtrudeGeometry(shape, { depth: d, bevelEnabled: false });
  g.translate(0, 0, -d / 2);
  g.rotateY(ry);
  g.translate(x, y, z);
  return paint(g, color);
}

/** Flat "blob shadow": a thin dark box just above the road. Costs nothing compared to real shadows. */
export function blobShadow(w, d, color = '#3d424b') {
  return box(w, 0.02, d, 0, 0.012, 0, color);
}

export function merge(parts) {
  const merged = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  return merged;
}

/** Small seeded random generator so building layouts are the same on every load. */
export function seededRandom(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
