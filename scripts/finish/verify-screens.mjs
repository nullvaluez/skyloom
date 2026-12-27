/** FINISH_SCREENS in node: ink, shade, the place of the numbers, focus geometry, title shots, settings rows, first paint and test ids. */
import { readFileSync, readdirSync } from 'node:fs';
import { register } from 'node:module';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import vm from 'node:vm';

const ROOT = path.resolve(import.meta.dirname, '../..');
register(pathToFileURL(path.join(ROOT, 'scripts/_node-resolve.mjs')).href);
const lib = (f) => import(pathToFileURL(path.join(ROOT, 'lib/fly', f)).href);
const read = (f) => readFileSync(path.join(ROOT, f), 'utf8');
let bad = 0;
const check = (name, ok, detail = '') => { if (!ok) bad++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok || !detail ? '' : `: ${detail}`}`); };

// Ink: paint over the dark, dark ink over cloud, and no flutter in between.
const { Ink, INK, lumaUnder } = await lib('finish/screens/hud-ink.js');
{
  const run = (ink, luma, sec, mode, small) => { for (let t = 0; t < sec; t += 1 / 60) ink.step(typeof luma === 'function' ? luma(t) : luma, 1 / 60, mode, small); return ink; };
  check('ink starts in the state its ground asks for', run(new Ink(), 0.8, 0.02).flip === 1 && run(new Ink(), 0.05, 0.02).flip === 0);
  const i = run(new Ink(), 0.1, 1);
  run(i, 0.8, 0.2);
  check('a short bright patch changes nothing', !i.dark && i.flip === 0);
  run(i, 0.8, 1.5);
  check('cloud turns it dark', i.dark && i.flip === 1);
  run(i, (INK.toDark + INK.toLight) / 2, 3);
  check('between the thresholds it keeps its colour', i.dark);
  const broken = run(new Ink(), (t) => 0.36 + 0.2 * Math.sin(t * 9), 60);
  check('broken cloud changes it at most six times a minute', broken.changes <= 6, String(broken.changes));
  check('small text turns dark sooner', run(new Ink(), 0.36, 2, 'auto', true).dark && !run(new Ink(), 0.36, 2).dark);
  check('"always light" is always light', run(new Ink(), 0.9, 2, 'light').flip === 0);
  const grid = { ready: true, w: 4, h: 2, data: Float32Array.from([0, 0, 0, 0, 1, 1, 1, 1]) };
  check('brightness is read with row 0 at the bottom', lumaUnder(grid, 0, 0, 1, 0.4) === 1 && lumaUnder(grid, 0, 0.6, 1, 1) === 0);
}

// Speed, height and heading are one instrument: one ink, dark only where all three stand on light, and it turns slowly.
{
  const { HudBatch } = await lib('finish/screens/hud-batch.js');
  const h = Object.assign(Object.create(HudBatch.prototype), { inks: new Map(), boxes: new Map(), view: {}, count: 0 });
  const grid = { ready: true, w: 3, h: 1, data: new Float32Array(3) };
  const frames = (lights, sec) => {
    grid.data.set(lights);
    const inks = new Set(), flips = [];
    for (let t = 0; t < sec; t += 1 / 60) {
      h.begin({ w: 3, h: 1, u: 1, dt: 1 / 60, grid, mode: 'auto' });
      ['speed', 'height', 'heading'].forEach((id, i) => inks.add(h.group(id, i + 0.1, 0.1, i + 0.9, 0.9)));
      flips.push(h.inks.get('one').flip);
    }
    return { one: inks.size === 1, flips, step: Math.max(...flips.slice(1).map((f, i) => Math.abs(f - flips[i]))) };
  };
  const woods = frames([0.8, 0.2, 0.9], 3), sky = frames([0.8, 0.8, 0.9], 6), back = frames([0.8, 0.1, 0.9], 6);
  check('speed, height and heading share one ink: white while one of them stands on woods, dark when all stand on sky', woods.one && woods.flips.at(-1) === 0 && sky.one && sky.flips.at(-1) === 1 && back.flips.at(-1) === 0);
  check('and it turns over most of a second, never in one frame', sky.step < 0.03 && back.step < 0.03, `${sky.step.toFixed(3)} ${back.step.toFixed(3)}`);
  h.inks.clear();
  check('after a cut it is right from the second frame on, without a fade', frames([0.8, 0.8, 0.9], 0.2).flips[2] === 1);
  const { hudModel } = await lib('finish/screens/hud-model.js');
  const at = (y, agl) => { const m = hudModel({ flightState: { pos: { y }, agl, tas: 180, vel: { x: 0, y: 0, z: -180, length: () => 180 }, surf: { gear: 0 }, heading: 0, n: 1, throttle: 1, reheat: 0, dt: 0.016 } }); return [m.ft, m.aglFt]; };
  const sea = at(304.8, 307.8), valley = at(50, 136);
  check('over water the height above it is never more than the height; in Death Valley it is', sea[0] === sea[1] && valley[1] > valley[0] + 200, JSON.stringify(sea.map(Math.round)));
}

// In a hard turn the pitch ladder keeps out of the figures.
{
  const { HudBatch } = await lib('finish/screens/hud-batch.js');
  const { drawPitch } = await lib('finish/screens/hud-layout.js');
  const drawn = [], box = [1300, 560, 1500, 700], h = { boxes: new Map([['height', box]]), clear: HudBatch.prototype.clear, line: (x0, y0, x1, y1, w, { alpha }) => drawn.push([x0, y0, x1, y1, alpha]), text: (t, x, y, size, { alpha }) => drawn.push([x, y, x, y, alpha]) };
  const bank = 1.2, project = (az, el) => { const x = az * 2200, y = -(el - 0.1) * 2200; return { x: 1280 + x * Math.cos(bank) - y * Math.sin(bank), y: 720 + x * Math.sin(bank) + y * Math.cos(bank) }; };
  drawPitch(h, { u: 1.333, cx: 1280, cy: 720 }, { hdgDeg: 0, fpv: [0, 0.1, -1] }, project, { ladder: 1 });
  const inside = drawn.filter(([x0, y0, x1, y1]) => [0, 0.25, 0.5, 0.75, 1].some((q) => { const x = x0 + (x1 - x0) * q, y = y0 + (y1 - y0) * q; return x > box[0] && x < box[2] && y > box[1] && y < box[3]; }));
  check('no rung of the pitch ladder runs through a figure, the others stand', !inside.length && drawn.filter((d) => d[4] > 0.6).length >= 4, `${inside.length} inside, ${drawn.length} drawn`);
}

// The sky in a word is the sky that is drawn.
{
  const { drawnSky } = await lib('finish/screens/there.js');
  const sky = (f) => drawnSky({ field: { placed: true, cover: 0, deck: 0, mid: 0, high: 0, rain: 0, snow: 0, storm: 0, ...f } });
  check('a deck with gaps is broken cloud, only one that rains is overcast', sky({ cover: 0.15, deck: 0.82 }) === 'Broken cloud' && sky({ deck: 0.9 }) === 'Overcast' && sky({ cover: 0.22 }) === 'Scattered cloud' && sky({}) === 'Clear sky' && sky({ deck: 0.9, rain: 0.4 }) === 'Rain' && drawnSky(null) === null);
}

// The others: who they are in words, the side one looks at, and pictures that lie neither on each other nor on the words.
{
  const { aircraftName, believable, story, metBefore, fromHere } = await lib('finish/screens/aircraft-words.js');
  const names = [['DAL1432 ', 'N1'], ['JBU0151', 'N2'], ['BAW117', 'G-X'], ['N760US', 'N760US'], ['', 'N178US'], ['EJA538', 'N5']].map(([flight, r]) => aircraftName({ flight, r }, 'abc123'));
  check('an aircraft goes by its airline and number, else by its call sign or registration', names.join() === 'Delta 1432,JetBlue 151,British Airways 117,N760US,N178US,EJA538', names.join());
  const at = (iata, name, lat, lon) => ({ iata, city: name, lat, lon }), ny = { lat: 40.7, lon: -74 }, la = { origin: at('LAX', 'Los Angeles', 33.9, -118.4), destination: at('SJC', 'San Jose', 37.4, -121.9) }, atl = { origin: at('EWR', 'Newark', 40.7, -74.2), destination: at('ATL', 'Atlanta', 33.6, -84.4), distanceRemainingNm: 641, timeRemaining: '2h 54m', progressPercent: 1 };
  check('a route this aircraft cannot be on is not told', believable(la, ny) === null && believable(atl, ny) === atl);
  const told = story({ meta: { flight: 'DAL2353', r: 'N377DE', t: 'B738' }, route: atl, info: { country: 'United States' }, live: { grounded: false } });
  check('its page is two sentences', told.join(' ') === 'A Boeing 737-800 of Delta Air Lines, registered in the United States as N377DE. It has just left Newark for Atlanta with 641 nm and 2 hours 54 minutes to go.', told.join(' '));
  check('and it says whether one has met before, and where it is from here', metBefore({ isNew: false, count: 3, firstAt: 1 }, 'rare', '12 October') === 'You have met it 3 times, first on 12 October, a rare sight.' && fromHere({ nm: 12.4, clock: 2, over: 28030 }) === '12 nm away at 2 o\u2019clock, 28,000 feet above you');
  const { apart, bestSide, distanceFor, overlook, room } = await lib('finish/screens/visit.js');
  // The eye's compass bearing from the aircraft against the sun's: never the dark side while the sun is low.
  let dark = '';
  for (let hdg = 0; hdg < 360; hdg += 15) for (let sun = 0; sun < 360; sun += 15) {
    const s = (sun * Math.PI) / 180, az = bestSide((hdg * Math.PI) / 180, [Math.sin(s) * 0.98, 0.15, -Math.cos(s) * 0.98]), off = Math.abs(((((hdg - az + 180 - sun) % 360) + 540) % 360) - 180);
    if (off > 75) dark = `heading ${hdg}, sun ${sun}: ${off.toFixed(0)} degrees off`;
  }
  check('one looks at the lit side of an aircraft from any sun, at night at its left', !dark && bestSide(1, null) < 0, dark);
  const crowd = Array.from({ length: 9 }, (_, i) => ({ tx: 1200 + 40 * (i % 3), ty: 500 + 40 * Math.floor(i / 3), ox: 0, oy: 0, want: 200, tight: 0 }));
  apart(crowd, 34, 1 / 60, 40, [44, 120, 790, 800]);
  const near = Math.min(...crowd.flatMap((a, i) => crowd.slice(i + 1).map((b) => Math.hypot(a.tx + a.ox - b.tx - b.ox, a.ty + a.oy - b.ty - b.oy) / ((a.want * a.tight + b.want * b.tight) / 2))));
  check('nine aircraft in one place are drawn smaller and lie side by side', near > 0.92 && crowd.every((c) => c.tight < 0.75), near.toFixed(2));
  check('and none of them on the words', crowd.every((c) => c.tx + c.ox - (c.want * c.tight) / 2 >= 789 || c.ty + c.oy > 800 || c.ty + c.oy < 120));
  const jet = { length: 39.5, span: 35.8, height: 12.5 }, sizes = [16 / 9, 32 / 9].map((a) => distanceFor(jet, -128, 7, 27, room(a)));
  check('on a wide screen one stands nearer', sizes[1] < sizes[0] && sizes[1] > 60, sizes.map(Math.round).join(' '));
  const shot = overlook(900, [{ x: 0, y: 600, z: 20000, dist: 20000 }, { x: 3000, y: 900, z: 16000, dist: 16000 }], 0, 16 / 9);
  check('from above one looks to where the others are, not where one flies', Math.cos(shot.yaw - Math.PI) > 0.5, `${((shot.yaw * 180) / Math.PI).toFixed(0)} degrees, ${shot.height} m`);
}

// Words of the DOM turn dark on a bright sky, a group at once, and do not flutter.
{
  const { FOOT, turnInk, underFoot } = await lib('finish/screens/word-ink.js');
  const run = (ink, light, ms) => { for (let t = 0; t <= ms; t += 90) turnInk(ink, typeof light === 'function' ? light(t) : light, 1000 + t); return ink.dark; };
  const fresh = () => ({ dark: false, since: undefined });
  check('words are dark on cloud, light over a city and over one dark patch', run(fresh(), [0.8, 0.7], 90) && !run(fresh(), [0.2, 0.3], 900) && !run(fresh(), [0.9, 0.9, 0.05], 900));
  const ink = fresh();
  run(ink, [0.1], 90);
  check('a bright moment does not turn them', !run(ink, (t) => [t % 360 < 180 ? 0.7 : 0.1], 3000));
  // Rio from high up: a cloud behind "Fly now", the sea behind the four lines under it, which the title darkens toward its foot.
  const sea = [[0.5, 0.667], [0.42, 0.713], [0.38, 0.76], [0.35, 0.807]].map(([light, y]) => underFoot(light, y)), was = { dark: true, since: null };
  check('over Rio "Fly now" is dark on its cloud, the menu white on the sea, also when it was dark before', run(fresh(), [0.8, 0.75], 90) && !run(fresh(), sea, 90) && !run(was, sea, 900) && /\.sk-title-fly, \.sk-choices/.test(read('lib/fly/finish/screens/word-ink.js')), sea.map((v) => v.toFixed(2)).join(' '));
  const under = (0.45 ** 2.2) - 0.002; // .45 of white, as the eye has it
  check('one line under .45 of white keeps a whole block white, however bright the rest', [0.5, 0.8, 1].every((bright) => !run(fresh(), [bright, bright, bright, under], 900) && !run({ dark: true, since: null }, [bright, bright, bright, under], 900)));
  const foot = read('components/fly/finish/screens/title.css').match(/\.sk-title-words::before \{[^}]*inset: (\d+)% 0 0;[^}]*linear-gradient\(to top, ([^}]*)\); \}/);
  const stops = foot[2].split(/, (?=rgb|transparent)/).map((s, i) => (s === 'transparent' ? [1, 0] : [i ? Number(s.match(/(\d+)%$/)[1]) / 100 : 0, Number(s.match(/\/ (\.\d+)\)/)[1])]));
  check('the inks know the dark of the title\'s foot as its style has it', Number(foot[1]) / 100 === FOOT.from && JSON.stringify(stops) === JSON.stringify(FOOT.stops), JSON.stringify(stops));
}

// Speed and height never meet the aircraft: outside the circle its tips can sweep, for all 13 at 24 banks.
{
  const { Radius, drawNumbers, drawHeading, textHalf } = await lib('finish/screens/hud-layout.js');
  const { aircraftFacts } = await lib('finish/aircraft/manifest.js');
  const { PLAYER_AIRCRAFT } = await lib('player-aircraft.js');
  const { AIRLINER_IDS } = await import('../../lib/fly/finish/aircraft/airliners.js'); // node is offered the fifteen only (player-aircraft.js): the twelve are added here
  const ids = [...new Set([...(Array.isArray(PLAYER_AIRCRAFT) ? PLAYER_AIRCRAFT : Object.values(PLAYER_AIRCRAFT)).map((a) => a.id), ...AIRLINER_IDS])];
  const rows = 1440;
  const u = rows / 1080;
  const quads = [];
  const batch = { alpha: 1, width: (s, size) => s.length * size * 0.5, group() {}, line(x0, y0, x1, y1) { quads.push([Math.min(x0, x1), y0, Math.max(x0, x1), y1]); }, text(s, x, y, size, { align = -1 } = {}) { const wide = s.length * size * 0.5; const l = x - (align + 1) * 0.5 * wide; quads.push([l, y - size, l + wide, y, s]); return wide; } };
  const v = { w: 5120, h: rows, u, cx: 2560, cy: 720, half: textHalf(5120, rows, '16:9') };
  let close = '';
  for (const id of ids) {
    const f = aircraftFacts(id);
    const half = 0.28 * (f.spanM / Math.max(f.spanM, f.lengthM * 0.72));
    const box = { x: 0.1, y: -0.2, restX: 0.12, halfW: half, restHalfW: half };
    const R = new Radius().step(box, rows, u, v.half, 0.016, true);
    quads.length = 0;
    drawNumbers(batch, v, { kt: 612, ft: 12480, aglFt: 900, vsFpm: 0, g: 5, throttle: 1, burner: 1 }, { R });
    for (let b = 0; b < 24; b++) {
      const a = (b / 24) * Math.PI * 2;
      for (const side of [-1, 1]) {
        const x = v.cx + box.restX * rows / 2 + Math.cos(a) * half * rows / 2 * side;
        const y = v.cy + 0.2 * rows / 2 + Math.sin(a) * half * rows / 2 * side;
        if (quads.some((q) => x > q[0] - 40 * u && x < q[2] + 40 * u && y > q[1] - 10 * u && y < q[3] + 10 * u)) close = `${id} at ${b * 15} degrees`;
      }
    }
  }
  check(`the numbers keep clear of the wings (${ids.length} aircraft, 24 banks)`, ids.length === 27 && !close, close);
  quads.length = 0;
  drawHeading(batch, v, { hdgDeg: 6 });
  const words = quads.map((q) => q[4]).filter(Boolean);
  check('the scale reads N and 030 with the exact heading under it', words.includes('N') && words.includes('030') && words.includes('006') && !words.includes('360'), words.join(' '));
  check('the scale stays 500 units wide', quads.every((q) => q[0] > v.cx - 275 * u && q[2] < v.cx + 275 * u));
}

// Focus by geometry.
{
  const { pickInDirection } = await lib('finish/screens/focus-stack.js');
  const r = (name, left, top, width, height) => ({ name, left, top, width, height, right: left + width, bottom: top + height });
  const list = [r('fly', 100, 100, 90, 60), r('vector', 210, 110, 60, 40), r('choose', 100, 170, 300, 50), r('runs', 100, 220, 80, 50), r('canyon', 80, 500, 120, 40), r('rio', 420, 500, 90, 40), r('settings', 1500, 20, 90, 40)];
  const from = (n, dir) => pickInDirection(list.find((x) => x.name === n), list.filter((x) => x.name !== n), dir)?.name;
  check('down goes to the next choice, not to the word beside it', from('fly', 'down') === 'choose' && from('choose', 'down') === 'runs' && from('runs', 'down') === 'canyon');
  check('right goes along the row', from('fly', 'right') === 'vector' && from('canyon', 'right') === 'rio');
  check('up from the row of places returns to the choices', from('rio', 'up') === 'runs' || from('rio', 'up') === 'choose');
}

// Title shots: the words' third stays free, and the low shot shows a lit side from any sun.
{
  const { composeShot, TITLE_SHOTS, inBox, pauseRoom } = await lib('finish/screens/stage-shots.js');
  let off = '';
  let turned = 0;
  for (let i = 0; i < TITLE_SHOTS; i++) {
    for (let s = 0; s < 360; s += 15) {
      const a = (s * Math.PI) / 180;
      const shot = composeShot(i, 1, [Math.sin(a) * 0.98, 0.2, -Math.cos(a) * 0.98]);
      if (shot.nx < inBox(1180) || shot.nx > inBox(1500)) off = `shot ${i} at ${shot.nx}`;
      if (shot.lit) {
        const view = (shot.heading * 180) / Math.PI - shot.az;
        const d = Math.abs(((view - s + 540) % 360) - 180);
        if (Math.abs(shot.heading - 1) > (66 * Math.PI) / 180) off = `turned ${shot.heading - 1}`;
        if (d >= 60) turned++;
      }
    }
  }
  check('every title shot keeps the aircraft right of the words', !off, off);
  {
    // What the place is known for: where it stands in the frame, in half heights right of the middle, while the first shot lasts.
    const { shotPose } = await lib('finish/screens/stage-camera.js');
    const { Quaternion, Vector3 } = await import('three');
    const face = 2, shot = composeShot(0, 1, [0.5, 0.4, 0.5], face), eye = new Vector3(), q = new Quaternion(), at = new Vector3(), seen = [];
    for (const t of [0, 0.5, 1]) {
      const turned = (t - 0.5) * ((90 / 3000) * 16); // the rails turn under the shot (stage-camera.js RAIL)
      shotPose({ ...shot, az: shot.az + shot.drift * (t - 0.5), dist: 40 }, new Vector3(), shot.heading + turned, 1, eye, q);
      at.set(Math.sin(face), 0, -Math.cos(face)).applyQuaternion(q.clone().invert());
      seen.push(at.x / -at.z / Math.tan((shot.fov * Math.PI) / 360));
    }
    check('what a place is known for stands between the words and the aircraft all through the first shot', seen.every((x) => x > inBox(560) && x < inBox(1130)), seen.map((x) => x.toFixed(2)).join(' '));
    // A seat of the place's own: the same is true of its first picture, and the photograph flies the very way the live camera takes from there.
    const { DESTINATIONS } = await lib('destinations.js'), { RAILS, moved } = await lib('finish/screens/still-way.js'), RAD = Math.PI / 180; let wrong = '';
    for (const d of DESTINATIONS) {
      const own = d.title.shots?.[0]; if (!own) continue;
      const s = composeShot(0, 0, [0.5, 0.4, 0.5], (own.face ?? d.title.faceDeg) * RAD, d.title.shots), bearing = (own.face ?? d.title.faceDeg) * RAD, w = ((s.turn ?? 1) * RAILS.speed) / RAILS.radiusM, r = RAILS.speed / w, h0 = s.heading - (w * RAILS.shotSec) / 2, dist = 40;
      const pose = (q) => { const h = h0 + w * q, e = new Vector3(), o = new Quaternion(); shotPose({ ...s, az: s.az + s.drift * (q / RAILS.shotSec - 0.5), dist }, new Vector3((Math.cos(h0) - Math.cos(h)) * r, 0, -(Math.sin(h) - Math.sin(h0)) * r), h, 1, e, o); return { e, o }; };
      const a = pose(0), b = pose(0.6), out = moved({ az: s.az, el: s.el, dist, fov: s.fov, nx: s.nx, ny: s.ny, drift: s.drift, turn: s.turn ?? 1 }, 0.6), way = b.e.clone().sub(a.e).applyQuaternion(a.o.clone().invert());
      at.set(Math.sin(bearing), 0, -Math.cos(bearing)).applyQuaternion(a.o.clone().invert()); const x = at.x / -at.z / Math.tan((s.fov * RAD) / 2);
      if (s.nx < inBox(1180) || s.nx > inBox(1580) || !(x > inBox(420) && x < inBox(1200)) || Math.hypot(way.x - out.move[0], way.y - out.move[1], way.z - out.move[2]) > 0.02) wrong += ` ${d.id}: aircraft ${s.nx.toFixed(2)}, sight ${x.toFixed(2)}, off the way by ${Math.hypot(way.x - out.move[0], way.y - out.move[1], way.z - out.move[2]).toFixed(3)} m`;
    }
    check('every seat shows its place clear of words and wing, and the photograph flies the way of the live camera', !wrong, wrong);
  }
  {
    // One's own photographs: the same place, aircraft and light, for a screen of that shape; an old one makes room for a new one.
    const { added, patience, pick, useOwnStill, wall } = await lib('finish/screens/own-still.js'), now = Date.UTC(2026, 11, 26, 16), one = { lat: 40.16, lon: -83.08, el: 21, craft: 'Talon', aspect: 32 / 9, url: 'a', at: now - 9 * 864e5 }, ask = { lat: 40.165, lon: -83.082, el: 24, craft: 'Talon', aspect: 32 / 9, now };
    const again = added([one], { ...one, el: 23, url: 'b' }), many = Array.from({ length: 40 }, (_, i) => ({ ...one, lat: i, url: `${i}` })).reduce((l, e) => added(l, e).list, []);
    check('one\'s own photograph greets one over the same place in the same light, else ours', pick([one], ask) === one && pick([one], { ...ask, el: 5 }) === null && pick([one], { ...ask, craft: 'Vector' }) === null && pick([one], { ...ask, lat: 40.5 }) === null && pick([{ ...one, aspect: 16 / 9 }], ask) === null && pick([one], { ...ask, aspect: 16 / 9 }) === one);
    check('a newer one takes its place, and they never pile up', again.list.length === 1 && again.list[0].url === 'b' && again.gone.length === 1 && again.gone[0].url === 'a' && many.length === 24 && many[0].url === '39');
    check('last winter\'s snow greets nobody in May', pick([{ ...one, at: now - 140 * 864e5 }], ask) === null && pick([{ ...one, at: undefined }], ask) === null && pick([{ ...one, at: now - 30 * 864e5 }], ask) !== null);

    // The real hook under a small stand-in for React, through a tour that comes back.
    const { default: React } = await import('react'), inner = React.__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE, before = [inner.H, globalThis.window, globalThis.localStorage, globalThis.caches, URL.createObjectURL, URL.revokeObjectURL];
    const P = { A: [40.7, -74.02], B: [48.858, 2.294], C: [35.68, 139.76] }, store = new Map(), photo = (n, no) => ({ id: n, lat: P[n][0], lon: P[n][1], el: 20, climbs: false, craft: 'Talon', aspect: 3.56, at: now, url: `${n}${no}`, blur: `soft ${n}` });
    let list = [photo('A', 1), photo('B', 1)], cells = [], cell = 0, dirty = false, later = [];
    for (const e of list) store.set(e.url, e.url);
    const put = (k, v) => Object.defineProperty(globalThis, k, { value: v, configurable: true, writable: true });
    inner.H = {
      useState(first) { const k = cell++; if (!(k in cells)) cells[k] = typeof first === 'function' ? first() : first; return [cells[k], (v) => { cells[k] = v; dirty = true; }]; },
      useEffect(run, deps) { const k = cell++, was = cells[k]; if (was && deps.every((d, i) => d === was.deps[i])) return; later.push(() => { was?.off?.(); cells[k] = { deps, off: run() }; }); },
    };
    put('localStorage', { getItem: () => JSON.stringify(list), setItem() {} });
    put('caches', { open: async () => ({ match: async (u) => (store.has(u) ? { blob: async () => store.get(u) } : undefined) }) });
    const dead = new Set(); let made = 0;
    URL.createObjectURL = (b) => `${b}#${++made}`; URL.revokeObjectURL = (u) => dead.add(u);
    put('window', { innerWidth: 5120, innerHeight: 1440, __flySunOverride: now, __flyFirstPhoto: { url: 'A1', src: 'A1#0' } });
    const draw = (n, called = n) => { let r, turns = 0; do { dirty = false; cell = 0; r = useOwnStill({ lat: P[n][0], lon: P[n][1] }, 20, 'Talon', called); if (!dirty) later.splice(0).forEach((f) => f()); else later = []; } while (dirty && ++turns < 9); return r; };
    const show = async (n, called) => { const at = draw(n, called); await new Promise((r) => { setTimeout(r, 5); }); const r = draw(n, called); return `${at?.src ? at.src.split('#')[0] : at ? 'soft' : '-'}>${r?.src ? r.src.split('#')[0] : r ? 'soft' : '-'}`; };
    const tour = []; for (const n of ['A', 'B', 'A', 'B', 'C', 'B']) tour.push(await show(n));
    check('the tour comes back to every place, and its photograph hangs there again', tour.join(' ') === 'A1>A1 soft>B1 A1>A1 soft>B1 ->- soft>B1', tour.join(' '));
    cells = []; const anew = [await show('B')]; { const r = added(list, photo('B', 2)); list = r.list; r.gone.forEach((e) => store.delete(e.url)); store.set('B2', 'B2'); }
    anew.push(await show('B')); anew.push(await show('B', 'Paris, France')); for (const n of ['A', 'B', 'A', 'B']) anew.push(await show(n));
    check('a place whose photograph was taken anew meanwhile shows the new one, and changes nothing while one looks', anew.join(' ') === 'soft>B1 B1>B1 B1>B1 A1>A1 soft>B2 A1>A1 soft>B2', anew.join(' '));
    inner.H = before[0]; ['window', 'localStorage', 'caches'].forEach((k, i) => { if (before[i + 1] === undefined) delete globalThis[k]; else put(k, before[i + 1]); }); [URL.createObjectURL, URL.revokeObjectURL] = before.slice(4);
    const dark = patience(30000, false); wall.photo = true; const hangs = patience(30000, false), chosen = patience(30000, true); wall.photo = false;
    check('75 seconds behind a photograph, 30 over a dark ground or when somebody waits', dark === 30000 && hangs === 75000 && chosen === 30000);
  }
  check('the low shot sees a lit side for nearly every sun', turned >= 20, `${turned} of 24`);
  check('an open panel moves the paused aircraft aside', pauseRoom(16 / 9, 1).nx > pauseRoom(16 / 9, 0).nx && pauseRoom(32 / 9, 1).nx > pauseRoom(32 / 9, 0).nx);
}

