import { FORM, MARK, ROOF, STEP, WALL, entriesOf } from '../homes/row.js';
import { LOOK } from '../homes/world/kinds.js';
import { paintOf } from '../numbers/facts.js';
import { carsOf, entrance } from './entrance.js';
import { bay, chimney, dormers, gutters, knownDormers, roofThings } from './extras.js';
import { gardenOf } from './garden.js';
import { bodyFrom, massesOf, massesOfRoofs, settle } from './masses.js';
import { frontDoor, garageDoors, windows } from './openings.js';
import { MASON, Walls, friezeOf, gableAt, mid, r2, slotAt, trimOf } from './walls.js';

/**
 * From a home of the rows (homes/row.js: 64 bytes) to the sheet of a whole house (house.js), and from what somebody has measured or knows of it: the simple roofs
 * a laser has told (masses.js) and the entry of a known home (numbers/known.js). The far home and the near one stand in the same place: bodies, porch, chimney,
 * dormers and windows lie where the shader of the homes draws them. What nobody has said is drawn from the home's own seed, so a house is the same each time. Pure.
 *
 * While it is made a house is H: { R: the row's numbers, F: how high its floor lies, hs, tall: height and number of its storeys, masses, main: its bodies (masses.js),
 * known: what somebody knows of it, exact: are its roofs measured, paints and what else dressOf() says, things, holes, extra: what the sheet gets }, and what
 * entrance.js leaves in it. The files that work on it: entrance.js, walls.js, openings.js, extras.js, garden.js.
 *
 * The sheet's ground lies `floor` under the floor of the ground storey: put it at the land's height + floorOf(rows, o, ...) (homes/solids.js) - sheet.floor.
 */
const STUFF = { [WALL.siding]: 'siding', [WALL.brick]: 'brick', [WALL.stone]: 'ledge', [WALL.render]: 'stucco', [WALL.boards]: 'boards', [WALL.shingle]: 'shakes', [WALL.timber]: 'boards', [WALL.concrete]: 'stucco' };
/** Paints of doors and shutters in the order of the rows (hDoorPaint, hShutterPaint), sRGB. */
const DOORS = [[140, 56, 50], [62, 64, 66], [58, 72, 94], [60, 84, 68], [118, 84, 61], [194, 190, 182], [88, 102, 112], [100, 72, 60]], SHUTTERS = [[64, 65, 66], [59, 76, 66], [101, 57, 57], [60, 70, 88], [90, 90, 90], [78, 60, 47]], STONES = [[138, 128, 112], [122, 112, 104], [148, 136, 116], [112, 106, 100]];

/** The numbers and words of a row. */
function read(rows, o) {
  const w = (i) => rows[o + i], b = (i, n) => (w(i) >>> (8 * n)) & 255, s = (i, n) => (w(i) << (24 - 8 * n)) >> 24, rgb = (i) => [b(i, 1), b(i, 2), b(i, 3)], look = w(3) >>> 28, seed = (w(1) >>> 16) / 65536;
  if (look & LOOK.world || look > 2) return null;
  const told = look === 2, { door, garage: G, chimney } = entriesOf(rows, o); // told: a laser has told its roofs: it has no dormers and no bay window, their bytes say other things (homes/row.js)
  return {
    told, seed, form: b(3, 0), W: b(2, 0) * STEP, D: b(2, 1) * STEP, H: b(2, 2) * 0.05, pitch: b(2, 3) * 0.01, F: Math.max(0.3, b(3, 2) * 0.02), storeys: Math.max(1, b(3, 3) & 15), marks: b(13, 3),
    porch: door, chimney, dormers: told ? 0 : b(7, 2) & 15, dormerW: b(7, 3) * 0.02, bay: told || b(13, 2) * 0.02 < 0.5 ? null : { x: s(13, 1) * 0.1, w: b(13, 2) * 0.02 },
    garage: G ? { ...gateIn(G, b(7, 0) >> 3), id: ['garage', 'main', 'wing', 'rear'][b(13, 0) >> 6] } : { doors: 0, kind: 0, side: Math.sign(s(4, 0)) || 1, looks: 'front' }, wall: [STUFF[b(8, 0)] ?? 'siding', rgb(8)], wall2: [STUFF[b(9, 0)] ?? 'siding', rgb(9)], roof: rgb(10), metal: b(10, 0) === ROOF.metal, trim: b(11, 0), door: b(11, 1) & 7, shutter: Math.min(5, b(11, 2)), windows: b(11, 3) & 3,
    dice: (n) => (seed * n) % 1, own: (n) => { const v = Math.sin((seed * 311.7 + n * 12.9898) * 43.7) * 43758.5453; return v - Math.floor(v); },
  };
}

