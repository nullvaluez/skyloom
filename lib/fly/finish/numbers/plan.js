import { CHIMNEY, FORM, PORCH, ROOF, TOLD } from '../homes/row.js';
import { split, toFrame, toRow } from './fit.js';
import { AHEAD, chimneyFor, doorFor, entryOf, gateFor, makeRoom, seenFrom, usualGate } from './laser/doors.js';
import { asRow, layRoofs } from './laser/lay.js';

/** The walls of homes built since about 1990, m over the floor: the middle half of 978 of them that a laser has measured in one suburb, one storey and two; those by lot are lower by a hand and more. */
const NEW = { kin: 168, low: [2.85, 3.5], tall: [5.65, 6.15] };
/** A roof that falls less than this is no roof of shingles: a block of the south, built level. */
const FLAT = 0.08;
/** Metres to the ridge under which a house that was measured by laser has one storey; storeys by the metres to the top of its walls, where the laser told its roofs. */
const ONE_STOREY = 6.3, storeysOf = (wall) => (wall < 4.6 ? 1 : wall < 7.6 ? 2 : wall < 10.4 ? 3 : 4);

/**
 * A detached home on its true outline (truth.js puts it on h.open): the largest rectangle is its body, the next ones its wings. What the outline and the height
 * say is not drawn by lot: storeys, plan, where the garage can be. The rest is, as detached() of homes/styles.js does it. Null where the outline does not go
 * into a row. Where a laser has told its roofs (h.open.laser, ./laser/) they are what stands there, and the outline is not asked. h: a home from layOut(), r(n): its dice, S: how the place builds. Returns { o, x, z } as detached() does.
 */
