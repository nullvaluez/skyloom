import { Vector3 } from 'three';
import { useFlyStore } from '@/stores/fly-store';
import { localClockAt, sunElevationDeg } from '../../airport-watch-sky.mjs';
import { cinemaEnvironment } from '../../cinema-frame.js';
import { FINISH_ENCOUNTERS_CFG } from '../../finish-line.js';
import { renderView } from '../../render-view.js';
import { getBend } from '../../toy-world/world-bend.js';
import { heroSlug } from '../aircraft/models.js';
import { picture } from '../image/api.js';
import { SHOWS, boatAt, fadeOf, fitFor, turnAt } from './events.js';
import { SEEN } from './sites.js';
import { Shore } from './shore.js';

/**
 * One water and what goes on there now: says every picture which show, which second of it, how much of it is seen and where it stands, and hands
 * that to whoever draws it. A film that is wound back shows the show of that moment; photo mode holds it. Its code and files are asked for a
 * minute before a turn begins, never on another day.
 */
const EARTH_R = 6378137, SOON_MS = 75000, HINTS = { lights: 'Lights are rising over the water', parade: 'A parade of lights is on the water', salute: 'A fire boat salutes' };
const fetched = async (url) => { for (let n = 0; ; n++) { try { const r = await fetch(url); if (!r.ok) throw new Error(`${r.status}`); return await r.arrayBuffer(); } catch (e) { if (n > 2) throw e; await new Promise((ok) => { setTimeout(ok, 3000); }); } } };
/** The aircraft the player sits in and what it wears: three colours as lamps show them, the brightest channel full, the hue stronger than on a hull in the sun. Null as long as it does not stand. */
const ownCraft = ({ flight }) => { const worn = flight?.aircraftVisual, slug = heroSlug(worn?.id), paints = worn?.paints?.(); return slug && paints ? { slug, paint: paints.slice(0, 3).map(({ r, g, b }) => { const most = Math.max(r, g, b, 1e-4); return [r, g, b].map((v) => (v / most) ** 1.7); }) } : null; };
/** Who draws what: made once a turn of its kind is near. */
const PARTS = {
  station: async (s) => {
    const [{ FireBoat, ragsInTurns }, { sailingWake }, buffer] = await Promise.all([import('./boat.js'), import('../physics/ship/wake.js'), fetched('/finish/encounters/boat.bin')]), rags = await ragsInTurns(() => new Promise((ok) => { setTimeout(ok, 40); })); if (s.gone) { rags.dispose(); return null; } return new FireBoat({ parent: s.parent, buffer, rags, wakeOf: sailingWake, waves: (x, z, out) => s.runtime.waterSurfaceAt?.(x, z, out) ?? null });
  },
  // At the end the lights are the player's own aircraft; without its file the show ends a little sooner.
  lights: async (s) => {
    let craft = null; for (let n = 0; n < 40 && !(craft = ownCraft(s.runtime)) && !s.gone; n++) await new Promise((ok) => { setTimeout(ok, 500); }); // right after a start it does not stand yet
    const [{ LightShow }, buffer, own] = await Promise.all([import('./lights.js'), fetched('/finish/encounters/lights.bin'), craft && fetched(`/finish/encounters/lights/${craft.slug}.bin`).catch(() => null)]);
    return s.gone ? null : Object.assign(new LightShow({ gl: s.gl, parent: s.parent, buffer, own: own && { buffer: own, paint: craft.paint }, shore: s.shore }), { stale: () => { const now = ownCraft(s.runtime); return !!now && (now.slug !== craft?.slug || String(now.paint) !== String(craft.paint)); } });
  },
};

