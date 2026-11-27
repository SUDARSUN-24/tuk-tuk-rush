import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Helpers for building gray-box art as ONE merged mesh per object.
 *
 * Why merge: every separate mesh is a draw call, which is CPU work per frame.
 * A car built from 6 boxes would be 6 calls; merged it's 1. Colours are stored per
 * vertex ("vertex colours"), so the whole game can share a single material.
 */
export const sharedMaterial = new THREE.MeshLambertMaterial({ vertexColors: true });

const tmpColor = new THREE.Color();

/** Fill a geometry's vertex colours with one colour. */
export function paint(geometry, color) {
  tmpColor.set(color);
  const count = geometry.attributes.position.count;
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    colors[i * 3] = tmpColor.r;
    colors[i * 3 + 1] = tmpColor.g;
    colors[i * 3 + 2] = tmpColor.b;
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geometry;
}

/** Box with its centre at (x, y, z). */
export function box(w, h, d, x, y, z, color) {
  const g = new THREE.BoxGeometry(w, h, d);
  g.translate(x, y, z);
  return paint(g, color);
}

/** Wheel: a cylinder lying on its side (axle along x). */
export function wheel(radius, width, x, y, z, color = '#24262b') {
  const g = new THREE.CylinderGeometry(radius, radius, width, 10);
  g.rotateZ(Math.PI / 2);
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
