/** Out of every aircraft, by its own way and by its seat, and never through a wing, a tail or an engine: whole leaps in node, his path held against the triangles of the model. Also: the eye leaps only behind the blink, nothing turns faster than eyes can follow, the light says what it means, and whoever wants no motion is given none. */
import { TYPES, check, imp } from './_physics-world.mjs';
import { outing } from './_foot-outing.mjs';
import { distance, hullOf } from './_foot-hull.mjs';

const { TABLE } = await imp('finish/foot/exit/table.js'), { KT } = await imp('finish/foot/exit/rules.js'), { mercatorScale } = await imp('coords.js'), only = process.argv[2];
const SPEED = { cessna: 105, glider: 65, mustang: 200, cockpit: 220 }, rows = [];
function leap(id, { seat = false, run = null, green = null, holds = false } = {}) {
  const row = TABLE[id], kt = seat ? 420 : SPEED[row.way] ?? 240, track = []; let pressed = 0, waits = 0, lights = [];
  const o = outing({ id, place: { x: -9.22e6, z: -4.87e6 }, land: () => 200, at: { alt: 1200, speed: kt / KT, heading: 0.7 }, ways: true, sec: 14, fps: 60, on(q, r) { r.x = { ...q.foot.exit }; r.dark = q.foot.exit?.dark ?? 0; r.phase = q.foot.exit?.phase; r.q = q.runtime.camera.quaternion.clone(); if (q.foot.mode === 'sill') lights.push([q.foot.exit?.light, q.foot.exit?.open, q.foot.exit?.phase]); if (r.mode === 'fall') { const a = q.flight.away, k = q.foot.k, p = q.foot.pos, d = { x: (p.x - a.pos.x) / k, y: p.y - a.pos.y, z: (p.z - a.pos.z) / k }, v = q.service.S; track.push([q.foot.since, ...inFrame(d, a.orientation)]); void v; } },
    script(q) {
      q.runtime.prompts ??= { push() {}, drop() {} }; if (run) q.foot.run = { sec: Math.max(0, 6 - q.t), green: q.t > green };
      if ((q.t > 0.4 && pressed === 0) || (seat && pressed === 1 && q.t > 1.2 && !q.foot.on)) { pressed++; q.service.begin(); if (holds) q.hold('j', true); }
      if (q.foot.mode === 'sill' && q.foot.exit?.phase === 'edge') { waits++; if (waits === 3) q.press('j'); } if (q.foot.mode === 'fall' && q.foot.since > 2.6) q.over = true;
    } });
  return { o, track, lights };
}
/** A place from the aircraft's middle, in its own axes. */
function inFrame({ x, y, z }, q) { const p = q.clone().invert(), v = { x, y, z }, { x: a, y: b, z: c, w } = p, ix = w * v.x + b * v.z - c * v.y, iy = w * v.y + c * v.x - a * v.z, iz = w * v.z + a * v.y - b * v.x, iw = -a * v.x - b * v.y - c * v.z; return [ix * w + iw * -a + iy * -c - iz * -b, iy * w + iw * -b + iz * -a - ix * -c, iz * w + iw * -c + ix * -b - iy * -a]; }
/** The C-17 without the skin of its ramp and its cargo door: the model's tail is shut, this one is not. */
const opened = (h) => { const out = []; for (let i = 0; i < h.length; i += 9) { const x = Math.max(Math.abs(h[i]), Math.abs(h[i + 3]), Math.abs(h[i + 6])), y = (h[i + 1] + h[i + 4] + h[i + 7]) / 3, z = (h[i + 2] + h[i + 5] + h[i + 8]) / 3; if (!(x < 2.9 && z > 4.4 && z < 16.4 && y < 3.4)) for (let j = 0; j < 9; j++) out.push(h[i + j]); } return new Float32Array(out); };
const closest = (hull, track, from) => { let best = [99, 0]; for (const [t, x, y, z] of track) { if (t < from) continue; const d = distance(hull, x, y, z, 30); if (d < best[0]) best = [d, t, x, y, z]; } return best; };

