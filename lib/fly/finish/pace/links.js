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
 *
 * Whoever draws a program without having asked stands still until it has linked,
 * and the picture with him. `heldBy()` names them; on a page under review each
 * says so in the console, and slot.cjs puts that into the log of every capture.
 * Whoever shows the same again in the next picture (the world, the sun's maps) is
 * `patient`: then the first question to a program that has not linked throws
 * NOT_YET, before three has bound anything, and submit.js leaves the thing out.
 *
 * Whoever throws a program away that still links makes the graphics process wait
 * for it, and every picture with it: 2.9 s over Midtown, for an airport that had
 * come and gone. Such a program is kept until it has linked, and deleted then.
 */
export const NOT_YET = Object.freeze({ notYet: true });
const DONE = 0x91b1, WATCHED = 120, QUIET_MS = 1000, PATIENCE_MS = 4000, SHORT_MS = 1.5, FULL_MS = 6, HELD_MS = 8, HELD_MOST = 200, LATE_MS = 30000, AGAIN_MS = 5000, KEPT_MS = 180000;

export function installLinks(renderer, review = false) {
  const gl = renderer.getContext();
  if (!gl.getExtension('KHR_parallel_shader_compile')) return null;
  const begin = gl.linkProgram.bind(gl), ask = gl.getProgramParameter.bind(gl), drop = gl.deleteProgram.bind(gl);
  const known = new WeakMap(), old = new Set(), linked = new Set(), dying = new Set(); // old: Chrome no longer watches it; linked: its uniforms are not here yet; dying: thrown away while it links
  const stats = { links: 0, old: 0, met: 0, worstMs: 0, buried: 0 }, held = [];
  let frameAt = -Infinity, turnAt = -Infinity, askedAt = -Infinity, buriedAt = -Infinity, heldAt = 0, fence = null, meeting = false;

  /** No name of its own? Then its last values tell whose it is. */
  const nameOf = (q) => q?.name || `${q?.type ?? 'program'} (${q?.getUniforms().seq.slice(-6).map((u) => u.id).join(' ')})`;

  /** The first question to a program that is another one than "linked yet?" waits until it has. */
  function first(p, what, r) {
    r.used = true;
    const t0 = performance.now(), answer = ask(p, what), ms = performance.now() - t0;
    if (ms > HELD_MS && held.length < HELD_MOST) {
      const q = renderer.info.programs.find((x) => x.program === p), it = { q, ms: Math.round(ms), at: Math.round(t0), since: Math.round(t0 - r.born), asked: meeting };
      held.push(it);
      if (review) queueMicrotask(() => console.info(`held ${it.ms} ms by ${nameOf(q)} at ${(it.at / 1000).toFixed(1)} s, ${it.asked ? 'met in its turn' : 'nobody had asked'}, begun ${it.since} ms before`));
    }
    return answer;
  }

  /** Has everything been done that the last frame gave? Asking a fence costs nothing. */
  function idle() {
    if (fence === null || gl.clientWaitSync(fence, 0, 0) === gl.TIMEOUT_EXPIRED) return false;
    gl.deleteSync(fence); fence = null;
    return true;
  }

  /** ms: how long this may take, a third of it more for questions; pause: how often old programs are asked for. */
  function turn(ms, pause) {
    // The first answer waits for everything the card was given before it; the others are there by then. So the clock starts behind it: on a full
    // card a turn met one program or none, and what needed four of them (the forest's pictures of far trees) came half a minute late.
    const begun = turnAt = performance.now(); let t0 = begun, waited = false;
    const late = () => performance.now() - t0 > ms, answered = () => { if (!waited) { waited = true; t0 = performance.now(); } };
    // What has linked comes first. The questions used to: after a first start on a full card ten old programs that still linked took every turn for themselves, and sixty that had linked
    // waited minutes behind them. The owner stood in the open door over a land without a house, a tree or water in its ponds.
    const meet = () => {
      for (const p of linked) {
        if (late()) break;
        linked.delete(p); meeting = true;
        renderer.info.programs.find((q) => q.program === p)?.getUniforms(); meeting = false;
        known.get(p).met = true; stats.met++; answered();
      }
    };
    meet();
    if (begun - askedAt >= pause) {
      askedAt = begun; let from = performance.now();
      for (let n = old.size; n > 0 && performance.now() - from <= ms / 3; n--) { const [p] = old, first_ = !waited; old.delete(p); (ask(p, DONE) === false ? old : linked).add(p); answered(); if (first_) from = t0; }
      meet();
    }
    stats.worstMs = Math.max(stats.worstMs, performance.now() - begun);
  }

  /** Whoever waits for a program whose turn never comes (nobody told of the frames, a fault in here) would wait for good, and the thing it draws would be missing for good.
   *  So after half a minute the driver itself is asked, every five seconds. */
  function late(p, r) {
    const now = performance.now();
    if (now - r.born < LATE_MS || now - (r.tried ?? -Infinity) < AGAIN_MS) return false;
    r.tried = now;
    return (r.met = ask(p, DONE) !== false);
  }

  /** May this one be deleted without anybody waiting? Of one that Chrome no longer watches nobody asks: it only has to be old enough, and on a slow PC with an empty cache the ground links for longer than LATE_MS. */
  const linking = (p, r) => (stats.links - r.at >= WATCHED ? performance.now() - r.born < KEPT_MS : ask(p, DONE) === false);
  function bury() {
    buriedAt = performance.now();
    for (const p of dying) if (!linking(p, known.get(p))) { dying.delete(p); drop(p); }
  }

  const lane = {
    on: true, stats, patient: false,
    /** Who held a picture, for how long, and whether its turn had come (asked) or somebody drew it too early. */
    heldBy: () => held.map(({ q, ...rest }) => ({ name: nameOf(q), ...rest })),
    /** Before anything of a frame has gone to the card. covered: nobody sees a long one. */
    startFrame(covered) {
      frameAt = performance.now();
      if (dying.size > 0 && frameAt - buriedAt > 250) bury();
      if (old.size === 0 && linked.size === 0) return;
      if (covered) turn(12, 60);
      else if (idle()) { heldAt = 0; turn(SHORT_MS, 250); }
      // On a full card the wait for the first answer is what a turn costs: so it does more there, and comes sooner the more has linked and is missing in the picture.
      else if (frameAt - (heldAt ||= frameAt) > PATIENCE_MS / (Math.min(4, 1 + (old.size + linked.size) / 4) + Math.min(4, linked.size / 6))) { heldAt = 0; turn(FULL_MS, 250); }
    },
    /** After the last call of a frame. */
    endFrame() {
      if (old.size === 0 && linked.size === 0) return;
      if (fence !== null) gl.deleteSync(fence);
      fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    },
  };
  gl.linkProgram = (p) => { known.set(p, { at: ++stats.links, born: performance.now(), met: false, used: false }); begin(p); };
  // Whoever still waits for one that is gone hears "yes" and waits no longer.
  gl.deleteProgram = (p) => {
    const r = known.get(p), wait = lane.on && r !== undefined && !r.met && !r.used && !linked.has(p) && linking(p, r);
    old.delete(p); linked.delete(p); if (r) r.met = true;
    if (!wait) { drop(p); return; }
    dying.add(p); stats.buried++;
    if (review) console.info(`held: nobody, a program is thrown away ${Math.round(performance.now() - r.born)} ms after it was begun, and deleted when it has linked`);
  };
  gl.getProgramParameter = (p, what) => {
    const r = known.get(p);
    if (r === undefined || (r.used && what !== DONE)) return ask(p, what);
    if (what !== DONE) {
      if (lane.patient && !meeting && gl.getProgramParameter(p, DONE) !== true) throw NOT_YET;
      return first(p, what, r);
    }
    if (!lane.on) return ask(p, what);
    if (r.met || r.used) return true;
    if (!linked.has(p) && !old.has(p)) {
      if (stats.links - r.at >= WATCHED) { old.add(p); stats.old++; } else if (ask(p, DONE) !== false) linked.add(p);
    }
    // No frames yet, or none any more: then whoever asks takes the turn.
    const now = performance.now();
    if (now - frameAt > QUIET_MS && now - turnAt > 30) turn(12, 60);
    return r.met || late(p, r);
  };
  return lane;
}
