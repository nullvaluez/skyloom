/** WING in a film: a replay and the director's camera show the player and who flies beside them (lib/fly/finish/flight/camera/both.js). node --no-warnings scripts/finish/verify-wing-film.mjs [--say] */
import { createStage, imp } from './fixtures/flight-stage.mjs';

const { Vector3, Quaternion } = await import('three');
const { SHOTS } = await imp('finish/flight/camera/shots.js');
const { frameBoth } = await imp('finish/flight/camera/both.js');
const say = process.argv.includes('--say');
let bad = 0;
const check = (name, ok, detail = '') => { if (!ok) bad++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail === '' ? '' : `: ${detail}`}`); };
const about = (t) => ({ turn: t < 3 ? 0 : t < 7 ? 0.6 : t < 11 ? -0.6 : t < 14 ? 0 : t < 18 ? 0.5 : 0, pitch: t > 5 && t < 6.5 ? 0.5 : 0, boost: t > 12 && t < 20 });

/** Somebody who keeps his place beside us, on the way we fly. */
const mate = ([right, up, ahead], knows) => ({
  half: 6.5,
  heard: (items) => items ?? [],
  at(m, into) {
    const V = Math.max(1, m.vel.length());
    const flat = Math.max(1, Math.hypot(m.vel.x, m.vel.z));
    return into.set((-m.vel.z / flat) * right + (m.vel.x / V) * ahead, up + (m.vel.y / V) * ahead, (m.vel.x / flat) * right + (m.vel.z / V) * ahead);
  },
  placeAt(t, m, filmed, into) { return knows ? this.at(m, into) : null; },
});

function film(place, { knows = true, aspect = 32 / 9, y = 700, live = false } = {}) {
  const r = createStage({ y, aspect });
  const wing = mate(place, knows);
  r.runtime.wing = wing;
  const seen = { both: 0, own: 0, n: 0, near: Infinity, lens: 0, jump: 0, shots: new Map() };
  const his = new Vector3();
  const back = new Quaternion();
  let last = null;
  const look = () => {
    const { s, camera } = r;
    const id = s.view.id;
    const { hold } = SHOTS[id] ?? {};
    wing.at(s, his);
    const c = new Vector3((s.pos.x + his.x * r.k - r.anchor.x - camera.position.x) / r.k, s.pos.y + his.y - camera.position.y, (s.pos.z + his.z * r.k - r.anchor.z - camera.position.z) / r.k);
    seen.near = Math.min(seen.near, hold ? c.length() : Infinity);
    if (!hold || hold === 'mount') { last = null; return; }
    // The scene is stretched by the Mercator scale; the camera of the picture knows how (true-frame.js).
    const p = new Vector3(s.pos.x + his.x * r.k - r.anchor.x, s.pos.y + his.y, s.pos.z + his.z * r.k - r.anchor.z);
    const o = new Vector3(s.pos.x - r.anchor.x, s.pos.y, s.pos.z - r.anchor.z);
    camera.updateMatrixWorld(true);
    const front = (x) => x.clone().applyMatrix4(camera.matrixWorldInverse).z < 0;
    const inside = (x, m) => { if (!front(x)) return false; const n = x.clone().project(camera); return Math.abs(n.x) < m && Math.abs(n.y) < m; };
    const t = inside(p, 0.98);
    seen.n++;
    seen.both += t && inside(o, 0.98) ? 1 : 0;
    seen.own += inside(o, 0.95) ? 1 : 0;
    seen.lens = Math.max(seen.lens, camera.fov);
    const e = seen.shots.get(id) ?? [0, 0];
    e[0]++; e[1] += t ? 1 : 0;
    seen.shots.set(id, e);
    back.copy(camera.quaternion);
    if (last && last.id === id && last.cut === s.view.cut) seen.jump = Math.max(seen.jump, (last.q.angleTo(back) * 180) / Math.PI);
    last = { id, cut: s.view.cut, q: back.clone() };
  };
  if (live) { r.run(3, about); r.press('c'); r.run(28, about, look); } else {
    r.run(28, about).run(1 / 60, {});
    r.press('r').run(1 / 60, {});
    for (let real = 0; real < 60 && r.runtime.replay.state !== 'paused'; real += 1 / 60) { r.run(1 / 60, {}); if (r.runtime.replay.state === 'playing') look(); }
  }
  return seen;
}
const share = (s) => s.both / Math.max(1, s.n);
const tell = (s) => `${(100 * share(s)).toFixed(0)} % of ${s.n} pictures from outside, ${[...s.shots].map(([id, [n, both]]) => `${id} ${both}/${n}`).join(', ')}; never nearer to him than ${s.near.toFixed(0)} m, lens at most ${s.lens.toFixed(0)}, turns at most ${s.jump.toFixed(1)} deg a picture`;
const PLACES = [['right', [31, 4.5, 8.5]], ['left', [-31, 4.5, 8.5]], ['low', [30, -6, 12]], ['wide', [38, 7, 17]], ['behind', [24, 6, -28]]];
let all = 0;
let without = 0;
for (const [name, place] of PLACES) {
  const s = film(place);
  const old = film(place, { knows: false });
  all += share(s) / PLACES.length;
  without += share(old) / PLACES.length;
  if (say) console.log('      without:', tell(old));
  check(`a replay with somebody ${name} beside us shows both, us always, and no camera stands in his way`, share(s) > 0.75 && s.own === s.n && s.near > 14, tell(s));
}
check('five replays: he is in the picture', all > 0.85 && all > without + 0.2, `${(100 * all).toFixed(0)} %, without knowing of him ${(100 * without).toFixed(0)} %`);
{
  const s = film(PLACES[0][1], { aspect: 16 / 9 });
  check('on a 16:9 screen too', share(s) > 0.6 && s.own === s.n && s.near > 14, tell(s));
  const c = film(PLACES[0][1], { live: true });
  check('C films both in flight', share(c) > 0.6 && c.own === c.n && c.near > 14, tell(c));
}
{
  // Nobody beside us: not a bit of the picture moves.
  const out = { x: 1, y: 1, wide: 3 };
  frameBoth(new Quaternion(), new Vector3(0, 0, 30), null, 6, 6, 0.3, 3.5, out);
  check('alone nothing changes', out.x === 0 && out.y === 0 && out.wide === 1);
}
console.log(bad ? `${bad} failed` : 'all green');
process.exit(bad ? 1 : 0);
