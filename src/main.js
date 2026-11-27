// Temporary smoke test for the core modules (replaced once the game is wired in).
import * as THREE from 'three';
import './style.css';
import { createRenderer } from './core/renderer.js';
import { createLoop } from './core/loop.js';
import { createInput } from './core/input.js';
import { createSave } from './core/save.js';
import { createAudio } from './core/audio.js';
import { initPlatform, showMidgameAd } from './core/platform.js';
import { DEBUG, createFpsCounter } from './core/debug.js';

const gfx = createRenderer(document.getElementById('game-canvas'));
gfx.scene.background = new THREE.Color('#87c5e8');
gfx.scene.add(new THREE.HemisphereLight('#ffffff', '#667788', 2));
const box = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshLambertMaterial({ color: '#ffcf2e' }));
gfx.scene.add(box);
gfx.camera.position.set(0, 1, 4);

const save = createSave('tuktukrush');
const audio = createAudio(save);
const loop = createLoop();
const input = createInput(window);
initPlatform({ loop, audio });
const fps = DEBUG ? createFpsCounter(document.getElementById('ui'), gfx.renderer) : null;

input.on('left', () => console.log('left'));
input.on('right', () => console.log('right'));
input.on('tap', () => console.log('tap'));
input.on('confirm', () => showMidgameAd());

loop.setUpdate((dt) => {
  box.rotation.y += dt;
  gfx.render();
  fps?.tick(dt);
});
loop.start();
