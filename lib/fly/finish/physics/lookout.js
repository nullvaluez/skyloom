import { Vector3 } from 'three';
import { buildingHit, nearbyBuildingSurfaces } from '../../building-contact.js';
import { G, lag, smooth } from '../flight/core.js';

const AHEAD = [0.9, 1.7, 2.8, 4.4, 6.5]; // s, for an aircraft that answers at once; a heavy one looks further
const RINGS = 4; // pieces the way ahead is cut into for what stands on the ground
const HOLDS = 2.5; // s the present turn or pull is taken to go on
const REACT = 0.45; // s a pilot needs to believe it
const NEAR = 1500; // m above the ground there is nothing to watch for
const bend = new Vector3();
const from = new Vector3();
const to = new Vector3();

/**
 * Looks along the path the aircraft is on and says how much of what it can still do it would take to miss what stands
 * there: danger 0 (nothing in the way, or a landing where one can land) to 1 (now or never). `sec`: until the contact.
 * A jet is warned late because it can turn away late, an airliner early. One question a frame, in turn.
 */
export function createLookout({ runtime, heightAt }) {
  const buildings = nearbyBuildingSurfaces(runtime);
  const need = new Float64Array(AHEAD.length + RINGS); // g it takes to miss what each question found
  const when = new Float64Array(AHEAD.length + RINGS).fill(Infinity);

  /** Where the aircraft will be in t seconds, scene units. */
  const ahead = (out, pos, core, t, k) => {
    const s = t < HOLDS ? 0.5 * t * t : HOLDS * t - 0.5 * HOLDS * HOLDS;
    out.x = pos.x + (core.vel.x * t + bend.x * s) * k;
    out.y = pos.y + core.vel.y * t + bend.y * s;
    out.z = pos.z + (core.vel.z * t + bend.z * s) * k;
    return out;
  };

  const lookout = {
    danger: 0, sec: Infinity,
    reset() {
      need.fill(0);
      when.fill(Infinity);
      lookout.danger = 0;
      lookout.sec = Infinity;
    },
    /** site: what the referee knows of runways and fields ahead; k: scene units a metre; tick: counts the frames, on the even ones the land is asked, on the odd ones the city. */
    frame(dt, flight, core, site, crew, k, tick) {
      const { F, agl } = core;
      if (core.down || core.onWheels > 0 || agl > NEAR) return lookout.reset();
      const { pos } = flight;
      const { answer } = crew;
      const late = answer + REACT;
      bend.crossVectors(core.pathRate, core.vel);
      const room = 3 + 0.5 * F.b * Math.abs(Math.sin(core.bank));
      const n = tick >> 1;
      if (tick % 2 === 0) {
        const i = n % AHEAD.length;
        const t = AHEAD[i] * (1 + 0.6 * answer);
        ahead(to, pos, core, t, k);
        const h = heightAt(to.x, to.z);
        const short = h == null ? -1 : h + room - to.y; // m it is too low there
        need[i] = 0;
        when[i] = Infinity;
        if (short <= 0) return this.sum(dt, core);
        const closing = (short - room + agl) / t; // m/s the aircraft and the ground come together at, on the average
        // Slow, wheels out and something to land on ahead: the ground is where it wants to go.
        const lands = core.gear > 0.5 ? core.eas < 1.75 * crew.gear.approach && (site.runway || site.field) : core.eas < 1.35 * crew.gear.approach;
        if (lands && closing < 2.6 * F.sink && h - (pos.y - agl) < 0.05 * core.speed * t + 6) return this.sum(dt, core);
        need[i] = (2 * short) / Math.max(0.3, t - late) ** 2 / G;
        when[i] = (t * agl) / Math.max(1, agl + short - room);
      } else {
        const j = n % RINGS;
        const reach = (1.8 + 2.2 * answer) / RINGS; // s a piece
        need[AHEAD.length + j] = 0;
        when[AHEAD.length + j] = Infinity;
        if (agl > 480) return this.sum(dt, core);
        ahead(from, pos, core, j * reach, k);
        ahead(to, pos, core, (j + 1) * reach, k);
        const low = Math.min(from.y, to.y);
        for (const c of buildings.queryColumns((from.x + to.x) / 2, (from.z + to.z) / 2, (0.5 * reach * core.speed + 0.4 * F.b) * k, 64, true, low - 1)) {
          if (c.topY < low - 1) continue;
          if (c.ship && c.part === 'hull' && site.runway?.deck === c.ship) continue; // the deck one is about to land on
          const hit = buildingHit(from, to, c);
          if (hit > 1) continue;
          const at = (j + hit) * reach;
          // Over it or round it, whichever is less.
          const miss = Math.min(c.topY + room - from.y - (to.y - from.y) * hit, 0.7 * (c.r / k) + 0.5 * F.b);
          const g = (2 * miss) / Math.max(0.2, at - late) ** 2 / G;
          if (g > need[AHEAD.length + j]) { need[AHEAD.length + j] = g; when[AHEAD.length + j] = at; }
        }
      }
      this.sum(dt, core);
    },
    sum(dt, core) {
      let most = 0;
      lookout.sec = Infinity;
      for (let q = 0; q < need.length; q++) {
        most = Math.max(most, need[q]);
        if (need[q]) lookout.sec = Math.min(lookout.sec, when[q]);
      }
      const want = smooth(0.25, 0.75, most / Math.max(0.3, core.spare));
      lookout.danger = lag(lookout.danger, want, want > lookout.danger ? 18 : 5, dt);
      if (lookout.danger < 0.005) lookout.danger = 0;
    },
  };
  return lookout;
}
