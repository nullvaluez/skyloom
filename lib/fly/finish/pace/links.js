/**
 * "Has this program linked?" without standing still for the answer.
 *
 * Chrome watches the last 128 programs that were begun and answers for those
 * on the page's side. An older one (the ground links for half a minute, and two
 * hundred others are begun meanwhile) has to be asked for in the graphics
 * process, and that answers when it has done everything it was given: 10 to
 * 300 ms, for each of several pollers, every 10 ms. The first use of a program
 * asks it the same way for its uniforms.
 *
 * Both questions are put at the start of a frame here, a few at a time, and
 * only when the card has finished the frame before: then the graphics process
 * has nothing left to do and answers at once. In between the answer is "not
 * yet".
 */
const DONE = 0x91b1, WATCHED = 120, QUIET_MS = 1000, PATIENCE_MS = 4000;

export function installLinks(renderer) {
  const gl = renderer.getContext();
  if (!gl.getExtension('KHR_parallel_shader_compile')) return null;
  const begin = gl.linkProgram.bind(gl), ask = gl.getProgramParameter.bind(gl), drop = gl.deleteProgram.bind(gl);
  const known = new WeakMap(), old = new Set(), linked = new Set(); // old: Chrome no longer watches it; linked: its uniforms are not here yet
  const stats = { links: 0, old: 0, met: 0, worstMs: 0 };
  let frameAt = -Infinity, turnAt = -Infinity, askedAt = -Infinity, heldAt = 0, fence = null;

  /** Has everything been done that the last frame gave? Asking a fence costs nothing. */
  function idle() {
    if (fence === null || gl.clientWaitSync(fence, 0, 0) === gl.TIMEOUT_EXPIRED) return false;
    gl.deleteSync(fence); fence = null;
    return true;
  }

  /** ms: how long this may take; pause: how often old programs are asked for. */
  function turn(ms, pause) {
    const t0 = turnAt = performance.now(), late = () => performance.now() - t0 > ms;
    if (t0 - askedAt >= pause) {
      askedAt = t0;
      for (let n = old.size; n > 0 && !late(); n--) { const [p] = old; old.delete(p); (ask(p, DONE) === false ? old : linked).add(p); }
    }
    for (const p of linked) {
      if (late()) break;
      linked.delete(p);
      renderer.info.programs.find((q) => q.program === p)?.getUniforms();
      known.get(p).met = true; stats.met++;
    }
    stats.worstMs = Math.max(stats.worstMs, performance.now() - t0);
  }

  const lane = {
    on: true, stats,
    /** Before anything of a frame has gone to the card. covered: nobody sees a long one. */
    startFrame(covered) {
      frameAt = performance.now();
      if (old.size === 0 && linked.size === 0) return;
      if (covered) turn(12, 60);
      else if (idle() || frameAt - (heldAt ||= frameAt) > PATIENCE_MS) { heldAt = 0; turn(1.5, 250); }
    },
    /** After the last call of a frame. */
    endFrame() {
      if (old.size === 0 && linked.size === 0) return;
      if (fence !== null) gl.deleteSync(fence);
      fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    },
  };
  gl.linkProgram = (p) => { known.set(p, { at: ++stats.links, met: false }); begin(p); };
  // Whoever still waits for one that is gone hears "yes" and waits no longer.
  gl.deleteProgram = (p) => { old.delete(p); linked.delete(p); const r = known.get(p); if (r) r.met = true; drop(p); };
  gl.getProgramParameter = (p, what) => {
    const r = what === DONE && lane.on ? known.get(p) : undefined;
    if (r === undefined || r.met) return r === undefined ? ask(p, what) : true;
    if (!linked.has(p) && !old.has(p)) {
      if (stats.links - r.at >= WATCHED) { old.add(p); stats.old++; } else if (ask(p, DONE) !== false) linked.add(p);
    }
    // No frames yet, or none any more: then whoever asks takes the turn.
    const now = performance.now();
    if (now - frameAt > QUIET_MS && now - turnAt > 30) turn(12, 60);
    return r.met;
  };
  return lane;
}