export function planned(h, r, S, detached) {
  const told = h.open.laser && byLaser(h, r, S, detached); if (told) return told;
  const { ring, eaves, real, high, rank, garage: own, fact } = h.open, rects = split(toFrame(ring, h.x, h.y, h.fx, h.fy)), P = rects && toRow(rects, eaves); if (!P || P.w < 4 || P.d < 4) return null;
  const span = (a, b, n) => a + (b - a) * r(n), dice = () => ({ doors: r(22) < 0.72 ? 1 : 2, kind: Math.floor(r(23) * 3) });
  const share = P.w > 17.5 ? S.low : S.low * (S.low > 0.6 ? 1 : 0.45), low = fact?.storeys ? fact.storeys < 1.4 : real && high ? high < ONE_STOREY : h.block || (rank != null ? rank < share : r(12) < share); // condominiums of four or six under one roof lie low
  const like = detached({ ...h, W: Math.max(6, P.w), D: Math.max(6, P.d), high: low ? 4.5 : 8.5 }, r, S).o, newer = h.open.yard !== undefined && S.ages && h.kin > NEW.kin, tall = newer ? span(...NEW.tall, 18) : span(5.5, 5.85, 18), H = low ? (newer ? span(...NEW.low, 18) : 2.95) : tall, hip = fact?.hip ?? (h.block || r(19) < Math.min(1, S.hip * (low ? 1.6 : 1))) ? FORM.hip : 0, back = P.d > P.w * 1.12;
  const o = { ...like, w: P.w, d: P.d, H, storeys: low ? 1 : 2, form: (back ? FORM.back : 0) | hip, wingA: null, wingB: null, rear: null, garage: null, bay: null, dormers: 0, porch: null, floor: S.over, pitch: fact?.pitch ?? span(S.pitch[0], S.pitch[1], 9) };
  const seen = opening(h, P, h.fx, h.fy), turned = Math.abs(seen?.nx ?? 0) > 0.7, said = fact?.side && (!h.drive || Math.sign(h.drive.u - P.x) !== fact.side), u = seen ? (turned ? Math.sign(seen.nx) * P.w * 0.45 : seen.x) : said ? fact.side * P.w * 0.45 : h.drive ? h.drive.u - P.x : null, side = u === null ? (r(1) < 0.5 ? 1 : -1) : Math.sign(u) || 1, has = !turned && !fact?.sideways && (!!fact?.doors || (!own && S.garage > r(71))); let x = P.x; // whoever has a garage in the yard has none in the house

  const wing = (w, garage) => {
    const front = w.out > 0.3 && Math.abs(w.x) < P.w / 2, big = w.w * w.d > 0.42 * P.w * P.d; // one before the body reaches into it, one beside it leans over its wall
    return { x: w.x - (front ? 0 : Math.sign(w.x) * 0.2), w: w.w + (front ? 0 : 0.4), out: w.out, d: Math.min(25, front ? w.d + Math.min(4, P.d * 0.6) : w.d), H: low ? H - 0.02 : big || (!garage && r(21) < 0.7) || r(21) < 0.4 ? H - 0.2 : 2.8, form: (front || w.d > w.w * 1.1 ? FORM.back : 0) | (hip && r(25) < 0.7 ? FORM.hip : 0) };
  };
  const [first, second] = P.wings.map((w) => [drives(w, u), w]).sort((a, b) => b[0] - a[0]), gable = FORM.back | (hip && r(25) < 0.6 ? FORM.hip : 0);
  if (first) { const garage = has && first[0] > -5, g = first[1].w; o.wingA = wing(first[1], garage || (turned && first[0] > -5)); if (garage) o.garage = { ...dice(), ...(g > 8 ? { doors: 3 } : g < 4.6 && { doors: 1 }) }; }
  if (second) o.wingB = wing(second[1], false);
  if (!first && has && P.w > 12.4 && !back && r(20) < 0.8) { // a plain rectangle hides a garage under a gable of its own, as deep as the house: the outline stays what it is
    const g = span(6, 6.7, 17); o.w = P.w - g + 0.35; x = P.x - side * (P.w - o.w) / 2;
    o.wingA = { x: side * (o.w / 2 + g / 2 - 0.35), w: g, out: 0.25, d: P.d + 0.2, H: low ? H - 0.02 : r(21) < 0.5 ? 2.85 : H - 0.25, form: gable }; o.garage = dice();
  } else if (!first && has && P.w > 9.5) { const g = Math.min(P.w - 3, span(6, 6.5, 17)); o.wingA = { x: side * (P.w - g) / 2, w: g, out: 0.3, d: 5, H: low || r(21) < 0.4 ? 2.8 : H - 0.25, form: gable }; o.garage = dice(); }

  if (fact?.sideways && fact.doors) o.sideDoors = { side: fact.side ?? side, doors: fact.doors }; // homes/paint.js lays its drive past the front and in from the side
  else if (fact?.doors && !o.garage && P.w > 9.5) { const g = Math.min(P.w - 3, span(6, 6.5, 17)); o.wingB = o.wingA; o.wingA = { x: side * (P.w - g) / 2, w: g, out: 0.3, d: 5, H: low ? 2.8 : H - 0.25, form: gable }; o.garage = dice(); } // somebody has seen it: it lies in the body

  // A gable over a part of the front, and dormers: they change the roof, not the plan.
  const A = o.wingA, bare = !o.wingB && o.w > 7.5 && !back, fw = Math.min(o.w * 0.42, span(3.2, 4.6, 27));
  if (fact?.dormers && !back) { o.dormers = fact.dormers; o.dormerM = 1.7; }
  else if (bare && r(28) < (low ? 0.42 : 0.6)) {
    const gx = -(A ? Math.sign(A.x) || 1 : side) * (o.w / 2 - fw / 2 - 0.5 * r(29));
    if (!A || Math.abs(gx - A.x) > (fw + A.w) / 2 + 0.2 || A.out < -1) o.wingB = { x: gx, w: fw, out: span(0.25, 0.6, 30), H: r(31) < 0.75 ? H - 0.12 : Math.min(H - 0.1, 2.9), d: 4.5, form: FORM.back };
  } else if (bare && !hip && r(33) < 0.18 * S.dormers) { o.dormers = 2; o.dormerM = 1.7; }
  if (o.garage && fact?.doors) o.garage.doors = fact.doors;
  if (o.garage && fact?.court) o.garage = null; // its doors look to the house: from the street one sees a wing with windows, and before it the court the photograph shows
  if (P.rear) o.rear = { x: P.rear.x + P.x - x, w: P.rear.w, out: P.rear.out, tall: !low && P.rear.w * P.rear.out > 20 && r(83) < 0.6, hip: hip > 0 };

  const gate = seen && gateFor(o, { ...counted(seen, fact), x: seen.x + P.x - x }, fact?.doors ? fact.doors > 1 : r(22) >= 0.72); if (gate) Object.assign(o, { garage: { ...gate, kind: Math.floor(r(23) * 3) }, yard: seen.yard ?? null });
  return { o: withDoor(o, r, S, u, like.chimney, hip, fact), x, z: P.z };
}