// The first photograph, up while the HTML is read, is the one the title will show: any hour, any day, any screen.
{
  const vm = await import('node:vm'), { FIRST_PAINT } = await lib('finish/screens/first-paint.js'), { pickTitleSpot, sunElevationDeg } = await lib('title-start.js'), { stillFor } = await lib('stills-manifest.mjs'), { destinationById } = await lib('destinations.js');
  const paint = (now, { store = {}, search = '', w = 5120, h = 1440, falls = false } = {}) => { // falls: the fall to Earth stands there instead of a photograph (FINISH_ARRIVAL)
    const root = { set: {}, setAttribute(k, v) { this.set[k] = v; }, style: { setProperty() {} } }, got = [];
    const window = { __flySunOverride: now, innerWidth: w, innerHeight: h, devicePixelRatio: 1, __flyFinishArrivalOverride: falls ? undefined : { enabled: false } };
    vm.runInNewContext(FIRST_PAINT, { window, location: { search, pathname: '/' }, URLSearchParams, matchMedia: () => ({ matches: false }), localStorage: { getItem: (k) => store[k] ?? null }, document: { documentElement: root }, Image: class { set src(v) { got.push(v); this.onload(); } } });
    return { root, url: got[0], photo: window.__flyFirstPhoto, place: window.__flyFirstPlace };
  };
  /** The own photograph it puts on the screen out of a list, or null. */
  const own = async (now, list, last, aircraft) => {
    const caches = { open: async () => ({ match: async (u) => ({ blob: async () => u }) }) }, window = { __flyFinishArrivalOverride: { enabled: false }, __flySunOverride: now, innerWidth: 5120, innerHeight: 1440, devicePixelRatio: 1, caches };
    const store = { 'fly-last-setup-v1': JSON.stringify(last), 'fly-own-stills-v1': JSON.stringify(list), 'fly-aircraft': aircraft };
    vm.runInNewContext(FIRST_PAINT, { window, caches, URL: { createObjectURL: (b) => b }, location: { search: '', pathname: '/' }, URLSearchParams, matchMedia: () => ({ matches: false }), localStorage: { getItem: (k) => store[k] ?? null }, document: { documentElement: { setAttribute() {}, style: { setProperty() {} } } }, Image: class {} });
    await new Promise((r) => { setImmediate(r); });
    return window.__flyFirstPhoto?.url ?? null;
  };
  let asked = 0, off = 0; const start = Date.parse('2026-12-26T00:00:00Z');
  for (let i = 0; i < 1500; i++) { const now = start + i * 5.87 * 36e5, d = pickTitleSpot({ now }), s = stillFor(d.id, sunElevationDeg(d, now), now), p = paint(now); asked++; if (!s?.avif || !p.url?.startsWith(s.avif[640].replace('-640.avif', '-'))) off++; }
  check('a first visit sees at once the photograph its title opens with', off <= asked * 0.02, `${asked - off} of ${asked}`); // the rest: two places that score alike
  let elsewhere = 0; for (let i = 0; i < 1500; i++) { const now = start + i * 5.87 * 36e5, p = paint(now, { falls: true }); if (p.url || p.place?.id !== pickTitleSpot({ now }).id) elsewhere++; }
  check('the fall to Earth goes to the place the title opens on, and no photograph stands before it', elsewhere <= 30, `${elsewhere} of 1500`);
  check('a link falls to its own place; one to an airport or a journey to the title\'s, where the world loads', paint(start, { falls: true, search: '?fly=rio' }).place?.id === 'rio' && paint(start, { falls: true, search: '?at=46.5,8.1,6000' }).place?.lat === 46.5 && ['?watch=KCMH', '?journey=x'].every((search) => paint(start, { falls: true, search }).place?.id === pickTitleSpot({ now: start }).id) && !paint(start, { falls: true, search: '?captureTitle=1' }).place);
  const saved = (dest, more = {}) => ({ store: { 'fly-last-setup-v1': JSON.stringify({ v: 1, aircraftId: 'fighter', flightMode: 'free', dest, ...more }) } });
  check('who flew over Sydney sees Sydney', /\/sydney-/.test(paint(start, saved({ id: 'sydney', ...destinationById('sydney') })).url) && /\/sydney-/.test(paint(start, saved('sydney')).url));
  check('a place of one\'s own without a photograph stays dark, and so do a runway and a link', [saved({ id: 'poi:home', name: 'Home', lat: 40.1, lon: -83.1 }), saved(null, { flightMode: 'ops' }), { search: '?fly=rio' }].every((o) => !paint(start, o).url));
  {
    // One's own: the first paint takes the same one as the title, or none as the title does.
    const { pick } = await lib('finish/screens/own-still.js'), { sunClimbs } = await lib('stills-manifest.mjs'), { aircraftName } = await lib('player-aircraft.js'), home = { lat: 40.1, lon: -83.1 };
    let state = 7; const chance = () => (state = (state * 16807) % 2147483647) / 2147483647, of = (list) => list[Math.floor(chance() * list.length)];
    let wrong = 0, some = 0, example = '';
    for (let i = 0; i < 600; i++) {
      const now = start + i * 5.87 * 36e5, el = sunElevationDeg(home, now), ship = of(['fighter', 'military', 'concorde']);
      const list = Array.from({ length: 5 }, (_, k) => { const s = of(['fighter', 'military', 'concorde']); return { id: 'poi:home', ...home, el: Math.round((el + 16 * (chance() - 0.5)) * 10) / 10, climbs: chance() < 0.5, craft: aircraftName(s), ship: s, aspect: of([16 / 9, 3.56]), at: now - chance() * 60 * 864e5, url: `p${k}`, blur: '' }; });
      const said = await own(now, list, { v: 1, aircraftId: chance() < 0.5 ? ship : 'glider', flightMode: 'free', dest: { id: 'poi:home', ...home } }, ship);
      const mine = pick(list, { ...home, el, craft: aircraftName(ship), aspect: 5120 / 1440, climbs: sunClimbs(home, now), now })?.url ?? null;
      if (mine) some++; if (said !== mine) { wrong++; example ||= `${new Date(now).toISOString()} first ${said}, title ${mine}`; }
    }
    check('of one\'s own photographs the first paint takes the one the title takes: aircraft, light, morning or evening, season', wrong <= 6 && some > 100, `${wrong} of 600 differ (${some} with a photograph); ${example}`); // the two suns differ by a tenth of a degree
  }
  check('a small screen asks for a small picture', /-1280\.avif$/.test(paint(start, { w: 1280, h: 720 }).url), paint(start, { w: 1280, h: 720 }).url);
}