/** The garage of a row: which way it looks, where the middle of its doors lies along that wall and how many metres they take there, as hWall of homes/house-shader.js draws them. placed: where a drive leads; else they take the whole wall. */
function gateIn({ x, z, nx, w, doors, narrow, kind }, placed) {
  const own = placed ? Math.min(w, doors > 2 ? 9.2 : doors > 1 ? 6.6 : narrow ? 3.7 : 6.2) : w, t = placed ? placed / 32 : 0.5, way = nx > 0 ? -1 : 1, by = Math.max(own / 2 - 0.4, Math.min(w - own / 2 + 0.4, w * t)) - w * t;
  return { doors, kind, side: nx || Math.sign(x) || 1, looks: nx ? 'side' : 'front', at: (nx ? z : x) + way * by, own, way };
}

/** What somebody knows of a home as this file takes it: a stuff with its paint each for base, second and gables; which way the garage lies and looks; what is before the door. */
function knownOf(fact) {
  if (!fact || typeof fact !== 'object') return null; const kinds = { stone: 'ledge', stucco: 'stucco', render: 'stucco', siding: 'siding', brick: 'brick', shakes: 'shakes', shingle: 'shakes', boards: 'boards' }, said = (v) => (Array.isArray(v) && v.length === 4 && kinds[v[0]] ? [kinds[v[0]], paintOf(v.slice(1))] : null), g = fact.garage ?? {}, number = (v, most) => (Number(v) > 0 ? Math.min(most, Math.round(Number(v))) : 0);
  return { base: said(fact.base), second: said(fact.second), gables: said(fact.gables), porch: fact.porch ?? null, columns: number(fact.columns, 8), dormers: number(fact.dormers, 4), side: { left: -1, right: 1 }[g.side] ?? null, doors: number(g.doors, 3), looks: ['side', 'court', 'front'].includes(g.looks) ? g.looks : null, storeys: number(fact.storeys, 4) || null };
}
/** What the house is made of and painted with; front: all of its front is of another stuff than the rest; skirt: a band of stone round its foot; shakes: another stuff in its gables. */
function dressOf(R, known) {
  const { own } = R, [stuff, rgb] = R.wall, wood = !MASON.has(stuff), front = !!(R.marks & MARK.frontOnly) && R.wall2[0] !== stuff && !known, second = known ? known.second ?? R.wall : R.wall2, skirt = known ? !!known.base : !front && stuff !== 'brick' && stuff !== 'ledge' && own(5) < (R.storeys > 1 ? 0.4 : 0.25), stone = STONES[Math.floor(own(3) * 4)], shakes = known ? !!known.gables : stuff === 'siding' && own(6) < 0.45, trim = R.trim ? [226, 217, 198] : [234, 232, 226];
  return {
    wood, front, skirt, shakes, second: second[0], paints: {
      wall: [stuff, rgb], second, gable: known?.gables ?? [shakes ? 'shakes' : stuff, rgb.map((v) => v * (shakes ? 0.93 : 1))], base: known?.base ?? [own(7) < 0.5 ? 'ledge' : 'ashlar', second[0] === 'ledge' ? second[1] : stone], trim: ['paint', trim], gutter: ['paint', trim], frame: ['paint', [238, 237, 232]], roof: ['shingle', R.roof], cap: ['cap', R.roof.map((v) => v * 0.94)],
      door: ['paint', DOORS[R.door]], shutter: ['paint', SHUTTERS[R.shutter]], garage: ['paint', own(8) < 0.7 ? [228, 225, 216] : rgb.map((v) => Math.min(235, v * 1.12))], stack: R.dice(9.1) < 0.6 ? ['brick', [126, 80, 64]] : ['ledge', stone], foot: ['concrete', [146, 142, 134]],
    },
  };
}
/** Stone or brick somebody knows of on a part of the front lies on the gable with the door, and on that of the garage as often as not. */
function accents(H) {
  if (!H.known?.second) return; const gables = H.masses.filter((m) => !m.f.t && !m.foot && m.x1 - m.x0 > 2 && m.x1 - m.x0 < 9), x = H.at?.x ?? 0, cars = H.cars && H.cars.m !== H.main && !H.cars.m.f.t ? H.cars.m : null, [door] = gables.filter((m) => m !== cars).sort((p, q) => Math.abs(mid(p) - x) - Math.abs(mid(q) - x));
  if (door) door.accent = true; if (cars && (!door || H.R.own(28) < 0.5)) cars.accent = true;
}
/** What the front of a body wears besides. */
function frontOf(H, m, foot) {
  const slot = slotAt(H, m, 'f'), y = gableAt(H, m); if (slot === 'wall' && y === null) return {};
  return { sides: { f: { zones: [[foot(slot), 'foot'], ...(y !== null ? [[y, slot], [99, 'gable']] : [[99, slot]])], ...(y !== null && { courses: [{ y, kind: 'board' }] }), ...(slot === 'second' && MASON.has(H.second) && { boards: 0 }) } } };
}

