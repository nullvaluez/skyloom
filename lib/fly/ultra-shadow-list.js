import { Object3D, PCFShadowMap, REVISION } from 'three';
import { ultraActive, ultraLive, ultraPaths } from './ultra-cpu.js';

// r185's directional PCF pass walks the same tree once per light. Our own
// hooks change only counts and draw ranges. If a hook can change membership
// between cascades, keep Three's per-light traversal for the whole pass.
const owned = new WeakMap();
const base = Object3D.prototype;
export function registerRangeHooks(mesh, before = base.onBeforeShadow, after = base.onAfterShadow) {
  if (before !== base.onBeforeShadow || after !== base.onAfterShadow) return;
  mesh.userData.paceRange = true; // the same for finish/pace/submit.js
  if (ultraPaths.shadows) owned.set(mesh, { before: mesh.onBeforeShadow, after: mesh.onAfterShadow });
}

function collect(object, roots, inside) {
  if (object.visible === false) return true;
  if (object.castShadow && (object.isMesh || object.isLine || object.isPoints)) {
    if (object.onBeforeShadow !== base.onBeforeShadow || object.onAfterShadow !== base.onAfterShadow) {
      const pair = owned.get(object);
      if (!pair || pair.before !== object.onBeforeShadow || pair.after !== object.onAfterShadow) return false;
    }
    // Retain the original subtree at a casting parent. Three will still
    // visit its descendants, in order, whether the parent passes culling
    // or not. Validate child hooks but never submit those children twice.
    if (!inside) roots.push(object);
    inside = true;
  }
  const children = object.children;
  for (let i = 0; i < children.length; i++) {
    if (!collect(children[i], roots, inside)) return false;
  }
  return true;
}

export function installShadowList(renderer, stats) {
  if (REVISION !== '185' || !renderer.shadowMap) return;
  function attach() {
    const shadow = renderer.shadowMap, render = shadow.render;
    const roots = [];
    // Only renderObject and shadow-type invalidation read the scene in
    // WebGLShadowMap r185. Invalidation must see every material, even hidden.
    let owner = null;
    const view = { visible: true, layers: null, children: roots, traverse: fn => owner.traverse(fn) };
    shadow.render = function renderShadows(lights, scene, camera) {
      if (!ultraLive || !ultraActive.shadows || !this.enabled || !(this.autoUpdate || this.needsUpdate) ||
          this.type !== PCFShadowMap || owner || !scene.isScene || lights.length < 2 ||
          !lights.every(light => light.isDirectionalLight)) return render.apply(this, arguments);
      owner = scene;
      view.layers = scene.layers;
      try {
        if (!collect(scene, roots, false)) {
          stats.fallback++;
          return render.apply(this, arguments);
        }
        stats.shadowLists++;
        stats.roots += roots.length;
        return render.call(this, lights, view, camera);
      } finally {
        owner = view.layers = null;
        roots.length = 0;
      }
    };
  }
  attach();
  // Three reinstantiates its shadow manager on context restoration.
  renderer.domElement?.addEventListener('webglcontextrestored', attach);
}
