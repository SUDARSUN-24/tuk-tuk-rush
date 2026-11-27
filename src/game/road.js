import * as THREE from 'three';
import { CONFIG } from './config.js';
import { box, merge, seededRandom, sharedMaterial } from './geometry.js';

/**
 * Endless road built from a fixed set of segments.
 *
 * The tuk-tuk never really moves forward: the world scrolls toward it (+z).
 * When a segment passes behind the camera it jumps to the far end of the line.
 * 9 segments make an infinite road, and nothing is created or destroyed during play.
 * Keeping the player at z = 0 also keeps coordinates small, which avoids
 * floating-point jitter after long runs.
 *
 * Each segment = 2 draw calls: road surface (asphalt, lines, curbs, sidewalks merged)
 * and one of a few pre-built "building row" variants, all sharing one material.
 */
const { lanes, road } = CONFIG;
export const ROAD_WIDTH = lanes.count * lanes.width + 0.8;
const L = road.segmentLength;
const BUILDING_VARIANTS = 5;
const SHOPHOUSE_COLORS = ['#f2a65a', '#f6d55c', '#ed6a5a', '#3caea3', '#efe6d2', '#a1c181', '#f28482', '#8ecae6', '#e9c46a'];

function buildRoadGeometry() {
  const parts = [];
  const half = ROAD_WIDTH / 2;
  parts.push(box(ROAD_WIDTH, 0.1, L, 0, -0.05, 0, '#5b606b')); // asphalt
  // Dashed lines between lanes: 4 dashes per 20 m segment so the pattern tiles seamlessly.
  for (let i = 1; i < lanes.count; i++) {
    const x = (i - lanes.count / 2) * lanes.width;
    for (let k = 0; k < 4; k++) parts.push(box(0.14, 0.02, 2.5, x, 0.011, -L / 2 + 1.25 + k * 5, '#f4f1e8'));
  }
  // Solid edge lines, curbs, sidewalks
  for (const side of [-1, 1]) {
    parts.push(box(0.14, 0.02, L, side * (half - 0.25), 0.011, 0, '#ffd34d'));
    parts.push(box(0.3, 0.25, L, side * (half + 0.15), 0.075, 0, '#d9d4c7'));
    parts.push(box(road.sidewalkWidth, 0.2, L, side * (half + 0.3 + road.sidewalkWidth / 2), 0.05, 0, '#b9b2a3'));
    // Utility pole every 10 m (very Bangkok)
    for (let k = 0; k < 2; k++) parts.push(box(0.22, 6, 0.22, side * (half + 0.7), 3, -L / 2 + 5 + k * 10, '#8d8a85'));
  }
  return merge(parts);
}

function buildBuildingsGeometry(seed) {
  const rand = seededRandom(seed);
  const parts = [];
  const front = ROAD_WIDTH / 2 + 0.3 + road.sidewalkWidth;
  for (const side of [-1, 1]) {
    let z = -L / 2;
    while (z < L / 2 - 0.01) {
      let w = 4 + Math.floor(rand() * 3) * 1.5;
      if (L / 2 - z - w < 3) w = L / 2 - z; // absorb a thin leftover sliver into this building
      const h = 4 + rand() * 9;
      const depth = 6 + rand() * 4;
      const color = SHOPHOUSE_COLORS[Math.floor(rand() * SHOPHOUSE_COLORS.length)];
      const cz = z + w / 2;
      const cx = side * (front + depth / 2);
      parts.push(box(depth, h, w - 0.15, cx, h / 2, cz, color));
      // Ground-floor shop band (darker) and an awning: cheap detail that reads as "shophouse".
      parts.push(box(0.1, 2.2, w - 0.6, side * (front + 0.02), 1.1, cz, '#3b3f48'));
      parts.push(box(1.1, 0.12, w - 0.4, side * (front - 0.45), 2.6, cz, rand() < 0.5 ? '#e63946' : '#2a9d8f'));
      // Windows strip on upper floors
      if (h > 6) parts.push(box(0.08, 1.0, w - 1.2, side * (front + 0.01), h - 1.6, cz, '#cfe8f3'));
      z += w;
    }
  }
  return merge(parts);
}

export class Road {
  constructor(scene) {
    this.roadGeometry = buildRoadGeometry();
    this.variants = Array.from({ length: BUILDING_VARIANTS }, (_, i) => buildBuildingsGeometry(1234 + i * 77));
    this.segments = [];
    this.rand = seededRandom(99);

    for (let i = 0; i < road.segmentCount; i++) {
      const group = new THREE.Group();
      group.add(new THREE.Mesh(this.roadGeometry, sharedMaterial));
      const buildings = new THREE.Mesh(this.variants[i % BUILDING_VARIANTS], sharedMaterial);
      group.add(buildings);
      group.userData.buildings = buildings;
      scene.add(group);
      this.segments.push(group);
    }

    // One big flat ground plane under everything, so no sky shows through gaps.
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(400, 400).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: CONFIG.world.groundColor }),
    );
    ground.position.y = -0.12;
    scene.add(ground);

    this.reset();
  }

  reset() {
    // Line segments up from just behind the camera to far ahead.
    this.segments.forEach((seg, i) => {
      seg.position.z = road.recycleZ - L / 2 - i * L;
    });
  }

  update(dt, speed) {
    const move = speed * dt;
    const loopLength = road.segmentCount * L;
    for (const seg of this.segments) {
      seg.position.z += move;
      if (seg.position.z - L / 2 > road.recycleZ) {
        seg.position.z -= loopLength;
        seg.userData.buildings.geometry = this.variants[Math.floor(this.rand() * BUILDING_VARIANTS)];
      }
    }
  }
}