/**
 * rows, o: the row of a home, its first word at o (16 a home). roofs: its simple roofs in its own frame, heights over the floor (numbers/laser/lay.js); fact: the
 * entry of whoever knows it (numbers/known.js); season: { leaf, autumn } 0..1 (nature/season.js), none: winter. -> a sheet, or null where the row is of another
 * country or an old quarter. Its frame is the home's own: the origin in the middle of the body, x to the right of who looks at it from the street, z to the street;
 * front: the middle of its foremost wall there.
 */
export function sheetOf(rows, o, { roofs = null, fact = null, season = null } = {}) {
  const R = read(rows, o); if (!R || R.form & FORM.flat || R.W < 3 || R.D < 3 || R.H < 2) return null;
  const { F } = R, known = knownOf(fact), exact = !!roofs?.length, first = exact ? massesOfRoofs(roofs, F) : massesOf(rows, o, F); if (!first?.length) return null;
  const masses = settle(first); if (masses.some((m) => Math.max(-m.x0, m.x1, -m.z0, m.z1) > 27)) return null; // its corners are told in whole millimetres of 16 bits (mesh.js)
  const main = masses.find((m) => m.id === 'main') ?? masses[0], wall = main.f.y + main.f.t * main.f.over - F, tall = wall > 3.75 ? Math.max(2, known?.storeys ?? R.storeys) : 1, hs = exact ? Math.min(3.1, Math.max(2.7, (wall - 0.13) / tall)) : R.H > 3.6 ? R.H / R.storeys : 9;
  const H = { R, F, hs, tall, masses, main, known, exact, ...dressOf(R, known), things: [], holes: new Map(), extra: [] };
  carsOf(H); entrance(H); accents(H); if (exact) knownDormers(H); else { chimney(H); dormers(H); if (R.bay) bay(H); }
  H.walls = new Walls([...H.masses, ...(H.roof ? [H.roof] : [])], [...H.things.filter((t) => t.stack && !t.inside).map(({ stack: [a, b, c, d], y }) => [a - 0.3, b - 0.3, c + 0.3, d + 0.3, y]), ...(H.bay ? [H.bay] : [])]);
  garageDoors(H); frontDoor(H); windows(H); gutters(H); roofThings(H); H.things.push(...gardenOf(H, season));

  const foot = (slot) => (MASON.has(H.paints[slot][0]) && H.paints[slot][0] !== 'stucco' ? 0.05 : 0.16), holes = (m) => { const list = Object.entries(H.holes.get(m) ?? {}).filter(([, h]) => h.length); return list.length ? { holes: Object.fromEntries(list) } : {}; };
  const bodies = [...H.masses.map((m) => ({ ...bodyFrom(m), ...holes(m), ...frontOf(H, m, foot) })), ...H.extra, ...(H.roof ? [{ ...bodyFrom(H.roof), id: 'porch', open: true, ...(H.roof.small && { gutter: false }) }] : [])], fore = H.masses.filter((m) => !m.small && !m.foot).sort((a, b) => b.z1 - a.z1)[0];
  return { name: 'home', seed: r2(R.seed), floor: r2(F), front: [r2(mid(fore)), r2(fore.z1)], trim: trimOf(H, 'wall'), paints: H.paints, walls: { zones: [[foot('wall'), 'foot'], [99, 'wall']], boards: H.wood && !H.front ? 0.11 : 0, frieze: friezeOf(H) }, plinths: H.skirt ? [{ to: r2(F + 0.55), slot: 'base', out: 0.05, sides: 'f', cap: 'sill' }] : [], bodies, things: H.things, metal: R.metal };
}
