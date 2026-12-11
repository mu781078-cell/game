/* WAR AGAIN custom GLB character loader.
 * Uses the project's locally installed Three.js package through Vite.
 * The existing combat renderer remains the fallback until its mesh bridge is active.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

(function (VD) {
  const loader = new GLTFLoader();
  const cache = new Map();

  function loadCharacter(url) {
    if (cache.has(url)) return cache.get(url);
    const task = new Promise((resolve, reject) => {
      loader.load(url, (gltf) => {
        const root = gltf.scene || gltf.scenes?.[0];
        if (!root) return reject(new Error('GLB file mein scene nahi mila.'));
        root.traverse((node) => {
          if (node.isMesh) {
            node.castShadow = true;
            node.receiveShadow = true;
            if (node.material) {
              const materials = Array.isArray(node.material) ? node.material : [node.material];
              materials.forEach((mat) => { mat.side = THREE.DoubleSide; });
            }
          }
        });
        const box = new THREE.Box3().setFromObject(root);
        const size = new THREE.Vector3();
        box.getSize(size);
        const height = Math.max(size.y, 0.001);
        root.scale.setScalar(1.8 / height);
        const centered = new THREE.Box3().setFromObject(root);
        const center = new THREE.Vector3();
        centered.getCenter(center);
        root.position.sub(center);
        root.userData.animations = gltf.animations || [];
        resolve({ scene: root, animations: gltf.animations || [], mixer: null });
      }, undefined, reject);
    });
    cache.set(url, task);
    task.catch(() => cache.delete(url));
    return task;
  }

  VD.GLBCCharacter = {
    load: loadCharacter,
    clear(url) { if (url) cache.delete(url); else cache.clear(); },
    createMixer(model) {
      if (!model?.scene || !model.animations?.length) return null;
      model.mixer = new THREE.AnimationMixer(model.scene);
      return model.mixer;
    },
    update(model, deltaSeconds) { model?.mixer?.update(deltaSeconds); }
  };
})(window.VD = window.VD || {});