export class Encounters {
  /** meet: { kind, t } holds that second of a show, t: null lets it run again and again (sites.js, meetOf); null: the clock of the place. */
  constructor({ gl, runtime, site, parent, meet = null }) {
    Object.assign(this, { gl, runtime, site, parent, meet }); const p = runtime.engine.geoToWorld(site.at[1], site.at[0]); this.x = p.x; this.z = p.z; this.k = Math.cosh(p.z / EARTH_R);
    this.shore = new Shore(p.x, p.z, this.k); this.parts = {}; this.event = null; this.turn = null; this.mood = 0; this.level = null; this.asked = this.looked = -Infinity; this.yaw = null; this.zero = null; this.said = null; this.gone = false; this.lies = null; this.there = null; this.sailed = null; this.stats = { ms: 0 };
  }
  /** The moment of the picture, UTC in ms. */
  clock() { const { replay, traffic } = this.runtime; return (window.__flySunOverride ?? Date.now()) + (replay?.taken ? 1000 * (traffic?.shiftSec || 0) : 0); }
  sky() { const { sky, weather } = this.runtime, wx = weather?.wx; if (!wx?.found) return null; return { wind: Math.hypot(wx.windX ?? 99, wx.windZ ?? 0), sees: wx.report?.visPlus ? Math.max(1e4, wx.visM ?? 1e4) : wx.visM ?? 2e4, wet: (sky?.wetness ?? 0) > 0.15 || (sky?.air?.rain ?? 0) > 0.05 || (sky?.air?.snow ?? 0) > 0.05 }; }
  /** The turn that is on, or on in a minute. */
  _plan(now) {
    const { site, runtime } = this, [lat, lon] = site.at, asks = { ahead: localClockAt(lat, lon, now).offsetH, sunAt: (ms) => sunElevationDeg(lat, lon, ms), can: FINISH_ENCOUNTERS_CFG, fires: !!runtime.newyear?.on || !!runtime.rocket };
    const turn = turnAt(site, now, asks), soon = turn ?? turnAt(site, now + SOON_MS, asks); if (soon && PARTS[soon.kind]) this._bring(soon.kind); this.lies = boatAt(site, now, asks); return turn;
  }
  _bring(kind) {
    const old = this.parts[kind]; if (old?.stale?.() && !(this.event?.t > 0)) { old.dispose(); delete this.parts[kind]; } // another aircraft, or another paint, than at the last turn
    if (kind in this.parts || !PARTS[kind]) return; this.parts[kind] = null; PARTS[kind](this).then((part) => { this.parts[kind] = part; }).catch(() => { setTimeout(() => { delete this.parts[kind]; }, 20000); });
  }

