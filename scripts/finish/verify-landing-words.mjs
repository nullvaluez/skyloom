/** What a landing and a take-off say (lib/fly/finish/landing/words.js): the right thing at the right moment, one thing at a time, nothing over the runway or the aircraft, and all of it inside the picture on every screen. */
import { register } from 'node:module';
import { pathToFileURL } from 'node:url';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '../..');
register(pathToFileURL(path.join(ROOT, 'scripts/_node-resolve.mjs')).href, pathToFileURL(ROOT + '/'));
const store = new Map();
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) } });
const lib = (f) => import(pathToFileURL(path.join(ROOT, 'lib/fly', f)).href);
const { createWords, craftWord, fieldWords, glassRows, touchWord } = await lib('finish/landing/words.js');
const { landingsFlown } = await lib('finish/landing/book.js');
let bad = 0;
const check = (name, ok, more = '') => { if (!ok) bad++; console.log(ok ? 'PASS ' : 'FAIL ', name, ok ? '' : more); };

/** A batch that writes down what is drawn: [words, left, right, baseline, alpha, colour]. */
function sheet() {
  const out = [];
  const h = { alpha: 1, out, rings: [], width: (t, size) => t.length * size * 0.46, group() {}, line() {}, ring(x, y, r, w, { color, alpha = 1 } = {}) { h.lit = h.alpha; h.rings.push({ color, alpha: alpha * h.alpha }); }, box() {}, text(t, x, y, size, { align = -1, alpha = 1, color } = {}) { const w = h.width(t, size); const left = x - (align + 1) * 0.5 * w; if (alpha * h.alpha > 0.05) out.push({ t, left, right: left + w, y, size, alpha: alpha * h.alpha, color }); return w; } };
  h.phrase = h.text;
  return h;
}
const RECORD = { id: 'KLAS:01R-19L', name: 'Harry Reid International Airport', runway: '01R', reciprocal: '19L', a: { lat: 36.074, lon: -115.17 } };
const strip = { a: RECORD, reverse: false, name: '01R', length: 2838, point: (along, cross, out) => Object.assign(out, { x: cross, y: 0, z: -along }) };
/** One landing as service.js tells it, `now` changes it; returns what stands on the picture after `sec`. */
function game({ w = 5120, h: rows = 1440, scale = 1, clean = false, inside = false } = {}) {
  const u = Math.min(rows, (w * 9) / 16) / 1080;
  const pushed = [];
  const runtime = { flight: { cfg: { aircraftId: 'b777', name: '777-300ER' } }, prompts: { push: (p) => pushed.push(p.text) } };
  const L = { phase: 'none', strip, along: -5000, cross: 0, height: 400, left: 7838, has: 2838, want: 68, fast: 1.6, slot: 0, touch: {}, stop: { spare: 1500 }, off: null, verdict: 'good', why: null, holding: false, result: null, events: [], gear: { locked: null, refused: Infinity, kt: 250, ft: 20000, warn: 0, down: false } };
  const words = createWords(L, runtime);
  const m = { kt: 350, gear: 0 };
  const v = { w, h: rows, u, cx: w / 2, cy: rows / 2, half: Math.min(w, (rows * 16) / 9) / 2 };
  const side = Math.min(v.half - 210 * u, 480 * u);
  const step = (sec, change = {}, events = []) => {
    let drawn;
    let own;
    for (let i = 0; i < Math.max(1, Math.round(sec * 60)); i++) {
      Object.assign(L, change);
      L.events = i ? [] : events;
      drawn = sheet();
      own = words(drawn, v, { m, scale, inside, clean, dt: 1 / 60, sides: [side, side], project: (x, y, z) => ({ x: v.cx + x, y: v.cy + 60 * u, behind: z > 0 }) });
    }
    const texts = drawn.out.map((d) => d.t);
    return { texts, all: texts.join(' | '), out: drawn.out, rings: drawn.rings, own };
  };
  return { L, m, v, u, step, words, pushed };
}
const middle = (g, r) => r.out.filter((d) => d.left < g.v.cx && d.right > g.v.cx);

