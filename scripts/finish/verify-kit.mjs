/** The parachute one hangs under (lib/fly/finish/foot/kit/): its films, its pose, its mesh, its dyes, where one sees it, and that nobody pays for it who stays in his seat. */
import { readFileSync } from 'node:fs';

const { outing } = await import('./_foot-outing.mjs'); // first: it makes the desktop the game is asked on
const imp = (p) => import(`../../lib/fly/${p}`), read = (p) => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
let bad = 0;
const check = (name, ok, detail = '') => { if (!ok) bad++; process.exitCode = bad ? 1 : 0; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail === '' ? '' : `: ${detail}`}`); };

const { COLS, HALVES, LINKS, LIP, LOW, NODES, PARTS, ROWS, TAIL, TOP, at } = await imp('finish/foot/kit/pattern.js');
const { unpackFilms } = await imp('finish/foot/kit/films.js'), { POINTS, createPose, HANGS } = await imp('finish/foot/kit/pose.js');
const { KIND, YARN, curveAt, wingShape } = await imp('finish/foot/kit/wing.js'), { NYLON, dyesOf, rampOf } = await imp('finish/foot/kit/dyes.js');
const { Canopy, OPENS: FLOWN } = await import('../../art/finish/foot/canopy.mjs'), { OPENS, fast } = await imp('finish/foot/canopy.js'), { createEye } = await imp('finish/foot/eye.js');
const { SKIN, SLACK, SLIDER, PILOT } = PARTS, UNIT = 1 / 1600, H = NODES * 3;

// ---- the films ----
const packed = readFileSync(new URL('../../public/finish/foot/canopy.bin', import.meta.url)), file = await unpackFilms(packed), { films } = file;
const place = (f, p, i) => [0, 1, 2].map((k) => f.data[p * H + i * 3 + k] * UNIT), apart = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
check('six films, half a megabyte', Object.entries({ fly: 102, brake: 102, dive: 60, open: 264, fall: 165, rest: 60 }).every(([n, c]) => films[n]?.n === c) && packed.length < 500 * 1024, `${(packed.length / 1024).toFixed(0)} kB`);
{
  // Cloth is not elastic, lines are as long as they are: what the packing has done to them.
  const { links } = new Canopy(), cloth = links.filter(([a, b, rest]) => a < SKIN && b < SKIN && rest > 0.08), worst = {};
  for (const [n, f] of Object.entries(films)) { worst[n] = 0; for (let p = 0; p < f.n; p += 3) for (const [a, b, rest] of cloth) worst[n] = Math.max(worst[n], apart(place(f, p, a), place(f, p, b)) / rest); }
  const say = Object.entries(worst).map(([n, w]) => `${n} ${w.toFixed(2)}`).join(', ');
  check('no thread is stretched by more than an eighth, in the opening by two fifths', Object.entries(worst).every(([n, w]) => w < (n === 'open' ? 1.4 : 1.125)), say);
}
for (const n of ['fly', 'brake', 'dive', 'rest']) {
  const f = films[n], far = (p, q) => { let m = 0; for (let i = 0; i < NODES; i++) m = Math.max(m, apart(place(f, p, i), place(f, q, i))); return m; };
  let step = 0; for (let p = 0; p + 1 < f.n; p += 7) step = Math.max(step, far(p, p + 1));
  check(`${n}: the end of the loop runs into its beginning`, far(f.n - 1, 0) < 1.5 * step, `${(far(f.n - 1, 0) * 1000).toFixed(0)} mm, between two others up to ${(step * 1000).toFixed(0)}`);
}

{
  // Beside the page the same comes out as in it: the job of the workshop, over a port of our own.
  const { serve } = await imp('finish/pace/serve.js'), { jobs } = await imp('finish/foot/kit/wing.jobs.js'); let ask, got, given;
  serve(jobs, { port: { hear: (f) => { ask = f; }, send: (m, hand) => { got = m; given = hand; } } }); await ask({ id: 1, job: 'wing', input: { file: packed } });
  const w = got.done, like = w && Object.keys(films).every((n) => Buffer.from(w.films[n].data.buffer).equals(Buffer.from(films[n].data.buffer))), shape = wingShape();
  check('the hand beside the page brings films and mesh, and gives them away uncopied', like && Object.keys(shape).every((k) => w.shape[k].length === shape[k].length) && given.length === Object.keys(shape).length + 6 && new Set(given).size === given.length, got.fault ?? `${given?.length} pieces`);
}

// ---- the pose ----
const hand = { film: 9, way: 40, left: 0, right: 0, front: 0, down: -1 }, still = createPose(file), poseOf = (s) => { still.cut(); return Float32Array.from(still.step({ ...hand, ...s })); };
const wide = (r) => { let a = 9, b = -9; for (let i = 0; i < SKIN; i++) { a = Math.min(a, r[i * 4]); b = Math.max(b, r[i * 4]); } return b - a; };
check('when it is thrown there is no wing yet, only what is packed', wide(poseOf({ film: 0 })) < 0.5 && wide(poseOf({ film: 0.8 })) < 0.6 && wide(poseOf({ film: 3.2 })) > 4.5, [0, 0.8, 2, 3.2].map((t) => `${t} s ${wide(poseOf({ film: t })).toFixed(1)} m`).join(', '));
{
  const tail = (r, c) => r[at(c, TAIL) * 4 + 1], plain = poseOf({}), l = poseOf({ left: 1 }), r = poseOf({ right: 1 }), down = (p, c) => tail(plain, c) - tail(p, c);
  check('the left hand draws the left half of the tail down, the right hand the right one', down(l, 4) > 0.25 && Math.abs(down(l, 32)) < 0.02 && down(r, 32) > 0.25 && Math.abs(down(r, 4)) < 0.02, `left: ${down(l, 4).toFixed(2)} and ${down(l, 32).toFixed(2)} m, right: ${down(r, 4).toFixed(2)} and ${down(r, 32).toFixed(2)}`);
  check('W draws the front risers down', Math.abs(plain[HANGS.fl * 4 + 1] - poseOf({ front: 1 })[HANGS.fl * 4 + 1] - 0.16) < 1e-6);
}
{
  // A whole jump at 60 pictures a second: finite, nothing leaps, nothing farther than lines and cloth are long.
  const p = createPose(file); let was = null, leap = 0, at_ = 0, reach = 0, broken = 0, away = 0;
  for (let i = 0; i < 60 * 14; i++) {
    const t = i / 60, r = p.step({ film: t < 8 ? t : 8, way: 11 * t, left: Math.max(0, 1 - Math.abs(t - 6)), right: 0, front: 0, down: t < 8 ? -1 : t - 8 });
    for (let j = 0; j < POINTS; j++) {
      const q = j * 4, d = was ? Math.hypot(r[q] - was[q], r[q + 1] - was[q + 1], r[q + 2] - was[q + 2]) : 0;
      if (!Number.isFinite(r[q] + r[q + 1] + r[q + 2] + r[q + 3])) broken++;
      if (j < SLACK && t > 0.95 && d > leap) { leap = d; at_ = t; }
      if (j < PILOT) reach = Math.max(reach, Math.hypot(r[q], r[q + 1] - LINKS.fl[1], r[q + 2])); else if (j === PILOT) away = Math.max(away, Math.hypot(r[q], r[q + 1] - LINKS.fl[1], r[q + 2]));
    }
    was = Float32Array.from(r);
  }
  check('from the throw to the ground nothing is lost and nothing leaps', broken === 0 && leap < 0.4, `${broken} broken numbers, at most ${leap.toFixed(2)} m from one picture to the next, at ${at_.toFixed(1)} s`);
  check('nothing is farther away than its lines and its cloth are long', reach < 7 && away < 8.6, `cloth ${reach.toFixed(1)} m, pilot chute ${away.toFixed(1)}`);
}
{
  const { lines } = new Canopy(), corner = { fl: 0, fr: 1, br: 2, bl: 3 }; let off = 0;
  for (const t of [1.1, 1.6, 2.1, 2.5]) { const r = poseOf({ film: t }); for (const l of lines) off = Math.max(off, Math.hypot(...[0, 1, 2].map((k) => r[l.way[0] * 4 + k] - r[(SLIDER + corner[l.name]) * 4 + k]))); }
  check('while the slider is up every line runs through its ring', off < 0.002, `${(off * 1000).toFixed(1)} mm beside it`);
  // Whoever looks up lays his head back: his eyes go round the neck, 10 cm behind the shoulders (EYE in finish/foot/eye.js).
  const r = poseOf({ film: 3.05 }), eye = { x: 0, y: 0, z: 0 }, head = createEye(); head.pitch = 88 / 57.3; head.off(eye); let highest = -9; for (let i = 0; i < 5; i++) highest = Math.max(highest, r[(SLIDER + i) * 4 + 1] - eye.y);
  // Until 28 December it came straight down past the eyes: 67 % of the picture at 2.8 s, just when the cells fill. Its share of a picture of 51 degrees at 21:9, wherever over him he looks.
  const share = (row, up) => {
    const head_ = createEye(), o = { x: 0, y: 0, z: 0 }, s = Math.sin(up), c = Math.cos(up), tan = Math.tan(25.5 / 57.3); head_.pitch = up; head_.off(o); const p = (i) => [0, 1, 2].map((k) => row[(SLIDER + i) * 4 + k] - [o.x, o.y, o.z][k]), m = p(4), ring = [0, 1, 2, 3].map(p), cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; let hits = 0;
    for (let j = 0; j < 14; j++) for (let i = 0; i < 32; i++) { const x = ((i + 0.5) / 16 - 1) * tan * 2.37, y = (1 - (j + 0.5) / 7) * tan, d = [x, s + c * y, s * y - c]; if (ring.some((a, k) => { const e = a.map((v, q) => v - m[q]), f = ring[(k + 1) % 4].map((v, q) => v - m[q]), h = cross(d, f), det = dot(e, h); if (Math.abs(det) < 1e-9) return false; const w = m.map((v) => -v), u = dot(w, h) / det, q = cross(w, e), v = dot(d, q) / det; return u >= 0 && v >= 0 && u + v <= 1 && dot(f, q) / det > 0.05; })) hits++; }
    return hits / (14 * 32);
  };
  let covers = 0, when = ''; for (let t = 1; t < 3.4; t += 1 / 60) { const row = poseOf({ film: t }); for (const up of [55, 65, 75, 82, 88]) { const v = share(row, up / 57.3); if (v > covers) { covers = v; when = `${t.toFixed(2)} s, eyes ${up} degrees up`; } } }
  check('coming down it never hides the cells that fill: a sixth of the picture at most, wherever over him he looks', covers < 1 / 6 && covers > 0.04, `${(covers * 100).toFixed(0)} % at ${when}`);
  check('three seconds after the throw it lies behind the neck and hides nothing, not even from one who lays his head back', highest < -0.1, `its highest corner ${(-highest * 100).toFixed(0)} cm under the eyes`);
}
check('one clock: the film was flown on the curve the body falls on', ['start', 'taut', 'catches', 'full', 'long'].every((k) => FLOWN[k] === OPENS[k]) && [0.5, 1.2, 1.7, 2.2, 2.6, 3].every((t) => Math.abs(FLOWN.fast(t) - fast(t)) < 1e-9), JSON.stringify(OPENS));

// ---- the mesh ----
{
  const g = wingShape(), n = g.position.length / 4, parts = {}; let whole = 0, slopes = 0, wrong = 0;
  const node = (i) => place(films.fly, 0, i), rowsOf = (i, name) => [0, 1, 2, 3].map((k) => g[name][i * 4 + k]);
  for (let i = 0; i < n; i++) {
    const kind = g.position[i * 4 + 2]; parts[kind] = (parts[kind] ?? 0) + 1;
    if (kind > KIND.STAB) continue;
    whole = Math.max(whole, Math.abs(rowsOf(i, 'aWeight').reduce((s, x) => s + x) - 1)); slopes = Math.max(slopes, Math.abs(rowsOf(i, 'aSlope').reduce((s, x) => s + x)));
    if (rowsOf(i, 'aRows').some((r) => r < 0 || r >= NODES)) wrong++;
  }
  // 15,000 until 27 December: the slider passes a hand's breadth before the eyes, and with corners 5 cm apart one saw every one of them.
  check('40,000 triangles at most, every point hangs whole between its nodes', g.index.length / 3 < 40000 && Math.max(...g.index) === n - 1 && Object.values(g).every((a) => a.every(Number.isFinite)) && whole < 1e-5 && slopes < 1e-4 && !wrong, `${n} points, ${g.index.length / 3} triangles`);
  check('every part is there', Object.values(KIND).every((k) => parts[k] > 0), Object.entries(KIND).map(([name, k]) => `${name.toLowerCase()} ${parts[k]}`).join(', '));
  // A riser is sewn round the lower bar of its link, the lines hang on the upper one, side by side; W draws all of it down together.
  const at4 = (name, i) => [0, 1, 2, 3].map((k) => g[name][i * 4 + k]); let loose = 0, beside = new Map();
  for (const s of [{}, { front: 1 }]) { const r = poseOf(s), p = (q) => [0, 1, 2].map((k) => r[q * 4 + k]); for (let i = 0; i < n; i++) {
    const kind = g.position[i * 4 + 2], [a, b, t] = at4('aRows', i), [, yarn] = at4('aWeight', i), hangs = Object.values(HANGS).includes(b); if (kind === KIND.STRAP && t === 1 && hangs) { const A = p(a), B = p(b), l = apart(A, B), x = A.map((v, k) => v + ((B[k] - v) * (l - g.aSlope[i * 4 + 3])) / l), bar = B.map((v, k) => v + ((A[k] - v) * 0.025) / l); loose = Math.max(loose, apart(x, bar)); }
    if (kind === KIND.LINE && t === 1 && hangs && yarn === YARN.WHITE) { const z = g.aWeight2[i * 4 + 2]; beside.set(b, (beside.get(b) ?? new Set()).add(z.toFixed(4))); }
  } }
  check('risers are sewn round their links, the lines hang on them side by side', loose < 0.001 && beside.size === 4 && [...beside.values()].every((s) => s.size === 5), `${(loose * 1000).toFixed(2)} mm beside the bar, ${[...beside.values()].map((s) => s.size)} lines apart`);
  const skins = [[TOP, [...TOP.keys()]], [[...LOW, 1], [...LOW.keys()].map((i) => LIP + i).concat(TAIL)]]; let off = 0;
  for (const [places, rows] of skins) for (const [j, x] of places.entries()) { const c = curveAt({ rows, places }, x), p = [0, 1, 2].map((k) => c.rows.reduce((s, r, i) => s + node(at(6, r))[k] * c.weight[i], 0)); off = Math.max(off, apart(p, node(at(6, rows[j])))); }
  check('the curves go through the nodes', off < 1e-6, `${(off * 1000).toFixed(3)} mm`);
}

// ---- the wrinkles ----
{
  const { default: sharp } = await import('sharp'), { PICTURE: { cells, across, along } } = await imp('finish/foot/kit/crinkle.js'), path = new URL('../../public/finish/foot/crinkle.webp', import.meta.url);
  const { data, info } = await sharp(readFileSync(path)).greyscale().raw().toBuffer({ resolveWithObject: true }), size = readFileSync(path).length / 1024, W = info.width;
  /** How much one cell leans, one way or the other, between two shares of the chord: mean and spread, as slopes. */
  const leans = (half, cell, a, b) => { let n = 0, s = 0, q = 0; for (let y = Math.round(a * along); y < b * along; y++) for (let x = 6; x < across - 6; x++) { const z = (data[(y * W + (half * cells + cell) * across + x) * info.channels] - 128) / 127; n++; s += z; q += z * z; } return [s / n, Math.sqrt(q / n - (s / n) ** 2)]; };
  const all = Array.from({ length: cells }, (_, i) => ({ side: leans(0, i, 0.16, 0.95), chord: leans(1, i, 0.16, 0.95), nose: leans(1, i, 0.02, 0.1) })), run = all.map((c) => c.chord[1] / c.side[1]);
  check('six cells of blown-up nylon, a quarter of a megabyte at most', W === 2 * cells * across && info.height === along && size < 256 && new Set(all.map((c) => c.chord[1].toFixed(4))).size === cells, `${W} x ${info.height}, ${size.toFixed(0)} kB`);
  check('its wrinkles run from rib to rib, not along the cell, and the cloth leans to no side', run.every((r) => r > 1.4) && all.every((c) => c.chord[1] > 0.09 && c.chord[1] < 0.3 && Math.abs(c.chord[0]) < 0.03 && Math.abs(c.side[0]) < 0.03), `along the chord it leans ${run.map((r) => r.toFixed(1)).join(', ')} times as much as across`);
  check('the nose, where the air presses hardest, is smoother than the rest', all.every((c) => c.nose[1] < 0.85 * c.chord[1]), all.map((c) => (c.nose[1] / c.chord[1]).toFixed(2)).join(', '));
}

// ---- the dyes ----
{
  const { PAINTS } = await imp('finish/aircraft/paints.js'), lin = (h) => [1, 3, 5].map((i) => { const v = parseInt(h.slice(i, i + 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  const wings = Object.entries(PAINTS).flatMap(([id, list]) => list.map((p) => [`${id} ${p.name}`, dyesOf([p.hull, p.trim, p.accent, p.more].map(lin))])), Y = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  const hue = (c) => c.map((x) => x / (Y(c) + 1e-3)), dull = wings.filter(([, d]) => { const r = rampOf(d).top; return !(Y(r[0]) > Y(r[2]) && Math.max(...d.dark) <= 0.341 && Math.max(...d.dark) >= 0.219 && Math.hypot(...hue(d.bright).map((x, i) => x - hue(d.dark)[i])) > 0.6 && Math.max(...d.bright) >= 0.6); });
  check('every paint gives a wing: a pale middle, a full dye, dark ends of another colour', dull.length === 0, `${wings.length} paints, ${wings.filter(([, d]) => !d.own).length} too grey for a dye of their own${dull.length ? `; dull: ${dull.map(([n]) => n)}` : ''}`);
  // Half as long in the bath: lighter, but of the same colour. Half a colour mixed with white was tan from orange and grey from blue.
  const first = (c) => c.indexOf(Math.max(...c)), grey = (c) => Math.min(...c) / Math.max(...c), pale = wings.filter(([, d]) => { const { top, low } = rampOf(d); return !(first(top[1]) === first(d.bright) && grey(top[1]) < 0.35 && grey(low[2]) < 0.35 && Y(top[1]) > Y(top[2]) && Y(top[2]) > Y(top[3])); });
  check('no cell is grey or brown: every one of the same dye, lighter toward the middle', pale.length === 0, pale.map(([n]) => n).join(', '));
  // The light is held against a path tracer's pictures of one cloth (verify-kit-look.mjs): that has to be the cloth the game wears.
  const light = JSON.parse(read('scripts/finish/fixtures/kit-light.json')), house = rampOf(dyesOf([[0.86, 0.86, 0.83], [0.020, 0.085, 0.270], [0.86, 0.33, 0.03], [0.5, 0.5, 0.5]])), far = Math.max(...[...house.top, ...house.low].flat().map((x, i) => Math.abs(x - [...light.ramp.top, ...light.ramp.low].flat()[i])), ...[...NYLON.back, ...NYLON.through].map((x, i) => Math.abs(x - light.nylon[i])));
  check('the path tracer has seen the cloth the game wears', far < 1e-6, `dyes and nylon differ by ${far.toFixed(4)}`);
  check('and it is the paint of the aircraft one left', /anchors\.paints\s*=/.test(read('components/fly/finish/aircraft/mounts.jsx')) && /aircraftVisual\?\.paints/.test(read('lib/fly/finish/foot/kit/kit.js')));
}

// ---- where one sees it ----
{
  const { PerspectiveCamera, Quaternion, Euler, Vector3, Matrix4 } = await import('three'), { createLens } = await imp('finish/foot/kit/lens.js'), { toScene } = await imp('finish/flight/camera/true-frame.js');
  let worst = 0; const k = 1.31, anchor = { x: 5000, z: -7000 };
  for (const [pitch, yaw, roll] of [[80, 0, 0], [70, 40, 10], [-20, 200, -25]].map((a) => a.map((d) => (d * Math.PI) / 180))) {
    // The camera of the game: a scene that is wider than high by k, and a view that makes up for it (lib/fly/true-scale.js).
    const cam = new PerspectiveCamera(47, 32 / 9, 0.12, 1e5), q = toScene(new Quaternion().setFromEuler(new Euler(pitch, -yaw, -roll, 'YXZ')), k), turn = new Quaternion().setFromEuler(new Euler(0.1, -yaw + 0.2, -0.3, 'YXZ'));
    cam.position.set(120, 640, -333); const straight = new Matrix4().makeRotationFromQuaternion(new Quaternion().setFromEuler(new Euler(pitch, -yaw, -roll, 'YXZ'))).transpose();
    cam.matrixWorldInverse.copy(straight).multiply(new Matrix4().makeScale(1, k, 1)).multiply(new Matrix4().makeTranslation(-120, -640, 333)); void q;
    const pos = new Vector3(120 + anchor.x + 0.1 * k, 639.8, -333 + anchor.z + 0.05 * k), lens = createLens(true).see(cam, anchor, k, pos, turn);
    for (const p of [[0, 3.8, 0.2], [2.6, 2.9, -0.4], [-1.2, 3.6, 1]]) {
      const a = new Vector3(...p).applyMatrix4(lens.viewProj), w = new Vector3(...p).applyQuaternion(turn), world = new Vector3(pos.x - anchor.x + w.x * k, pos.y + w.y, pos.z - anchor.z + w.z * k).applyMatrix4(cam.matrixWorldInverse).applyMatrix4(cam.projectionMatrix);
      worst = Math.max(worst, Math.abs(a.x - world.x), Math.abs(a.y - world.y));
    }
  }
  check('it hangs where the game would see it, at 40 degrees of latitude too', worst < 1e-5, `off by ${worst.toExponential(1)} of the picture`);
  // With one's own eyes: the shoulders are where the body has them, the head leans over with them, and what the load has pushed it down shows.
  const seen = (pitch, yaw, lean, down) => {
    const head = createEye(), off = { x: 0, y: 0, z: 0 }, cam = new PerspectiveCamera(47, 2, 0.12, 100); head.pitch = pitch; head.yaw = yaw; head.off(off);
    cam.position.set(off.x, 100 + off.y - down, off.z); cam.quaternion.setFromEuler(new Euler(pitch, -yaw, 0, 'YXZ')); cam.updateMatrixWorld();
    const e = createLens(true).see(cam, { x: 0, z: 0 }, 1, new Vector3(0, 100, 0), new Quaternion().setFromEuler(new Euler(0, 0, -lean)), { x: 0, y: 0, z: 0 }).world.elements;
    return Math.hypot(e[12] + off.x + 0.09 * Math.sin(lean), e[13] + off.y - down - 0.09 * (1 - Math.cos(lean)), e[14] + off.z);
  };
  const beside = [seen(0, 0, 0, 0), seen(1.4, 0.5, 0, 0), seen(0.3, -1.2, 0, 0.1), seen(1.2, 0, 0.7, 0), seen(1.5, 2, -0.8, 0.05), seen(-1.5, -1.2, 0, 0.1), seen(-0.7, 0.4, 0.3, 0)], low = createEye(), nod = { x: 0, y: 0, z: 0 }; low.pitch = -1.5; low.off(nod); const nods = Math.hypot(nod.y - 0.09 - 0.11 * Math.cos(1.5) + 0.115 * Math.sin(1.5), -nod.z - 0.115 * Math.cos(1.5) - 0.11 * Math.sin(1.5));
  check('one hangs in one\'s own harness, the head between the risers in a turn too', beside.every((d) => d < 1e-6), `${(Math.max(...beside) * 1000).toFixed(2)} mm beside it`);
  check('who looks straight down has his eyes before his chest and not in his collar', nods > 0.12 && nods < 0.16, `${(nods * 100).toFixed(0)} cm farther ahead and higher than a ball in a socket would put them`);
}

{
  // The eyes go where the cloth is, and stay on the open wing for a breath (service.js, ride): the first film of the game showed it for a third of a second, cut off at the upper edge.
  const kit = { ready: true, wing: true, gaze: 1.52 }, at = [];
  const script = (o) => { const { foot } = o; foot.kit = kit; if (o.t > 0.3 && !o.a) { o.a = 1; o.service.begin(); } if (foot.mode === 'sill' && foot.since > 0.6 && !o.b) { o.b = 1; o.press('j'); } if (foot.mode === 'fall' && foot.since > 1.5 && !o.c) { o.c = 1; o.press('space'); } if (foot.mode === 'canopy' && foot.since > 5) o.over = true; };
  outing({ place: { x: 1e6, z: -4.9e6 }, at: { agl: 900 }, sec: 30, script, on: (o, r) => { if (o.foot.mode === 'open' || o.foot.mode === 'canopy') at.push([o.foot.canopy.film, r.pitch * 57.3]); } });
  const up = (a, b) => at.filter(([f]) => f >= a && f <= b).map(([, p]) => p), stays = Math.min(...up(2.3, 4.15)), down = Math.max(...up(6.5, 8));
  check('the eyes go up to the cloth, stay on the open wing for a breath, and come down to the land', stays > 80 && down < 10, `from 2.3 to 4.15 s at least ${stays.toFixed(0)} degrees up, from 6.5 s on at most ${down.toFixed(0)}`);
}

// ---- who pays ----
{
  const mounts = read('components/fly/finish/foot/mounts.jsx'), door = read('lib/fly/finish/foot/door.js');
  check('who stays in his seat loads none of it', !/^import[^\n]*\bKit\b/m.test(mounts) && /import\('\.\/Kit'\)/.test(mounts) && !/foot\/kit|\.\/kit/.test(door + mounts.replace("import('./Kit')", '')));
  const { VERTEX, FRAGMENT, DEPTH } = await imp('finish/foot/kit/cloth-glsl.js'), text = VERTEX + FRAGMENT + DEPTH;
  check('its program has no hole in it', !/undefined|NaN|Infinity|\[object/.test(text) && (text.match(/\{/g).length === text.match(/\}/g).length), `${(text.length / 1024).toFixed(0)} kB of text`);
}
void HALVES;
