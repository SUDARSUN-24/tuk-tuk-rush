import * as THREE from 'three';

/**
 * Swappable model helper.
 *
 * createSwappable() returns a Group that holds a primitive right away. If a GLB url
 * is given, the real model is loaded in the background and replaces the primitive
 * inside the SAME group. Game logic only moves, tilts and hides the group, and uses
 * hitbox sizes from config instead of mesh bounds, so swapping the art never changes
 * gameplay.
 *
 * GLTFLoader is imported lazily, so the loader code only downloads when a model is
 * actually requested. Right now no model is, so it costs nothing at startup.
 */
const cache = new Map();

export function loadModel(url) {
  if (!cache.has(url)) {
    cache.set(url, (async () => {
      const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');
      const gltf = await new GLTFLoader().loadAsync(url);
      return gltf.scene;
    })());
  }
  // Each caller gets its own clone; geometries and materials stay shared.
  return cache.get(url).then((scene) => scene.clone(true));
}

/**
 * @param {() => THREE.Object3D} primitiveFactory  builds the placeholder
 * @param {string|null} url  e.g. 'models/tuktuk.glb' (file in /public/models). null = primitive only
 * @param {{ fit?: boolean, rotationY?: number }} [options]
 *   fit: scale the model so its length (z) matches the primitive's length
 */
export function createSwappable(primitiveFactory, url = null, { fit = true, rotationY = 0 } = {}) {
  const holder = new THREE.Group();
  const primitive = primitiveFactory();
  holder.add(primitive);
  holder.userData.swapped = false;

  if (url) {
    loadModel(url)
      .then((model) => {
        model.rotation.y = rotationY;
        if (fit) {
          const target = new THREE.Box3().setFromObject(primitive).getSize(new THREE.Vector3());
          const size = new THREE.Box3().setFromObject(model).getSize(new THREE.Vector3());
          if (size.z > 0) model.scale.multiplyScalar(target.z / size.z);
          // Sit the model on the ground (y = 0), like the primitive.
          const box = new THREE.Box3().setFromObject(model);
          model.position.y -= box.min.y;
        }
        holder.remove(primitive);
        holder.add(model);
        holder.userData.swapped = true;
      })
      .catch((err) => {
        // Missing or broken file: keep the primitive, the game still works.
        console.warn(`[models] could not load ${url}, keeping primitive`, err);
      });
  }
  return holder;
}
