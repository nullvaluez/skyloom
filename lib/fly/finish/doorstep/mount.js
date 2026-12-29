import { Group, Matrix4 } from 'three';
import { getTrueScaleK } from '../../true-scale.js';
import { liftAt } from '../foot/ground/lift.js';
import { MINE, OUT, OUT_ALL, WHOLE } from '../homes/out.js';
import { softer } from '../homes/roof-look.js';
import { KNOWN_KEY } from '../numbers/known.js';
import { SIGN } from '../numbers/signs.js';
import { workshop } from '../pace/workshop.js';
import { asPicture, linked } from '../pace/when-linked.js';
import { levelOf } from './mesh.js';
import { openNear } from './near.js';
import { REACH, SPAN, changed, choose, drawnOf, factAt, factsOf, groundOf, homesRound, rowOf, standsOn } from './round.js';

/**
 * The near houses in the game: whoever is out of the aircraft and low has the homes round him built whole (house.js), each on its own plot, and the same home of
 * the rows steps back in that picture (OUT, read by homes/house-shader.js). Which ones, and where they stand: round.js. What stands is built beside the page.
 */
const KIT = '/finish/doorstep/kit.bin', R = 6378137, RAD = Math.PI / 180;
const LOOKS = 0.5, TURNS = Math.cos(2.5 * RAD); // s between two looks round; the sun has gone on so far: the light in the shade is reckoned anew
const HIGH = 420, ASKS = 4, SNOW = 0.04; // m under his feet; so many houses are asked for at once, so that the nearest is not behind twenty others; no snow lies on these roofs yet: where it lies all homes stay as they are
const COMES = 0.7, BEFORE = 0.45; // s in which a house takes the place of its plain twin, grain by grain, while that one still stands; m it is drawn before it meanwhile, or their walls would fight

/** What others lay round a drawn house is no part of it here: drives and walks (foot/ground), the letter box with its number (homes/props.js). */
const bare = (sheet) => ({ ...sheet, things: (sheet.things ?? []).filter((t) => !(t.pad && t.y < 0.1 && t.top !== 'mulch') && t.part !== 'letter') });
/** A paint measured on a photograph: lit colours are drawn 1.7 times as far apart here (numbers/facts.js paintOf). */
const calm = (paints) => Object.fromEntries(Object.entries(paints ?? {}).map(([slot, [kind, rgb, ...more]]) => [slot, [kind, softer(rgb, kind === 'leaf' ? 0.75 : 0.6), ...more]]));

