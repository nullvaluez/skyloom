import { Matrix4 } from 'three';
import { createFlightState } from '../flight/state.js';

/**
 * What is drawn for the first time in the middle of a flight needs its program linked, its buffers sent and its targets
 * made just then, and the picture waits or goes without it. So each mesh of ours is drawn once behind the curtain, as
 * nothing: no pixel of it is covered, but from then on nothing about it is new.
 */
const still = new Matrix4();

export class Rehearsal {
  constructor() { this.waiting = new Set(); }

  call(meshes) {
    const { waiting } = this;
    for (const m of meshes) {
      const own = m.onBeforeRender;
      waiting.add(m);
      m.onBeforeRender = (...a) => {
        own.apply(m, a);
        if (!waiting.delete(m)) return;
        m.onBeforeRender = own;
        m.visible = false; // whoever has something to show says so in the next frame
      };
    }
  }
  /** Nobody will draw these any more. */
  dismiss(meshes) { for (const m of meshes) this.waiting.delete(m); }

  /** The code of rare moments too: run for the first time it takes ten times as long as ever after. Lands, crashes and frightens birds unseen, then clears it all away. */
  dress({ player, birds, spray, bits, marks }) {
    const s = createFlightState();
    Object.assign(s, { agl: 3, tas: 66, spool: 1 });
    s.pos.y = 3;
    s.vel.set(0, 0, -66);
    const how = { dry: 1, wet: 0.5, film: false, tempC: -5 };
    for (const kind of ['runway', 'grass', 'snow', 'shallows']) {
      s.surface = kind;
      for (let i = 0; i < 6; i++) {
        s.t += 1 / 60;
        s.pos.z -= 1.1;
        s.events = [{ type: 'touch', kind, part: 'left', x: 0, y: 0, z: s.pos.z, along: 60, force: 0.5 }];
        for (const w of s.wheels) Object.assign(w, { load: 1, skid: 1, spin: 10 * i });
        player.touch.step(s, still, s.t, how);
      }
    }
    for (const kind of ['terrain', 'water']) player.crash.burst(s, kind, 0, s.t);
    birds.rise([0, 1, 0], 0, -200, { fx: 0, fz: -1, aside: 40, k: 1, y: 0 }, s.t, 1);
    for (const o of [birds, spray, bits, marks]) o.clear();
    player.touch.kinds.length = 0;
    player.forget();
  }

  /** Once a frame, after everybody has said whether he is to be seen. */
  stage() {
    for (const m of this.waiting) {
      m.visible = true;
      if (m.geometry.instanceCount === 0) m.geometry.instanceCount = 1; // an empty one would not be drawn at all
    }
  }
}