for (const id of TYPES) {
  if (only && id !== only) continue;
  const hull = id === 'c17' ? opened(hullOf(id)) : hullOf(id), ways = TABLE[id].seat ? [false, true] : [false];
  for (const seat of ways) { const { o, track } = leap(id, { seat }), near = closest(hull, track, seat ? (TABLE[id].way === 'hatch' ? 0.26 : 0.12) : 0.45) /* the panels over the seats of a B-2 have gone before him */, gone = track.length ? closest(hull, track.slice(-1), 0)[0] : 0; rows.push({ id, seat, near, gone, o, left: track.length > 60 }); }
}
const bad = (list) => list.map((r) => `${r.id}${r.seat ? ' by its seat' : ''} ${r.near[0].toFixed(2)} m at ${r.near[1].toFixed(2)} s (${r.near.slice(2).map((v) => v.toFixed(1)).join(', ')})`).join(' | ');
check('everybody got out', rows.every((r) => r.left), rows.filter((r) => !r.left).map((r) => `${r.id} ${r.o.errors[0] ?? r.o.rows.at(-1).mode}`).join(' | '));
{ const hit = rows.filter((r) => r.left && r.near[0] < 0.5); check('nobody comes nearer than half a metre to his own aircraft once he has let go', !hit.length, hit.length ? bad(hit) : `nearest: ${bad(rows.filter((r) => r.left).sort((a, b) => a.near[0] - b.near[0]).slice(0, 3))}`); }
check('and three seconds later he is far from it', rows.filter((r) => r.left).every((r) => r.gone > 8), rows.filter((r) => r.left && r.gone <= 8).map((r) => `${r.id} ${r.gone.toFixed(1)}`).join(' '));
// The eye: between two pictures it goes on as it went, but for the blink.
{ const leaps = []; for (const { id, seat, o } of rows) { const k = mercatorScale(o.flight.latDeg); for (let i = 30; i < o.rows.length; i++) { const a = o.rows[i - 1], b = o.rows[i]; if (a.mode !== 'sill' || b.mode !== 'sill') continue; const d = Math.hypot((b.eye.x - a.eye.x - (b.jet.x - a.jet.x)) / k, b.eye.y - a.eye.y - (b.jet.y - a.jet.y), (b.eye.z - a.eye.z - (b.jet.z - a.jet.z)) / k); if (d > 0.35 && b.phase !== 'rush' && Math.max(a.dark, b.dark) < 0.6) leaps.push(`${id}${seat ? ' seat' : ''} ${d.toFixed(1)} m at ${b.t.toFixed(2)} s, ${b.phase}`); } } check('the eye leaps only behind the blink', !leaps.length, leaps.slice(0, 4).join(' | ')); }
// How fast the picture turns, over three pictures (what trembles is left out), from the first J until he has fallen for two and a half seconds.
{ const FAST = 3.3, fast = []; for (const { id, seat, o } of rows) { let most = [0]; for (let i = 33; i < o.rows.length; i++) { const a = o.rows[i - 3], b = o.rows[i]; if (!a.on || !b.on || b.mode === 'open' || Math.max(a.dark, b.dark) > 0.9) continue; const w = 2 * Math.acos(Math.min(1, Math.abs(a.q.dot(b.q)))) * 20; if (w > most[0]) most = [w, b]; } fast.push([most[0], `${id}${seat ? ' by its seat' : ''} ${most[0].toFixed(1)} in ${most[1]?.mode} at ${most[1]?.t.toFixed(2)} s`]); }
  fast.sort((a, b) => b[0] - a[0]); check(`nothing turns faster than ${FAST} rad/s, somersaults and all`, fast.every(([w]) => w < FAST), fast.slice(0, 5).map((f) => f[1]).join(' | ')); }
if (!only) {
  const { lights, o } = leap('c17'); check('red until the ramp is down, then green', lights.filter((l) => l[2] === 'act' && l[1] < 0.9).every((l) => l[0] === 'red') && lights.filter((l) => l[2] === 'edge').every((l) => l[0] === 'green') && o.rows.at(-1).mode === 'fall');
  const r = leap('c17', { run: true, green: 9 }); const out = r.o.rows.find((x) => x.mode === 'fall'); check('in a run-in it stays red, and he waits for the green', !!out && out.t >= 8.95 && r.lights.filter((l) => l[0] === 'green').every((l) => l[2] !== 'down'), out ? `out at ${out.t.toFixed(2)} s, green at 9` : 'he never went');
  // J held in a fighter is the handle of its seat. On a run-in both hands lie on it until the light is green; and nobody is shot out of a tap.
  const h = leap('fighter', { run: true, green: 5, holds: true }), shot = h.o.rows.find((x) => x.mode === 'fall'), waited = h.o.rows.filter((x) => x.mode === 'sill' && x.t > 3 && x.t < 5).every((x) => x.x.light === 'red' && x.x.open === 0);
  check('the seat waits for the green too, its canopy shut, and goes at once when it comes', !!shot && waited && shot.t > 5.3 && shot.t < 6, shot ? `shot at ${shot.t.toFixed(2)} s, green at 5` : 'he never went'); check('and it is the seat', h.o.rows.some((x) => x.x?.fire > 0));
}
check('nothing went wrong inside', rows.every((r) => !r.o.errors.length), rows.filter((r) => r.o.errors.length).map((r) => `${r.id}: ${r.o.errors[0].slice(0, 200)}`).join(' | '));