// The title opens where something can be seen at this hour under this sky.
{
  const { SEEN, lightScore, openingPlace, rankPlaces, skyScore } = await lib('finish/screens/good-view.js');
  const { destinationById } = await lib('destinations.js');
  const lid = { low: 100, mid: 100, high: 100, visM: 900, rainMm: 0.5, code: 61 };
  const fair = { low: 30, mid: 10, high: 20, visM: 30000, rainMm: 0, code: 2 };
  let blind = '';
  for (let h = 0; h < 24; h += 1) {
    const now = Date.UTC(2026, 11, 24, h);
    const [best] = rankPlaces(now, { manhattan: lid, tokyo: lid, 'swiss-alps': lid });
    if (['manhattan', 'tokyo', 'swiss-alps'].includes(best.d.id) || best.score < SEEN) blind = `${h} h: ${best.d.id} ${best.score.toFixed(2)}`;
  }
  check('at every hour the title finds a place that can be seen', !blind, blind);
  const noon = Date.UTC(2026, 5, 1, 17);
  const home = destinationById('manhattan');
  check('it stays with the last flight while that can be seen, and leaves it in rain and fog', openingPlace(home, noon, { manhattan: fair }).id === 'manhattan' && openingPlace(home, noon, { manhattan: lid }).id !== 'manhattan');
  check('a place of the player\'s own is his', openingPlace({ id: 'poi:home', name: 'Home' }, noon, {}).id === 'poi:home');
  check('heaps of cloud are a sight, a lid is not; a canyon at night is black, a city is not', skyScore(fair) > 0.9 && skyScore(lid) < 0.2 && lightScore('grand-canyon', -20) === 0 && lightScore('tokyo', -20) > 0.7 && lightScore('rio', 6) > lightScore('rio', 60));
}