/** Where a garage opens, as somebody knows or as the photograph shows it, seen from the middle of the body (doors.js): { x, z, nx, nz, wide, yard }, or null. Whoever has a garage in the yard has none in the house: its lane only passes by. */
function opening(h, P, fx, fy) {
  const { yard, garage: own, fact } = h.open; if (yard === undefined || h.block) return null; // nobody looks at yards
  const seen = yard && !own ? seenFrom(yard, h, fx, fy, P) : null, turned = Math.abs(seen?.nx ?? 0) > 0.7 ? Math.sign(seen.nx) : 0; if (!fact?.doors) return seen;
  if (fact.court) return turned ? seen : null; // its doors look into a court: where the photograph shows it, else nobody sees them from the street
  if (!fact.sideways) return seen && !turned && (!fact.side || Math.sign(seen.x) === fact.side) ? seen : null; const s = fact.side ?? (turned || 1);
  return turned === s ? seen : { x: s * 30, z: P.d / 2 - Math.min(6.5, P.d * 0.45), nx: s, nz: 0, wide: fact.doors > 2 ? 8.4 : 6, far: true }; // the outermost wall there
}

/** The ground before as many doors as somebody has counted; the wall has the last word, if they do not fit into it. */
const counted = (seen, fact) => (fact?.doors ? { ...seen, wide: AHEAD[fact.doors] } : seen);

/** Which wing is the garage: wide enough for a car, not far behind the front, on the side of the drive, which lies at u. */
const drives = (w, u) => (w.w < 3.4 || w.w > 11.5 || w.out < -4.5 ? -9 : (u === null ? 0 : Math.abs(w.x - u) < w.w / 2 + 1.5 ? 3 : Math.sign(w.x) === Math.sign(u) ? 1 : -2) + (w.out > 0.3 ? 1 : 0) + (w.w > 5.2 ? 1 : 0));

/** The same out of the roofs a laser has told: no gable, no dormer, no height and no slope by lot. What somebody knows of the house goes before the dice here too, but not before what was measured. */
function byLaser(h, r, S, detached) {
  const { laser, garage: own, fact } = h.open, laid = layRoofs(laser, h); if (!laid) return null;
  const drive = (x) => { const u = h.drive ? h.drive.u - x : null; return fact?.side && Math.sign(u ?? 0) !== fact.side ? fact.side * 6 : u; }, P = asRow(laid, S.over, FORM, (w, x) => drives(w, drive(x))); if (!P) return null; // how far beside the middle of the body, which lies at x, the drive lies
  const storeys = fact?.storeys ? Math.max(1, Math.min(fact.storeys < 1.4 ? 1 : Math.round(fact.storeys + 0.01), Math.floor(P.H / 2.2))) : storeysOf(P.H), u = drive(P.x), [A, B] = P.wings, { o: like } = detached({ ...h, W: Math.max(6, P.w), D: Math.max(6, P.d), high: storeys < 2 ? 4.5 : 8.5 }, r, S);
  h.fx = laid.fx; h.fy = laid.fy; // its planes know its axes better than an outline drawn from the air
  const o = { ...like, style: TOLD, w: P.w, d: P.d, H: P.H, storeys, form: P.form, pitch: P.pitch, roof: P.pitch < FLAT ? ROOF.flat : like.roof, floor: S.over, wingA: A ?? null, wingB: B ?? null, rear: P.rear, garage: null, bay: null, dormers: 0, porch: null };
  // The garage opens where the drive leads.
  const seen = opening(h, P, laid.fx, laid.fy), two = fact?.doors ? fact.doors > 1 : r(22) >= 0.72, by = seen && gateFor(o, counted(seen, fact), two), g = by || (!fact?.sideways && !fact?.court && (fact?.doors || (!own && S.garage > r(71))) ? usualGate(o, { u, wide: h.drive?.wide, doors: fact?.doors, wing: A && drives(A, u) > -5 ? A : null, end: r(1) < 0.5 ? 1 : -1 }, two) : null);
  if (g) Object.assign(o, { garage: { ...g, kind: Math.floor(r(23) * 3) }, yard: (by && seen.yard) || null });
  return { o: withDoor(o, r, S, by ? seen.x : u, like.chimney, P.form & FORM.hip, fact), x: P.x, z: P.z };
}