{
  const g = game();
  let r = g.step(1, { phase: 'offer' });
  check('a runway ahead is offered by its name and the key', r.texts.includes('01R') && r.texts.includes('Space') && r.texts.includes('hold to land'), r.all);
  r = g.step(9);
  check('and goes again after a few seconds', !r.texts.includes('hold to land'), r.all);
  g.step(1, { phase: 'none' });
  check('never twice for the same runway', !g.step(1, { phase: 'offer', strip: { ...strip } }).texts.includes('hold to land'));
  r = g.step(1, { phase: 'approach' }, [{ type: 'taken' }]);
  check('taken: which runway, and that one can land', r.texts.includes('01R') && r.texts.includes('You can land'), r.all);
  check('the speed and where it has to go', r.texts.includes('350') && r.texts.includes('land at') && r.texts.includes('132'), r.all);
  check('and it is large then', r.out.find((d) => d.t === '350').size > 1.5 * 68 * g.u);
  check('the answer is gone after three seconds, and nothing else stands in the middle', !middle(g, g.step(3)).length);
  r = g.step(1, { slot: 1, fast: 0.02 });
  check('in the slot the speed is green', r.out.find((d) => d.t === '350').color[1] > 0.9 && r.out.find((d) => d.t === '350').color[0] < 0.4);
  r = g.step(1, { verdict: 'no', why: 'fast' });
  check('too fast: it says so, and what to do', r.texts.includes('Too fast') && r.texts.includes('Shift') && r.texts.includes('go round'), r.all);
  check('for as long as it is so', g.step(8).texts.includes('Too fast'));
  check('and takes it back', g.step(0.5, { verdict: 'good', why: null }).texts.includes('You can land'));
  const lit = () => { const h = sheet(); g.step(1).own.marker(h, 0, 0, 1); return [h.lit, h.alpha]; };
  const far = lit();
  g.L.along = -2000;
  check('near the runway the mark of the path steps back before the lit box on it', far[0] === 1 && lit()[0] < 0.4 && lit()[1] === 1, String(lit()));
  g.step(2);
  r = g.step(0.2, { along: 10, left: 2800, height: 15 }, [{ type: 'call', ft: 50 }]);
  check('what was green in the slot stays green through the flare', g.step(1, { slot: 0, height: 8, fast: 0.01 }).out.find((d) => d.t === '350').color?.[0] < 0.5);
  r = g.step(0.2, {}, [{ type: 'call', ft: 50 }]);
  check('the last feet, large', r.out.find((d) => d.t === '50')?.size > 140 * g.u, r.all);
  check('each gone within a second', !g.step(0.9).texts.includes('50'));
  check('from the beginning of the runway on it says how much is left', g.step(1).texts.includes('feet of runway left'));
  r = g.step(0.6, { phase: 'roll', result: { sink: 0.31, level: 'butter', cross: -1.3, spare: null }, height: 0 }, [{ type: 'touch' }]);
  check('the touch: a word and a number', r.texts.includes('Butter') && r.texts.includes('60 feet a minute'), r.all);
  g.m.kt = 0;
  r = g.step(3, { phase: 'stopped', left: 1500 }, [{ type: 'stopped' }]);
  g.L.result.spare = 1500;
  check('the stand: where, how, and what one can do', r.texts.includes('Harry Reid, Las Vegas') && r.texts.includes('Butter on 01R') && r.texts.includes('4 feet left of the middle') && r.texts.includes('4,900 feet to spare') && r.texts.includes('off again'), r.all);
  check('nothing of it in the middle: the eye walks round the aircraft', !middle(g, r).length);
  check('the first landing here is no record', !r.texts.includes('Your softest here'));
  g.L.off = { spare: -100, v: 80 };
  check('no way to take off from here: it says so before one tries', g.step(0.1).texts.includes('Turn round to take off'));
  g.m.kt = 100;
  r = g.step(1, { phase: 'off', off: { spare: 900, v: 76 }, left: 1500 }, [{ type: 'off' }]);
  check('the take-off speaks the same language: speed to reach, runway left', r.texts.includes('lift off at') && r.texts.includes('148') && r.texts.includes('feet of runway left') && r.texts.includes('You can take off'), r.all);
  check('the speed to reach stands still in a knot or two of wind', [77, 75.4, 76.6].every((v) => g.step(0.3, { off: { spare: 900, v } }).texts.includes('148')) && g.step(0.3, { off: { spare: 900, v: 80 } }).texts.includes('156'));
  check('the wheels that go in after a take-off are no news', !g.step(0.5, { phase: 'off', off: null }, [{ type: 'stowed' }]).texts.includes('The wheels went in') && !g.step(0.5, { phase: 'none', off: null }, [{ type: 'stowed' }]).texts.includes('The wheels went in'));
  g.step(16, { phase: 'none', off: null });
  check('but in the middle of a flight they are', g.step(0.5, {}, [{ type: 'stowed' }]).texts.includes('The wheels went in'));
  g.step(4, {});
  g.step(0.1, { phase: 'roll', result: { sink: 0.2, level: 'butter', cross: 0, spare: 900 } });
  r = g.step(3, { phase: 'stopped' }, [{ type: 'stopped' }]);
  check('a softer one is named', r.texts.includes('Your softest here') && r.texts.includes('On the middle line'), r.all);
  check('landings are counted', landingsFlown() === 2 && JSON.parse(store.get('fly-landings-v1')).best['KLAS:01R-19L/b777'] === 0.2);
  check('three sentences of advice in a life, at most one a landing', g.pushed.length === 1, g.pushed.join(' | '));
}
{
  const g = game();
  g.step(1);
  check('in flight nothing is taken from the display', JSON.stringify([g.step(0.1).own.fade, g.step(0.1).own.big, g.step(0.1).own.lamps]) === '[1,false,false]' && !g.step(0.1).texts.length);
  g.L.gear = { ...g.L.gear, locked: 'fast', refused: 0 };
  let r = g.step(0.5, {}, [{ type: 'refused', why: 'fast' }]);
  check('the lever that does not move: why, what to do, and a lock at the lamps', r.texts.includes('Too fast for the wheels') && r.texts.includes('Below 250 knots') && r.texts.includes('gear locked') && r.own.lamps, r.all);
  g.L.gear = { ...g.L.gear, locked: 'high', refused: 0 };
  r = g.step(0.5, {}, [{ type: 'refused', why: 'high' }]);
  check('too high for them, with the height', r.texts.includes('Too high for the wheels') && r.texts.includes('Below 20,000 feet'), r.all);
  g.L.gear = { ...g.L.gear, locked: null, refused: Infinity, warn: 0.4 };
  g.m.gear = 1;
  r = g.step(0.8);
  check('a warning before the limit', r.texts.includes('gear, 250 at most') && r.texts.includes('Wheels in, or slower'), r.all);
  r = g.step(0.8, { phase: 'offer', verdict: 'no', why: 'short', strip: { ...strip, a: { ...RECORD, id: 'X:01R-19L' } } });
  check('a runway that is too short offers no key', r.texts.includes('too short for the 777') && !r.texts.includes('Space'), r.all);
}
// The whole way, picture by picture: no word comes or goes in one picture, and the lamps of the wheels never raise an alarm.
{
  const g = game();
  const pops = new Set();
  const alarms = [];
  const result = { sink: 0.31, level: 'butter', cross: -1.3, spare: 1500 };
  let was = null;
  let t = 0;
  for (const [name, sec, gear, change, events] of [
    ['offer', 1, 0, { phase: 'offer' }], ['taken', 1.2, 0, { phase: 'approach' }, [{ type: 'taken' }]], ['doubt', 1.2, 1, { verdict: 'no', why: 'high' }], ['good again', 1, 1, { verdict: 'good', why: null, slot: 1, fast: 0.01 }],
    ['over the runway', 1.5, 1, { along: 40, height: 9 }, [{ type: 'call', ft: 30 }]], ['flare', 0.3, 1, { phase: 'flare', height: 2 }, [{ type: 'call', ft: 10 }]], ['touch', 3.5, 0, { phase: 'roll', height: 0, slot: 0, result }, [{ type: 'touch' }]],
    ['stand', 3, 0, { phase: 'stopped' }, [{ type: 'stopped' }]], ['off', 3, 0, { phase: 'off', off: { spare: 900, v: 76 } }, [{ type: 'off' }]], ['in the air', 0.8, 1, { off: null, height: 6 }], ['away', 2, 1, { phase: 'none' }],
  ]) {
    g.m.gear = gear; // none while it stands on its wheels, as hud-model.js has it
    for (let i = 0; i < sec * 60; i++, t++) {
      const r = g.step(1 / 60, i ? {} : change, i ? [] : events);
      const now = new Map(r.out.filter((d) => !/^[\d,.]+$/.test(d.t)).map((d) => [`${d.t} (${Math.round(d.size)})`, d.alpha])); // figures change, words do not; the same word may stand in two places
      if (was) for (const word of new Set([...was.keys(), ...now.keys()])) if (Math.abs((now.get(word) ?? 0) - (was.get(word) ?? 0)) > 0.2) pops.add(`${name}: ${word}`);
      if (r.rings.some((x) => x.alpha > 0.05 && x.color?.[0] === 1 && x.color[2] < 0.2)) alarms.push(`${name} ${(i / 60).toFixed(2)} s`);
      was = now;
    }
  }
  check('no word comes or goes in one picture, from the offer to the climb', !pops.size, [...pops].join(', '));
  check('the lamps of the wheels stay green through the touch and the lift-off', !alarms.length, alarms.slice(0, 3).join(', '));
}
for (const [w, h] of [[5120, 1440], [3440, 1440], [2560, 1440], [1920, 1080], [1280, 720]]) for (const scale of [0.85, 1, 1.25]) {
  const g = game({ w, h, scale });
  const seen = [g.step(1, { phase: 'approach' }, [{ type: 'taken' }]), g.step(1, { along: 50 }), g.step(1, { phase: 'roll', result: { sink: 4, level: 'hard', cross: 12, spare: 2700 } }, [{ type: 'touch' }]), g.step(3, { phase: 'stopped' }, [{ type: 'stopped' }])];
  const out = seen.flatMap((r) => r.out).filter((d) => d.left < 0 || d.right > w || d.y > h || d.y < 0.1 * h);
  check(`all of it stays inside ${w} by ${h} at size ${scale}`, !out.length, out.map((d) => `${d.t} ${Math.round(d.left)}..${Math.round(d.right)}`).join(', '));
  if (scale <= 1) check(`  and the stand leaves the aircraft free`, seen[3].out.every((d) => d.right < w / 2 - 380 * g.u), seen[3].out.map((d) => `${d.t} ${Math.round((d.right - w / 2) / g.u)}`).join(', '));
}
{
  const { hudModel } = await lib('finish/screens/hud-model.js');
  const kt = (grounded, ground, wind, landing = {}) => hudModel({ landing, flightState: { pos: { y: 0 }, agl: 0, tas: ground + wind, grounded, vel: { x: 0, y: 0, z: -ground, length: () => ground }, surf: { gear: 1 }, heading: 0, n: 1, throttle: 0, reheat: 0, dt: 0.016 } }).kt;
  const least = (wind) => { let step = Infinity; for (let v = 0.1; v < 80; v += 0.1) step = Math.min(step, kt(true, v, wind) - kt(true, v - 0.1, wind)); return step; };
  check('the number does not jump at the touch or the lift-off, in any wind', [-6, 5, 12].every((w) => Math.abs(kt(true, 62, w) - kt(false, 62, w)) < 1e-6), String(kt(true, 62, 5) - kt(false, 62, 5)));
  check('it only falls while one brakes, and it stands at nothing', [-6, 5, 12].every((w) => least(w) > 0 && kt(true, 0, w) === 0));
  check('without the landing it is the number before', Math.abs(kt(true, 62, 5, null) - 62 * 1.94384) < 0.01);
}
check('names as one says them', craftWord('777-300ER') === '777' && craftWord('A320neo') === 'A320' && craftWord('Vector') === 'Vector' && fieldWords({ id: 'LOWI:08-26', name: 'Innsbruck Airport', a: { lat: 47.26, lon: 11.34 } }) === 'Innsbruck');
check('LaGuardia lies in New York', fieldWords({ id: 'KLGA:13-31', name: 'LaGuardia Airport', a: { lat: 40.7772, lon: -73.8726 } }) === 'LaGuardia, New York', fieldWords({ id: 'KLGA:13-31', name: 'LaGuardia Airport', a: { lat: 40.7772, lon: -73.8726 } }));
check('a hop is not called butter', touchWord({ quality: 'Recovered bounce', level: 'butter' }) === 'A hop');
check('the glass of the seat has the same facts', glassRows({ phase: 'approach', want: 68, slot: 0, fast: 0.4, height: 100, along: -900, left: 3000 }).speed.join() === 'LAND 132,FAST' && glassRows({ phase: 'none', gear: { refused: Infinity } }) === null);
{
  const { createBackup, restoreBackup } = await lib('save-backup.mjs'), { KEY, validateLandings } = await lib('finish/landing/book.js'), kept = store.get(KEY), backup = createBackup(localStorage);
  store.delete(KEY); restoreBackup(localStorage, backup);
  check('the softest landings ride in the guest backup', kept.length > 30 && JSON.stringify(JSON.parse(store.get(KEY) ?? 'null')) === kept, store.get(KEY));
  check('a damaged book is an empty one, and one bad line does not cost the others', [null, 7, { version: 2, n: 4 }].every((v) => validateLandings(v).n === 0) && JSON.stringify(validateLandings({ version: 1, n: 3, best: { 'KLAS:01R-19L/a320': 0.4, x: -1, y: 'z' } }).best) === '{"KLAS:01R-19L/a320":0.4}');
}
process.exit(bad ? 1 : 0);