// Settings: every row FLIGHT publishes has a place, and rows for the workshop stay out of the player's list.
{
  const model = read('lib/fly/finish/screens/settings-model.js');
  const { FLIGHT_SETTINGS } = await lib('finish/flight/settings.js');
  const placed = [...model.matchAll(/schema\('(\w+)'\)/g)].map((m) => m[1]);
  const where = Object.fromEntries([...model.split('const PLACED = {')[1].split('}')[0].matchAll(/(\w+): '(\w+)'/g)].map((m) => [m[1], m[2]]));
  check('every flight setting lands in a section', FLIGHT_SETTINGS.every((s) => placed.includes(where[s.id] ?? 'Flying')));
  check('visuals and map style are rows for the review only', /reviewSurfaceOn\(\) \? \[[\s\S]*'visuals'[\s\S]*'style'[\s\S]*\] : \[\]\)/.test(model) && !/Observed|Effective \d/.test(model));
}

// The first words are painted before the engine's own switch is loaded: both must say the same.
{
  const { FIRST_PAINT } = await lib('finish/screens/first-paint.js');
  const shown = (search, tier, coarse) => {
    let on = false;
    vm.runInNewContext(FIRST_PAINT, { URLSearchParams, location: { search, pathname: '/' }, localStorage: { getItem: () => tier }, matchMedia: () => ({ matches: coarse }), document: { documentElement: { setAttribute: () => { on = true; } } } });
    return on;
  };
  check('first paint: on for a desktop', shown('', null, false) && shown('?flags=-FINISH_SKY', 'ultra', false));
  check('first paint: the old one for Low, Medium, phones and the switch', !shown('', 'low', false) && !shown('', 'medium', false) && !shown('', null, true) && !shown('?flags=-FINISH_SCREENS', null, false) && !shown('?flags=A&flags=x,-finish_screens', null, false));
}