  /** Once a picture, after the camera. rows: of the picture. */
  update(dt, camera, rows) {
    const t0 = performance.now(), { runtime, site, meet } = this, { anchor } = runtime.origin, eye = camera.position, km = Math.hypot(eye.x + anchor.x - this.x, eye.z + anchor.z - this.z) / this.k / 1000;
    if (t0 - this.asked > 1000) { this.asked = t0; const g = runtime.engine.getGroundAt?.(site.at[1], site.at[0]); if (Number.isFinite(g?.elev) && !(g.tileZ < 11)) this.level = g.elev; }
    this.shore.update(runtime.land?.kits, anchor); const held = useFlyStore.getState().cameraMode === 'photo' && (this.event || this.sailed);
    if (!held) {
      if (meet) { const part = PARTS[meet.kind] ? meet.kind : 'station', { lasts } = SHOWS[meet.kind]; this._bring(part); if (this.zero === null && !runtime.worldLoading && this.parts[part]) this.zero = t0; const t = meet.t ?? (this.zero === null ? 0 : ((t0 - this.zero) / 1000 - 3) % (lasts + 8)); this._set(meet.kind, t, lasts, km, 1); if (part === 'station') this.sailed = { kind: meet.kind, t, lasts, way: 1 }; } else {
        const now = this.clock(); if (t0 - this.looked > 250) { this.looked = t0; const turn = this._plan(now); if (turn?.at !== this.turn?.at || turn?.kind !== this.turn?.kind) { this.turn = turn; this.mood = turn && fitFor(turn.kind, this.sky()) ? 1 : 0; this.flew = this.mood === 1; this.shut = false; } }
        const { turn } = this; if (turn) { const fit = !this.shut && fitFor(turn.kind, this.sky()); if (fit) this.flew = true; this.mood = Math.min(1, Math.max(0, this.mood + (fit ? dt : -dt) / 6)); if (!fit && this.mood === 0 && this.flew) this.shut = true; this._set(turn.kind, (now - turn.at) / 1000, turn.lasts, km, this.mood); } else this.event = null; this._lies(now, km, camera); // weather that turns ends it within seconds, and it does not begin again before the next turn; whoever comes in the middle of a turn has no weather yet, or that of the last place: then it begins as soon as the sky is known
      }
    }
    const { event } = this, b = getBend(), dx = this.x - anchor.x - b.cx, dz = this.z - anchor.z - b.cz, level = this.level, racing = ['armed', 'running', 'finished'].includes(runtime.run?.state) || !!runtime.scenicRun;
    // The show turns its side to whoever looks, no faster than its outermost drones can fly.
    if (event) { const want = Math.atan2(eye.x + anchor.x - this.x, eye.z + anchor.z - this.z); if (this.yaw === null || event.fade < 0.02 || event.t < 1) this.yaw = want; else { const off = Math.atan2(Math.sin(want - this.yaw), Math.cos(want - this.yaw)), most = 0.035 * dt; this.yaw += Math.max(-most, Math.min(most, off * dt * 0.5)); } } else this.yaw = null;
    const view = runtime.foot?.on ? runtime.flight : runtime.flight && renderView(runtime.flight), guest = view?.forward ? { at: view.pos, way: view.forward((this.way ??= new Vector3())) } : null;
    const frame = event && level !== null && !(racing && event.kind === 'lights') ? { ...event, x: this.x, y: level - (dx * dx + dz * dz) * b.k, z: this.z, k: this.k, yaw: this.yaw, rows, km, guest, dt } : null;
    for (const [kind, part] of Object.entries(this.parts)) part?.update(kind === 'station' ? this._sails(km, held ? 0 : dt, rows, { x: eye.x + anchor.x, y: eye.y, z: eye.z + anchor.z }, level === null ? null : level - (dx * dx + dz * dz) * b.k) : frame?.kind === kind ? frame : null);
    if (event && event.t > 0 && event.fade > 0.05 && this.said !== event.kind && !runtime.worldLoading && !racing) { this.said = event.kind; this._hint(event.kind, camera, km); } this.stats.ms += (performance.now() - t0 - this.stats.ms) * 0.05;
  }
  /** Is the boat there, and what does it do? It comes and goes only where nobody sees it: from afar or behind one's back. */
  _lies(now, km, camera) {
    const { lies, runtime } = this; if (lies && km < SEEN[lies.kind][1] + 2.5) this._bring('station');
    if (!!lies !== this.there) { const m = camera.matrixWorld.elements, { anchor } = runtime.origin, x = this.x - anchor.x - camera.position.x, z = this.z - anchor.z - camera.position.z, d = Math.hypot(x, z) || 1; if (this.there === null || km > 2.5 || -(x * m[8] + z * m[10]) / d < 0.1) this.there = !!lies; }
    this.sailed = !this.there ? null : lies ? { kind: lies.kind, t: (now - lies.at) / 1000, lasts: lies.lasts, way: lies.way } : this.sailed;
  }
  _sails(km, dt, rows, eye, y) {
    const { sailed, runtime, event, site } = this, wx = runtime.weather?.wx; if (!sailed || y === null) return null; const reach = SEEN[sailed.kind];
    return { ...sailed, seen: fadeOf(99, 1e9, km, reach), pumps: event?.kind === 'salute' ? this.meet ? 1 : this.mood : 0, x: this.x, z: this.z, level: this.level, y, heading: site.heading + (sailed.way < 0 ? 180 : 0), k: this.k, rows, dt, eye, wind: [wx?.windX ?? 1.5, wx?.windZ ?? 1], sunny: runtime.sky?.air?.sunEye ?? 1, night: Math.min(1, cinemaEnvironment.night * 1.4), light: picture.exposure ** -0.65 };
  }
  /** The boat as others ask for it: where it is, so that the fleet keeps clear of it (BoatsLayer), and what throws a shadow of its own near the eye (light/sun-rig.js). */
  get boat() { const { station } = this.parts; return station?.hull.visible ? station.at : null; }
  get caster() { const { station } = this.parts; return station?.hull.visible && station.near < 450 ? station.caster : null; }
  _set(kind, t, lasts, km, mood) { this.event = { kind, t, lasts, fade: fadeOf(t, lasts, km, SEEN[kind]) * mood }; }
  _hint(kind, camera, km) {
    const { anchor } = this.runtime.origin, m = camera.matrixWorld.elements, x = this.x - anchor.x - camera.position.x, z = this.z - anchor.z - camera.position.z, d = Math.hypot(x, z) || 1, flat = Math.hypot(m[8], m[10]) || 1, lx = -m[8] / flat, lz = -m[10] / flat, ahead = (x * lx + z * lz) / d, right = (z * lx - x * lz) / d;
    if (km > 0.6) this.runtime.prompts?.push({ id: 'show', text: `${HINTS[kind]}, ${ahead > 0.9 ? 'straight ahead' : ahead < -0.6 ? 'behind you' : right > 0 ? 'to your right' : 'to your left'}`, priority: 5, ttlMs: 6500 });
  }
  dispose() { this.gone = true; for (const part of Object.values(this.parts)) part?.dispose(); this.shore.dispose(); this.parts = {}; }
}
