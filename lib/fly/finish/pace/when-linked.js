/**
 * "Can this be drawn without waiting?", for whoever draws something of his own:
 * a mask, a noise, a baked picture.
 *
 * The first draw of a program that has not linked yet holds the page up until it
 * has, for seconds on a first visit. The first question starts the compiler for
 * the scene as it would be drawn into `target`; draw once the answer is yes.
 */
const answers = new WeakMap(); // renderer -> WeakMap(scene -> { done })

export function linked(renderer, scene, camera, target = null) {
  if (!renderer.compileAsync) return true;
  let known = answers.get(renderer);
  if (!known) answers.set(renderer, (known = new WeakMap()));
  let answer = known.get(scene);
  if (!answer) {
    known.set(scene, (answer = { done: false }));
    const before = renderer.getRenderTarget(), done = () => { answer.done = true; };
    renderer.setRenderTarget(target);
    try { renderer.compileAsync(scene, camera).then(done, done); } finally { renderer.setRenderTarget(before); }
  }
  return answer.done;
}