// The hall: every aircraft stands beside the words, the launch is one shot of 4.4 s, the doors hide a world that is not there.
{
  const { Matrix4, PerspectiveCamera, Vector3 } = await import('three');
  const { HALL_SHOTS, fitShot, hallCamera, hallFrame, hallSize } = await lib('finish/screens/hall-frame.js');
  const { HallStage } = await lib('finish/screens/hall-stage.js');
  const { aircraftFacts } = await lib('finish/aircraft/manifest.js');
  const { PLAYER_AIRCRAFT } = await lib('player-aircraft.js');
  const { ChaseCamera } = await lib('chase-camera.js');
  const { ChaseRig } = await lib('finish/flight/camera/chase-rig.js');
  const wrong = [];
  for (const { id } of PLAYER_AIRCRAFT) {
    const f = aircraftFacts(id), size = hallSize(id), shot = HALL_SHOTS[size.big ? 'quarterL' : 'quarter'], scale = size.big ? 1 : size.scale;
    const { dist, fov, nx } = fitShot(shot, f, scale, size.room[3]);
    const cam = new PerspectiveCamera(33, 16 / 9, 1, 1000);
    const eye = [shot.eye[0] * dist, 2 + (shot.eye[1] - 2) * dist, shot.eye[2] * dist];
    hallCamera(cam, new Matrix4(), { eye, look: shot.look.map((v) => v * scale), fov, nx });
    cam.updateMatrixWorld();
    const x = [[0, f.clearanceM, -f.lengthM / 2], [0, f.clearanceM, f.lengthM / 2], [f.spanM / 2, f.clearanceM, 0], [-f.spanM / 2, f.clearanceM, 0]].map((p) => new Vector3(...p).project(cam).x);
    // The tail of a 747 may leave a 16:9 screen: the hall is no longer than that.
    if (Math.min(...x) < -0.27 || Math.max(...x) > (f.lengthM > 55 ? 1.6 : 1.02) || eye[2] < size.room[3] || f.spanM > 2 * size.room[0] || f.heightM > size.room[1]) wrong.push(`${id} ${Math.min(...x).toFixed(2)}..${Math.max(...x).toFixed(2)}`);
  }
  check('all thirteen stand clear of the words, inside the picture and fit through the door', !wrong.length, wrong.join(', '));

  const long = [], open = [], cuts = [], skips = [];
  for (const [id, skip] of [...PLAYER_AIRCRAFT.map((a) => [a.id]), ['fighter', true], ['cargo', true]]) {
    const calls = [];
    const camera = new PerspectiveCamera(40, 32 / 9, 2.5, 1000);
    const flight = { pos: new Vector3(4.8e6, 700, -2.6e6), heading: 0 };
    const stage = {};
    const chase = new ChaseRig(new ChaseCamera(true)); // FLIGHT's own, with the state it reads: written once a frame, before the camera's turn
    chase.state = { pos: flight.pos.clone(), k: 1.2 };
    const runtime = { flightState: chase.state, staging: { dest: { headingDeg: 40 }, warped: true, ready: false, since: performance.now() }, origin: { anchor: { x: 4.8e6 + 300, z: -2.6e6 } }, titleCam: { handOver: (a) => { calls.push('hand'); chase.seedFrom(camera, a); } } };
    const { origin } = runtime;
    const hall = new HallStage(runtime, stage);
    const absolute = (sign) => { camera.position.x += sign * origin.anchor.x; camera.position.z += sign * origin.anchor.z; };
    const run = (sec, dt = 1 / 60) => { for (let t = 0; t < sec - 1e-9; t += dt) { chase.state.pos.copy(flight.pos); absolute(1); hall.update(dt, flight, camera, 1.2); absolute(-1); camera.updateMatrixWorld(); } }; // as FlyScene does
    run(1 / 60);
    const first = id === 'fighter' && !skip;
    if (first) check('the picture is dark before the camera moves into the hall', !hall.entered && stage.dip > 0);
    run(1);
    hall.show(id);
    run(2);
    if (first) check('the doors stay shut on a world that is not there', stage.doorFront === 0 && stage.dip === 0);
    runtime.staging.ready = true;
    run(1);
    if (first) check('and open on one that is', stage.doorFront === 1 && stage.doorRear === 1);
    const before = new Matrix4().copy(stage.frame);
    const eye = new Vector3();
    let n = 0, turned = 0, frame = before, dark = 0;
    hall.launch(() => { // the store leaves the hall at once, the start may stand higher, and the origin moves with the camera counted from it
      calls.push('go');
      hall.reset();
      flight.pos.y += 9;
      camera.position.x += origin.anchor.x - 4.8e6;
      camera.position.z += origin.anchor.z + 2.6e6;
      origin.anchor = { x: 4.8e6, z: -2.6e6 };
    });
    const round = () => camera.position.clone().add(new Vector3(origin.anchor.x, 0, origin.anchor.z)).sub(flight.pos); // the camera, from the aircraft
    while (!calls.length && n < 600) {
      eye.copy(round());
      run(1 / 60);
      n++;
      if (skip && n === 12) hall.launch();
      if (skip && !calls.length && hall.view === 'rear') dark = stage.dip;
      if (hall.turned && !turned && !skip) { turned = n; if (hall.doorsInSight(camera)) open.push(id); }
      if (turned && n === turned + 1) frame = new Matrix4().copy(stage.frame);
    }
    if (skip) { if (n > 26 || dark < 0.9 || new Vector3(0, 0, 1).transformDirection(before).dot(eye) > -4) skips.push(`${id} ${n} frames, dark ${dark}, eye ${eye.toArray().map(Math.round)}`); }
    else if (n / 60 > (hallSize(id).big ? 5 : 4.5)) long.push(`${id} ${(n / 60).toFixed(2)} s`);
    const { off } = chase.from; // true metres from the aircraft: where FLIGHT's rig sets out
    const start = new Vector3(eye.x / 1.2, eye.y, eye.z / 1.2);
    if (off.distanceTo(start) > 0.5 || round().distanceTo(eye) > 0.5 || calls.join() !== 'go,hand') cuts.push(`${id} ${off.distanceTo(start).toFixed(1)} ${round().distanceTo(eye).toFixed(1)}`);
    if (first) check('the hall turns half round', Math.abs(new Vector3(0, 0, 1).transformDirection(before).dot(new Vector3(0, 0, 1).transformDirection(frame)) + 1) < 1e-6);
  }
  check('press to control in 4.5 s, in 5 out of the large hall', !long.length, long.join(', '));
  check('a skip goes behind the dark and comes out behind the tail', !skips.length, skips.join(', '));
  check('the hall turns while no door is in the picture', !open.length, open.join(', '));
  check('the last picture of the hall is the first of the flight', !cuts.length, cuts.join(', '));
  // Another aircraft and another place in the same dark moment: one of the two was thrown away, the doors stayed shut and the launch waited for them for ever (the walk through n91, 26 December).
  const lost = [];
  for (const order of [['aircraft', 'place'], ['place', 'aircraft']]) {
    const stage = {}, camera = new PerspectiveCamera(40, 32 / 9, 2.5, 1000), here = { pos: new Vector3(4.8e6, 700, -2.6e6), heading: 0 }, came = [];
    const hall = new HallStage({ staging: null, origin: { anchor: { x: 4.8e6, z: -2.6e6 } }, titleCam: { handOver() {} } }, stage), run = (sec) => { for (let t = 0; t < sec; t += 1 / 60) hall.update(1 / 60, here, camera, 1.2); };
    run(1); hall.show('fighter'); run(2); hall.close(); run(2);
    const does = { aircraft: () => { came.push('aircraft'); hall.show('military'); }, place: () => { came.push('place'); hall.shut = false; } };
    for (const what of order) hall.blink(does[what], what);
    run(2); hall.launch(() => came.push('go')); run(8);
    if (came.length !== 3 || !came.includes('go')) lost.push(`${order.join(' then ')}: only ${came.join(', ')}`);
  }
  check('two changes in one dark moment both happen, and the launch goes', !lost.length, lost.join('; '));
  const flight = { pos: new Vector3(0, 700, 0) };
  const g = hallFrame(new Matrix4(), flight.pos, 0, 1.2, 2);
  check('the floor lies under the wheels at any latitude', Math.abs(new Vector3(0, 2, 0).applyMatrix4(g).y - 700) < 1e-9);
}

