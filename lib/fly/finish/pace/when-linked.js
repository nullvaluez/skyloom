import { DoubleSide, WebGLRenderTarget } from 'three';

/**
 * "Can this be drawn without waiting?", for whoever draws a scene of his own:
 * a mask, a noise, a baked picture, a page of the cockpit.
 *
 * The first draw of a program that has not linked yet holds the page up until it
 * has, for seconds on a first visit. So ask before EVERY draw, not only before the
 * first: whatever has come into the scene since is given to the compiler as well,
 * as it would be drawn into `target`, and the answer is no until all of it has linked.
 * What is hidden is asked for as well, `shown(scene)` leaves it out. When nothing is
 * new, all this costs one look at each material.
 *
 * three makes another program for every number of lights, also for materials that no
 * light falls on. So one mesh among the lights of a scene has to be asked for `within` it.
 *
 * Whoever draws only once and is told no has to come back. scripts/finish/verify-pace-asks.mjs
 * finds whoever draws without asking.
 */
const asked = new WeakMap(); // renderer -> WeakMap(material -> { version, done })
const fresh = [], waiting = [];
let known = null, over = null;

/** Only what is visible of a scene. */
export const shown = (scene) => ({ traverse: (f) => scene.traverseVisible(f), overrideMaterial: scene.overrideMaterial });

let picture = null;
/** A target for whoever asks ahead of time for what the world's picture will draw: three makes other programs for the canvas than for a picture. */
export const asPicture = () => (picture ??= new WebGLRenderTarget(1, 1));

/** Glass drawn from behind and then from before counts a version at every draw. */
const restless = (m) => m.transparent === true && m.side === DoubleSide && m.forceSinglePass === false;

function look(m, o) {
  if (!m) return;
  const k = known.get(m);
  if (k !== undefined && (k.version === m.version || restless(m))) { if (!k.done) waiting.push(m); return; }
  waiting.push(m);
  if (fresh.at(-1)?.source !== o) fresh.push({ source: o, view: over ? Object.create(o, { material: { value: over } }) : o });
}
function visit(o) {
  if (!(o.isMesh || o.isPoints || o.isLine || o.isSprite)) return;
  const own = over ?? o.material;
  if (Array.isArray(own)) for (const m of own) look(m, o); else look(own, o);
}

export function linked(renderer, scene, camera, target = null, within = scene) {
  if (!renderer.compile || !renderer.properties) return true;
  known = asked.get(renderer);
  if (known === undefined) asked.set(renderer, (known = new WeakMap()));
  over = scene.overrideMaterial ?? null;
  scene.traverse(visit);
  if (waiting.length === 0) return true;
  if (fresh.length) {
    const list = fresh.splice(0), each = (f) => list.forEach(({ view }) => f(view)), before = renderer.getRenderTarget();
    renderer.setRenderTarget(target);
    try { renderer.compile({ traverse: each, traverseVisible: each }, camera, within); } finally { renderer.setRenderTarget(before); }
  }
  let ready = true;
  for (const m of waiting.splice(0)) {
    const { programs, currentProgram } = renderer.properties.get(m);
    let done = true;
    if (programs) for (const p of programs.values()) done = p.isReady() && done; else if (currentProgram) done = currentProgram.isReady();
    known.set(m, { version: m.version, done });
    ready = ready && done;
  }
  return ready;
}