/** store, open, ready: that of the browser, near.js and the question whether a house can be drawn without waiting; a check brings its own. */
export function createMount({ gl, runtime, scene, store = null, open = openNear, ready = linked }) {
  const group = new Group(), standing = new Map(), never = new Map(), place = new Matrix4(); group.name = 'doorstep'; group.matrixAutoUpdate = false;
  let near = null, opening = false, looked = -9, last = 0, land = 0, drawn = null, facts = [], text = null, told_ = true, asking = 0, dead = false; const stats = { stands: 0, whole: 0, triangles: 0, built: 0, ms: 0 }; // told_: what WHOLE says still holds
  const hand = () => workshop.kind('near house', { most: 2, restMs: 30000, open: () => new Worker(new URL('./house.hand.js', import.meta.url), { type: 'module' }) });
  const ground = (x, z) => runtime.engine?.getElevationAt((x / R) / RAD, (2 * Math.atan(Math.exp(-z / R)) - Math.PI / 2) / RAD) ?? null;
  /** The way to the sun in the house's frame, or null by night. */
  function sun(s) { const d = runtime.cinemaEnvironment?.sunDir; if (!d || d[1] < 0.02) return null; const v = [d[0] * s.right[0] + d[2] * s.right[1], d[1], d[0] * s.front[0] + d[2] * s.front[1]], l = Math.hypot(...v); return v.map((q) => q / l); }
  const turned = (a, b) => (a === null) !== (b === null) || (!!a && a[0] * b[0] + a[1] * b[1] + a[2] * b[2] < TURNS);
  /** What the hand is told of a house. */
  const told = (h) => (h.at.sheet ? { sheet: h.at.sheet } : { row: h.row, fact: h.fact, season: h.season });
  /** What is written on it: the number of the home of the rows, on its own roof and at its own door. Anew when the tile has changed its place on the card. */
  function write(h, k) {
    const { at: s } = h, { right: r, front: f } = s, x = s.x - f[0] * s.deep * k, z = s.z - f[1] * s.deep * k, tx = Math.floor(x / SPAN + 8192), ty = Math.floor(z / SPAN + 8192), tile = runtime.homes?.engine?.slots.find((t) => t?.tx === tx && t.ty === ty), said = tile ? (s.deep ? runtime.numbers?.near(x, z, s.round)[0] : runtime.numbers?.under(x, z))?.number ?? '' : '', key = said && `${said} ${tile.slot}`; if (key === h.key) return;
    h.key = key; h.rows = []; told_ = false; if (!key) return; const u = Math.round((x / SPAN + 8192 - tx) * 65536) / 65536, v = Math.round((z / SPAN + 8192 - ty) * 65536) / 65536, dx = (s.x - (tx - 8192 + u) * SPAN) / k, dz = (s.z - (ty - 8192 + v) * SPAN) / k; // a row keeps its place to 3 cm: the rest goes into the line
    hand().ask('near house', 'number', { ...told(h), text: said, carrier: { u, v, look: Math.atan2(f[0], f[1]) }, x: dx * r[0] + dz * r[1], z: dx * f[0] + dz * f[1] }, { rank: h.d }).then((rows) => {
      if (h.gone || h.key !== key) return; for (let i = 1; i < rows.length; i += SIGN) rows[i] |= (tile.slot << 16) | (MINE << 24); h.rows = [...rows]; told_ = false;
    }, () => { if (h.key === key && (h.unsaid = (h.unsaid ?? 0) + 1) < 3) h.key = ''; });
  }
  const let_ = (l) => { if (l?.mesh) { group.remove(l.mesh); l.dispose(); } }, drop = (h) => { h.gone = true; let_(h.old); h.levels.forEach(let_); h.levels = []; h.old = h.shown = null; if (h.seen >= 1) told_ = false; standing.delete(h.at.id); };
  /** One level of a house, from the hand beside the page. */
  async function build(h, level) {
    const l = (h.levels[level] = { lit: sun(h.at), mesh: null, ready: false }), t0 = performance.now(); asking++;
    try {
      const packed = await hand().ask('near house', 'house', { ...told(h), sun: l.lit, level, kit: new URL(KIT, globalThis.location.href).href }, { rank: h.d }); if (h.gone || dead || h.levels[level] !== l) return;
      if (!packed) { never.set(h.at.id, h.row[0]); drop(h); return; }
      h.floor = packed.floor; h.lamps = packed.lamps ?? []; h.waits = (packed.seed * 57) % 1 < 0.4; Object.assign(l, near.house(packed, packed, getTrueScaleK())); l.size = Math.max(...packed.hi.map((v, i) => Math.abs(v - packed.lo[i]))) / 2; Object.assign(l.mesh, { matrixAutoUpdate: false, visible: false, raycast() {} }); l.triangles = packed.triangles; group.add(l.mesh); stats.built++; stats.ms = Math.round(performance.now() - t0);
    } catch (error) { if (h.levels[level] === l) h.levels[level] = null; h.failed = (h.failed ?? 0) + 1; if (!dead) console.error('[doorstep] a near house did not come', error); } finally { asking--; }
  }
  /** All levels but the one that is seen are gone, and that one goes when a new one is ready: the light has changed, or the house. */
  const anew = (h) => { h.levels.forEach((q) => { if (q && q !== h.shown) let_(q); }); if (h.shown) h.old = h.shown; h.levels = []; };

  /** Who is near enough, from now to the next look. */
  function look(x, z, k, out) {
    land = ground(x, z) ?? land; let said = null; try { said = (store ?? globalThis.localStorage)?.getItem(KNOWN_KEY) ?? null; } catch { /* no store: its very name throws where a browser may keep nothing */ }
    if (said !== text || !drawn) { text = said; drawn = drawnOf(said).map((s) => ({ ...s, sheet: { ...bare(s.sheet), paints: calm(s.sheet.paints) } })); facts = factsOf(said); for (const h of [...standing.values()]) drop(h); }
    if (!out || (runtime.season?.snow ?? 0) > SNOW) { for (const h of [...standing.values()]) drop(h); return; }
    if (!near) { if (!opening) { opening = true; open(gl).then((n) => { near = n; }, (error) => { opening = false; console.error('[doorstep] the stuffs did not come', error); }); } return; }
    const engine = runtime.homes?.engine, far = (s) => Math.hypot(s.x - x, s.z - z) / k, { leaf = 0, autumn = 0 } = runtime.season ?? {}, season = { leaf: Math.round(leaf * 5) / 5, autumn: Math.round(autumn * 5) / 5 };
    for (const h of [...standing.values()]) {
      h.d = far(h.at); if (h.at.sheet) continue; const t = engine?.slots.find((q) => q?.tx === h.t.tx && q.ty === h.t.ty), now = t?.own ? changed(h.row, t, h.i) : 2; if (now === 2) drop(h); else if (now) { h.row = rowOf(t, h.i); h.key = ''; anew(h); }
    }
    const own = drawn.map((s) => ({ ...s, at: s, d: far(s), gone: REACH.own[1] })).filter((s) => s.d < REACH.own[0]).sort((a, b) => a.d - b.d), homes = engine ? homesRound((...q) => engine._near(...q), x, z, k, drawn).filter((p) => never.get(p.id) !== p.t.own[p.i * 16]).map((p) => ({ ...p, at: p, gone: REACH.home[1] })) : [];
    const { go, come } = choose([...standing.values()].filter((h) => !h.leaves).map((h) => ({ id: h.at.id, d: h.d, gone: h.at.sheet ? REACH.own[1] : REACH.home[1], deep: h.at.deep })), [...own, ...homes]); for (const id of go) standing.get(id).leaves = true;
    for (const { at, t = null, i = 0, d } of come) if (standing.has(at.id)) standing.get(at.id).leaves = false; else standing.set(at.id, { at, t, i, d, row: t && rowOf(t, i), fact: t && factAt(facts, at, k, t.kept[i * 8 + 2], t.kept[i * 8 + 3]), season, floor: 0, levels: [], shown: null, old: null, wants: null, seen: 0, leaves: false, gone: false, y: null, key: '', rows: [], asked: -9 });
  }

  return {
    group, stats,
    /** After every rig of the camera, before the shadow maps. lines: of the picture. */
    update(camera, now, lines = 1080) {
      const anchor = runtime.origin?.anchor, foot = runtime.foot; if (!anchor || dead) return;
      const k = getTrueScaleK(), x = camera.position.x + anchor.x, z = camera.position.z + anchor.z, out = (foot?.on === true && foot.mode !== 'sill' && (foot.agl ?? 1e4) < HIGH) || runtime.address?.close === true, /* not in the open door: the aircraft carries the eye over a street a second there, and every house on the way would change its shape twice */ pixel = 2 / (camera.projectionMatrix.elements[5] * lines), step = Math.min(0.1, Math.max(0, now - last)) / COMES; last = now;
      if (now - looked > LOOKS) { looked = now; look(x, z, k, out); } const up = Math.max(0, camera.position.y - land - 6) * k; // over the houses
      let n = 0, wide = 0; const m = 0.001, porches = (runtime.porches ??= []), held = gl?.__flyMainDraw; porches.length = stats.stands = stats.triangles = 0; // porches: the lamps at their doors, for the light round whoever stands there (foot/world/lamps.js)
      for (const h of [...standing.values()].sort((a, b) => a.d - b.d)) {
        const { at: s } = h, { right: r, front: f } = s, far = Math.max(1, Math.hypot(s.x - x, s.z - z, up) / k - (h.shown?.size ?? 12)), wants = (h.wants = levelOf(far * pixel, h.wants));
        if (!h.leaves && !(h.failed > 2) && asking < ASKS) { const l = h.levels[wants]; if (!l) build(h, wants); else if (l.mesh && turned(l.lit, sun(s))) { anew(h); build(h, wants); } }
        const next = h.levels[wants]; if (next?.mesh && !next.ready) next.ready = ready(gl, next.mesh, camera, asPicture(), scene);
        if (next?.ready && next !== h.shown) { if (h.shown) h.shown.mesh.visible = false; if (h.old && h.old !== next) { let_(h.old); h.old = null; } h.shown = next; }
        if (!h.shown) { if (h.leaves) drop(h); continue; }
        if (now - h.asked > 1.5) { h.asked = now; write(h, k); h.y = (s.sheet ? standsOn(ground, s, k) : groundOf(ground, s, h.row, k, h.floor)) ?? h.y; } const { mesh } = h.shown; if (h.y === null) { mesh.visible = false; continue; }
        const y = h.y + liftAt(s.x - anchor.x, s.z - anchor.z); mesh.visible = true;
        mesh.matrix.copy(place.set(r[0] * k * m, 0, f[0] * k * m, s.x, 0, m, 0, y, r[1] * k * m, 0, f[1] * k * m, s.z, 0, 0, 0, 1)); mesh.matrixWorldNeedsUpdate = true; stats.stands++; stats.triangles += h.shown.triangles;
        if (h.d < 60) for (const [a, b, c] of h.lamps ?? []) porches.push({ x: s.x + (r[0] * a + f[0] * (c + 0.1)) * k, y: y + b, z: s.z + (r[1] * a + f[1] * (c + 0.1)) * k, waits: h.waits, there: h.seen });
        const was = h.seen; if (h.leaves || was >= 1 || !held?.holds?.(mesh)) h.seen = Math.min(1, Math.max(0, was + (h.leaves ? -step : step))); /* while one of its programs still links, its shadow's too, it is kept out of the picture (composer-preflight.js): then its plain twin stays, or there would be no house at all */ if ((was >= 1) !== (h.seen >= 1)) told_ = false; if (h.leaves && h.seen <= 0) { drop(h); continue; } mesh.material.userData.seen.set(h.seen, h.seen < 1 ? BEFORE * k : 0);
        if (h.seen >= 1 && n < OUT.value.length) { const a = s.x - f[0] * s.deep * k, b = s.z - f[1] * s.deep * k, r1 = s.round * k; OUT.value[n++].set(a - anchor.x, b - anchor.z, r1, y); wide = Math.max(wide, Math.hypot(a - x, b - z) + r1); } // the home of the rows whose middle lies in there
      }
      OUT_ALL.value.set(x - anchor.x, z - anchor.z, wide, (stats.whole = n));
      if (!told_) { told_ = true; WHOLE.rows = Uint32Array.from([...standing.values()].flatMap((h) => (h.seen >= 1 ? h.rows : []))); WHOLE.version++; }
      const night = runtime.homes?.uniforms?.uHomeNight.value; if (near && night) near.shared.uNight.value.copy(night);
    },
    dispose() { dead = true; for (const h of [...standing.values()]) drop(h); OUT_ALL.value.set(0, 0, 0, 0); WHOLE.rows = new Uint32Array(0); WHOLE.version++; },
  };
}