// The flame behind the exhibit, called as HallFire.jsx calls it: one number that is none turned the aircraft black.
{
  const { Matrix4 } = await import('three');
  const { HallFlame } = await lib('finish/screens/hall-flame.js');
  const { PLAYER_AIRCRAFT } = await lib('player-aircraft.js');
  const wrong = [];
  let burning = 0;
  for (const { id } of PLAYER_AIRCRAFT) {
    const flame = HallFlame.of(id);
    if (!flame) continue;
    const got = [];
    const hero = { u: { uHeat: { value: { setRGB: (...v) => got.push(...v) } } }, setFire: (lit) => got.push(lit) };
    const runtime = { stage: { spool: 1, reheat: 1 }, cinemaEnvironment: { night: 0, exposure: 1 }, sky: { light: { sun: [9, 7, 5], moon: [0, 0, 0], sky: [1, 1, 2], sunDir: [0, 0.12, 1], moonDir: [0, -1, 0] } } };
    for (let i = 0; i < 90; i++) flame.update(runtime, { matrixWorld: new Matrix4() }, { position: { y: 700 } }, hero, 1 / 60);
    const { fire } = flame;
    for (const u of [fire.u, fire.h]) for (const { value: v } of Object.values(u)) got.push(...(typeof v === 'number' ? [v] : v?.isVector2 ? v.toArray() : []));
    if (!got.every(Number.isFinite) || fire.level !== (fire.burner ? 1 : 0)) wrong.push(`${id} level ${fire.level}`);
    if (fire.burner && fire.flame.visible) burning++;
    flame.hide();
    if (fire.flame.visible || fire.haze.visible) wrong.push(`${id} stays`);
  }
  check(`the flame in the hall burns in numbers (${burning} with a burner)`, burning > 2 && !wrong.length, wrong.join(', '));
}