/** The door and its porch: on the widest piece the wings leave free of the front. And the chimney, beside a gable or on a hip. */
function withDoor(o, r, S, u, chimney, hip, fact) {
  const A = o.wingA; if (o.style === TOLD) return inFront(o, r, S, u, chimney, hip, fact);
  let free = [[-o.w / 2 + 0.3, o.w / 2 - 0.3]];
  for (const w of [A, o.wingB]) if (w && w.out > 0.2) { const x0 = w.x - w.w / 2 - 0.1, x1 = w.x + w.w / 2 + 0.1; free = free.flatMap(([a, b]) => (x1 <= a || x0 >= b ? [[a, b]] : [[a, Math.min(b, x0)], [Math.max(a, x1), b]].filter(([p, q]) => q - p > 1.7))); }
  const [a, b] = free.sort((p, q) => q[1] - q[0] - p[1] + p[0])[0] ?? [-1, 1], deep = Math.max(0, A?.out ?? 0), mid = (a + b) / 2;
  const kind = fact?.porch ?? (r(36) > S.porch ? PORCH.stoop : deep > 1.6 || r(32) < 0.3 ? PORCH.wide : r(32) < 0.78 ? PORCH.shed : PORCH.portico), half = kind === PORCH.portico || kind === PORCH.stoop ? 1.3 : (b - a) / 2;
  o.porch = { x0: Math.max(a, mid - half), x1: Math.min(b, mid + half), deep: Math.max(1.3, Math.min(kind === PORCH.wide ? 2.8 : 1.9, deep || 1.6)), kind };
  o.chimney = chimney ? (hip ? CHIMNEY.ridge : (u ?? 0) > 0 ? CHIMNEY.left : CHIMNEY.right) : 0;
  return o;
}

/** The same for a house whose bodies were measured: any of them may stand before the front, so the door is in a piece one sees from the street; and the low roof of an entry is one, on posts, and no room. */
function inFront(o, r, S, u, chimney, hip, fact) {
  const slots = ['wingA', 'wingB', 'rear'], gate = o.garage && [1, 0, 2, 3][o.garage.on], [entry] = slots.flatMap((k, i) => { const e = gate !== i + 1 && entryOf(o, o[k]); return e ? [{ ...e, k }] : []; }).sort((p, q) => Math.abs(p.x0 + p.x1) - Math.abs(q.x0 + q.x1));
  if (entry) { const { k, ...porch } = entry; o[k] = null; o.porch = { ...porch, kind: fact?.porch ?? porch.kind }; } else {
    const p = doorFor(o) ?? doorFor(o, null, true) ?? (makeRoom(o, u) ? doorFor(o, null, true) : null); if (!p) return Object.assign(o, { porch: null, chimney: 0 }); const mid = (p.a + p.b) / 2, kind = fact?.porch ?? (r(36) > S.porch ? PORCH.stoop : p.deep > 1.6 || r(32) < 0.3 ? PORCH.wide : r(32) < 0.78 ? PORCH.shed : PORCH.portico), half = kind === PORCH.portico || kind === PORCH.stoop ? 1.3 : (p.b - p.a) / 2;
    o.porch = { x0: Math.max(p.a, mid - half), x1: Math.min(p.b, mid + half), deep: Math.max(1.3, Math.min(kind === PORCH.wide ? 2.8 : 1.9, p.deep || 1.6)), kind, on: p.on };
  }
  o.chimney = chimney ? (hip ? CHIMNEY.ridge : chimneyFor(o, (u ?? 0) > 0 ? CHIMNEY.left : CHIMNEY.right)) : 0; return o;
}
