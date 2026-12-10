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

/** A colour made lighter (f > 1) or darker (f < 1), as a hex string. */
export function shadeColor(color, f) {
  return `#${tmpColor.set(color).multiplyScalar(f).getHexString()}`;
}

/**
 * Box with chamfered (bevelled) edges, centred at (x, y, z). The thin slanted edge faces
 * catch the light, so the shape reads as a solid object instead of a flat-shaded block.
 * Built as an extruded rectangle: the bevel adds `r` on every side, so the inner
 * rectangle is shrunk by `r` to keep the outer size exactly w x h x d.
 */
export function roundedBox(w, h, d, x, y, z, color, { r = 0.04, glow = 0, rx = 0, ry = 0, rz = 0 } = {}) {
  r = Math.max(0.001, Math.min(r, w / 2 - 0.002, h / 2 - 0.002, d / 2 - 0.002));
  const iw = w / 2 - r;
  const ih = h / 2 - r;
  const shape = new THREE.Shape([new THREE.Vector2(-iw, -ih), new THREE.Vector2(iw, -ih), new THREE.Vector2(iw, ih), new THREE.Vector2(-iw, ih)]);
  const depth = d - 2 * r;
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: r, bevelSize: r, bevelSegments: 1 });
  g.translate(0, 0, -depth / 2);
  if (rx || ry || rz) g.rotateX(rx).rotateY(ry).rotateZ(rz);
  g.translate(x, y, z);
  return paint(g, color, glow);
}

/**
 * Side profile: an outline drawn in the (z, y) plane as [[z, y], ...] (as seen from the
 * right side), extruded `width` along x and centred on `x`. Good for curved shapes such as
 * a canopy with a rounded front or a mudguard arch. A bevel grows the outline by `bevel`.
 */
export function sideProfile(points, width, x, color, { bevel = 0, glow = 0 } = {}) {
  const shape = new THREE.Shape(points.map(([z, y]) => new THREE.Vector2(-z, y)));
  const depth = Math.max(0.002, width - 2 * bevel);
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 1, curveSegments: 1 });
  g.translate(0, 0, -depth / 2);
  g.rotateY(Math.PI / 2); // shape x -> world -z, extrusion -> world x
  g.translate(x, 0, 0);
  return paint(g, color, glow);
}

/** Front profile: an outline in the (x, y) plane as seen from behind, extruded `depth` along z, centred on `z`. */
export function frontProfile(points, depth, z, color, { bevel = 0, glow = 0 } = {}) {
  const shape = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
  const inner = Math.max(0.002, depth - 2 * bevel);
  const g = new THREE.ExtrudeGeometry(shape, { depth: inner, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 1, curveSegments: 1 });
  g.translate(0, 0, z - inner / 2);
  return paint(g, color, glow);
}

/** Outline of an arch (a ring segment) around (cz, cy) in the (z, y) plane, for sideProfile. Angle 0 = +z (back). */
export function arcOutline(cz, cy, rIn, rOut, a0, a1, steps = 8) {
  const pts = [];
  for (let i = 0; i <= steps; i++) {
    const a = a0 + ((a1 - a0) * i) / steps;
    pts.push([cz + Math.cos(a) * rOut, cy + Math.sin(a) * rOut]);
  }
  for (let i = steps; i >= 0; i--) {
    const a = a0 + ((a1 - a0) * i) / steps;
    pts.push([cz + Math.cos(a) * rIn, cy + Math.sin(a) * rIn]);
  }
  return pts;
}

const rodA = new THREE.Vector3();
const rodDir = new THREE.Vector3();
const rodUp = new THREE.Vector3(0, 1, 0);
const rodQ = new THREE.Quaternion();

/**
 * Round bar from point a to point b (pillars, rails, arms, mirror stalks). Open-ended:
 * the end caps of a thin bar are never seen and would double its triangle count.
 */
export function rod(ax, ay, az, bx, by, bz, radius, color, segments = 6, glow = 0) {
  rodA.set(ax, ay, az);
  rodDir.set(bx, by, bz).sub(rodA);
  const g = new THREE.CylinderGeometry(radius, radius, rodDir.length(), segments, 1, true);
  rodQ.setFromUnitVectors(rodUp, rodDir.normalize());
  g.applyQuaternion(rodQ);
  g.translate((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2);
  return paint(g, color, glow);
}

/** Flat round disc facing along z (lamps, light rings, mirrors). */
export function disc(radius, thickness, x, y, z, color, glow = 0, segments = 12) {
  const g = new THREE.CylinderGeometry(radius, radius, thickness, segments);
  g.rotateX(Math.PI / 2);
  g.translate(x, y, z);
  return paint(g, color, glow);
}

/**
 * Fake ambient occlusion: darken vertex colours toward the bottom (low) and brighten them
 * toward the top (high), easing between y0 and y1. Glowing parts (lamps) are left alone.
 * Free at run time: it only changes the colours baked into the geometry.
 */
export function shadeByHeight(geometry, y0, y1, low, high) {
  const pos = geometry.attributes.position;
  const col = geometry.attributes.color;
  const glow = geometry.attributes.glow;
  for (let i = 0; i < pos.count; i++) {
    if (glow.getX(i) > 0) continue;
    const t = Math.min(1, Math.max(0, (pos.getY(i) - y0) / (y1 - y0)));
    const f = low + (high - low) * t * t * (3 - 2 * t);
    col.setXYZ(i, col.getX(i) * f, col.getY(i) * f, col.getZ(i) * f);
  }
  col.needsUpdate = true;
  return geometry;
}

/** Merge without disposing the inputs (for combining already-built, cached geometries). */
export function mergeCopies(geometries) {
  return mergeGeometries(geometries, false);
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