// The curtain of a long way: a picture for as long as the world needs, and a way out of it without a cut.
{
  const { PassageView } = await lib('finish/screens/passage.js');
  /** Flies the way with a world that stands after `world` s and pictures of zoom z that arrive at pictures(t). */
  const fly = ({ world, pictures = () => 11, from = { lat: 40, lon: -82.9 }, to = { lat: 40.7, lon: -74 } }) => {
    const log = [], view = new PassageView({ domElement: { clientWidth: 5120, clientHeight: 1440 } });
    let t = 0, last = null;
    Object.defineProperty(view, 'ready', { value: true });
    view.globe = {
      tiles: { get stands() { return pictures(t); } }, wake() {}, sleep() {}, route() {}, u: { uRoute: { value: { z: 0 } } },
      reach: () => (156543e0 * 0.76 / 2 ** pictures(t)) / 3 / (2 * Math.tan(0.332) / 1440), aim(v) { last = v; }, draw(dt, ms, o) { log.push({ t, ...last, alpha: o.alpha }); },
    };
    if (from) view.last = from;
    const way = { key: 1, ...to, headingRad: 0.5, leaving: false };
    for (let shown = true; shown && t < world + 5; t += 1 / 60) { way.leaving = t > world; shown = view.frame(1 / 60, way, null, 5120, 1440, 1766609700000); }
    return { log, end: t };
  };
  for (const world of [5, 20, 90]) {
    const { log, end } = fly({ world }), held = log.filter((f) => f.t < world), lowest = Math.min(...held.map((f) => f.heightM)), late = held.filter((f) => f.t > 12);
    check(`a world that needs ${world} s: never nearer than the coast can be read`, lowest > 148e3 && lowest < 900e3, `${Math.round(lowest / 1e3)} km`);
    if (late.length) check(`and the eye goes on round the place`, late.every((f, i) => !i || (f.turn > late[i - 1].turn && f.turn - late[i - 1].turn < 0.0004)));
    const out = log.filter((f) => f.t >= world), step = Math.max(...out.map((f, i) => Math.abs(f.alpha - (out[i - 1]?.alpha ?? 1))));
    check('it gives way in a second, without a cut', end - world > 0.95 && end - world < 1.3 && step < 0.04 && out.at(-1).alpha < 0.02, `${(end - world).toFixed(2)} s, step ${step.toFixed(3)}`);
  }
  const stuck = fly({ world: 60, pictures: () => 0 }).log.filter((f) => f.t < 60 && f.t > 6);
  check('without pictures it stays where the coasts from on board will do', Math.min(...stuck.map((f) => f.heightM)) > 3e6);
  const slow = fly({ world: 40, pictures: (t) => (t < 9 ? 3 : t < 18 ? 8 : 10) }).log.filter((f) => f.t < 40);
  const at = (t) => slow.find((f) => f.t >= t).heightM, jump = Math.max(...slow.map((f, i) => Math.abs(Math.log(f.heightM / (slow[i - 1]?.heightM ?? f.heightM)))));
  check('it comes no nearer than the pictures that are there, and falls on when better ones come', at(8) > 3e6 && at(17) > 280e3 && at(39) < 160e3 && jump < 0.09, [at(8), at(17), at(39)].map((v) => Math.round(v / 1e3)).join(' ') + ` ${jump.toFixed(3)}`);
}

// The Earth from on board: every coast closed, so that land can be filled.
{
  const { joinCoasts } = await import('../../art/finish/screens/earth-base.js');
  const file = readFileSync(path.join(ROOT, 'public/atlas/coastlines.bin')), buf = file.buffer.slice(file.byteOffset, file.byteOffset + file.length);
  const n = new Uint32Array(buf, 0, 1)[0], lines = [];
  let off = 4 + n * 4;
  for (const c of new Uint32Array(buf, 4, n)) { lines.push(new Float32Array(buf, off, c * 2)); off += c * 8; }
  const open = joinCoasts(lines).filter((l) => Math.hypot(l[0] - l.at(-2), l[1] - l.at(-1)) > 0.2 && Math.abs(l[0]) < 179 && Math.abs(l.at(-2)) < 179);
  check('coasts that come in pieces are one line, but for two scraps', open.length <= 2, open.map((l) => [l.length / 2, l[0].toFixed(0), l[1].toFixed(0)].join('/')).join(' '));
}

// What waits at a place: short, plain, and nothing about loading.
{
  const { clockAt, skyWords, sunWords, lightWord } = await lib('finish/screens/there.js');
  const ny = { lat: 40.7, lon: -74, tz: -5 }, t = Date.parse('2026-12-24T21:05:00Z');
  check('the hour and the sun of a place', clockAt(ny, t) === '16:05' && sunWords(ny, t) === 'the sun goes down in 29 minutes' && lightWord(ny, t) === 'Golden hour' && sunWords(ny, t + 4 * 36e5) === 'it is night', [clockAt(ny, t), sunWords(ny, t), lightWord(ny, t), sunWords(ny, t + 4 * 36e5)].join(' | '));
  check('and its sky', skyWords({ found: true, cloudCoverPct: 60, tempC: -3.2, windMps: 8, precip: 'none', visM: 16000 }) === 'Broken cloud, \u22123 degrees, 16 knots of wind' && skyWords({ found: false }) === null && skyWords({ found: true, precip: 'snow', tempC: -1 }) === 'Snow, \u22121 degrees');
}

// A run on the flight view.
{
  const { runClock, splitWords } = await lib('finish/screens/hud-run.js');
  check('the clock of a run', runClock(83420) === '1:23.4' && runClock(83420, true) === '1:23.42' && runClock(9990) === '0:09.9' && splitWords(-340) === '\u22120.34' && splitWords(120) === '+0.12');
}

// The map: places, ways between them, and the point under the hand.
{
  const { hop, kmBetween, mapPlaces, startOf } = await lib('finish/screens/map-places.js');
  const all = mapPlaces(), by = (name) => all.find((p) => p.name === name && p.dest) ?? all.find((p) => p.name === name), stops = all.filter((p) => p.rank === 0);
  check('the map knows every featured place and a start for each', stops.length > 8 && stops.every((p) => startOf(p)?.altM > 0));
  check('New York to Tokyo is 10,850 km', Math.abs(kmBetween(by('Manhattan'), by('Tokyo')) - 10850) < 60, kmBetween(by('Manhattan'), by('Tokyo')).toFixed(0));
  let at = by('Tokyo');
  const round = stops.map(() => (at = hop(at, stops, 1)).key);
  check('arrow by arrow one comes round the Earth', new Set(round).size > stops.length * 0.7, [...new Set(round)].length);
  const { Globe, besideWords } = await lib('finish/screens/globe.js');
  globalThis.document ??= { createElement: () => ({ getContext: () => null }) };
  globalThis.fetch = async () => ({ ok: false, status: 404 }); // no server here, and nobody to ask again
  const globe = new Globe({ initTexture() {}, getPixelRatio: () => 1 }, 3.5), off = [];
  for (const [w, h] of [[5120, 1440], [2560, 1440]]) for (const heightM of [9e4, 6e5, 6.5e6]) {
    globe.aim({ lat: 33, lon: -112, heightM, tilt: heightM < 1e6 ? 0.8 : 0, fovDeg: 38, nx: 1.15 }, w, h);
    const { x, y } = globe.project(33.4, -111.6, {}), g = globe.under(x, y);
    off.push(Math.hypot(g[0] - 33.4, g[1] + 111.6));
  }
  check('what the hand holds is what is drawn there', Math.max(...off) < 1e-6, Math.max(...off).toExponential(1));
  check('the words of the map stand on the dark side on both shapes of screen', besideWords(5120, 1440)[2] > 0.4 && besideWords(2560, 1440)[1] === 0);
  globe.dispose();
}

// Photo mode: dials with ends, a frame of true proportion, and a still that shows what the frame showed.
{
  const { DIALS, START, frameOf, turn } = await lib('finish/screens/photo.js');
  const click = (set, id, dir, n) => { for (let i = 0; i < n; i++) set = turn(set, id, dir); return set; };
  check('a lens has a longest end, the hours go round', click(START, 'lens', 1, 40).lens === 300 && click({ ...START, hour: 95 }, 'hour', 1, 1).hour === 0);
  check('every step of every dial has its words', DIALS.every((d) => d.steps.every((v) => typeof d.text(v) === 'string' && d.text(v) && !/NaN|undefined/.test(d.text(v)))));
  const wide = frameOf({ ...START, frame: '3:2' }, 5120, 1440), tall = frameOf({ ...START, frame: 'Wide' }, 1920, 1080);
  check('a frame keeps its shape inside the screen', wide.height === 1440 && Math.abs(wide.width - 2160) < 1 && tall.width === 1920 && Math.abs(tall.height - 803) < 1);
}

// The journal: one row a place, one a type, and all that can be earned.
{
  const { marksOf, placesOf, typesOf } = await lib('finish/screens/journal.js');
  const p = (name, lat, lon, at) => ({ id: name, name, lat, lon, at });
  const rows = placesOf({ places: [p('Hoboken', 40.744, -74.03, 5), p('Hoboken', 40.75, -74.03, 3), p('Tokyo Skytree', 35.7, 139.8, 9)], landings: [p('Ohio State University Airport', 40.08, -83.07, 7)] }, {});
  check('a place stands in the journal once, the newest first', rows.map((r) => r.name).join() === 'Tokyo Skytree,Ohio State University Airport,Hoboken' && rows[1].note === 'landed', rows.map((r) => r.name).join());
  const spot = (type, rarity) => ({ hex: type, type, rarity, timestamp: 1 });
  const types = typesOf([spot('A320', 10), spot('B29', 96), spot('A320', 12)]);
  check('aircraft by type, the rarest first', types.length === 2 && types[0].key === 'B29' && types[1].count === 2);
  check('a mark that is earned comes before all others', marksOf([{ id: 'spotter_10', earnedAt: 5 }])[0].id === 'spotter_10');
}

// The title's opening picture: the hour nearest to the one it is, and the widths a screen can choose from.
{
  const { STILLS, sizesOf, srcSetOf, stillFor } = await lib('stills-manifest.mjs');
  const files = Object.keys(STILLS).flatMap((id) => [90, 20, 3, -30].map((el) => stillFor(id, el))).flatMap((x) => [...Object.values(x.src), ...Object.values(x.avif ?? {})]);
  check('every place has a picture for every hour, and the files are there', files.length > 80 && files.every((f) => { try { return readFileSync(path.join(ROOT, 'public', f)).length > 0; } catch { return false; } }));
  check('and a screen can choose among them', /640w.*1920w/.test(srcSetOf(stillFor('manhattan', 30).avif)) && /vw/.test(sizesOf(stillFor('manhattan', 30))));
}

// Addresses the harness fleet uses.
{
  const dir = 'components/fly/finish/screens/';
  const all = readdirSync(path.join(ROOT, dir)).filter((f) => f.endsWith('.jsx')).map((f) => read(dir + f)).join('\n') + read('lib/fly/finish/screens/settings-model.js') + read('components/fly/hud/CinemaTitle.jsx') + read('lib/fly/title-tour.js') + read('components/title/TitleShell.jsx');
  const ids = ['boot-screen', 'boot-caption', 'title-screen', 'title-explore', 'title-takeoff-landing', 'title-settings', 'title-continue', 'title-logbook', 'title-credits', 'title-attribution', 'title-fly-here', 'title-tour-next', 'title-tour-prev', 'title-spot', 'title-adventures', 'title-hide-ui', 'title-change-aircraft', 'watch-airport',
    'flight-stats-strip', 'hud-poi', 'hud-quality-tier', 'hud-cluster', 'settings-sheet', 'settings-close', 'settings-visuals', 'settings-quality', 'pause-hangar', 'pause-logbook', 'pause-copy-link', 'pause-exit-title', 'pause-stakes', 'pause-collisions',
    'hangar-fly', 'hangar-back', 'hangar-customize', 'hangar-dest-selected', 'hangar-dest-search', 'hangar-stage-status', 'hangar-inspect', 'scenic-picker'];
  const missing = ids.filter((id) => !all.includes(`'${id}'`) && !all.includes(`"${id}"`));
  check(`${ids.length} test ids are in the new views`, !missing.length, missing.join(' '));
  const css = readdirSync(path.join(ROOT, dir)).filter((f) => f.endsWith('.css')).map((f) => read(dir + f)).join('\n');
  check('no blur over the live canvas', !/backdrop-filter/.test(css));
}
process.exitCode = bad ? 1 : 0;
