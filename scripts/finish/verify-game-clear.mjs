/** FINISH_GAME: no line runs into what LANDMARKS built. The bot's hull is swept along every course against the solid parts the game's own contact check uses: the widest and the fastest of a line, with --full every aircraft. */
import { readFileSync, readdirSync } from 'node:fs';
import { imp } from './fixtures/flight-stage.mjs';

const { BufferAttribute, BufferGeometry, Matrix4, Vector3 } = await import('three');
const { buildingHit, placedBuilding } = await imp('building-contact.js');
const { openPlace, readFloats, readWords } = await imp('finish/landmarks/file.js');
const { SITES } = await imp('finish/landmarks/sites.js');
const { toScene } = await imp('finish/game/line.js');
const { courseFor, unpackCourse } = await imp('finish/game/course.js');
const { flyLineNow } = await imp('finish/game/bot.js');
const { LINES } = await imp('finish/game/catalog.js');
const { AIRFRAMES } = await imp('finish/flight/airframes.js');

const DIR = new URL('../../public/finish/landmarks/', import.meta.url);
globalThis.fetch = async (name) => new Response(readFileSync(new URL(name, DIR)));
const solids = [];
for (const name of readdirSync(DIR).filter((f) => f.endsWith('.bin'))) {
  const place = await openPlace(name);
  for (const mark of place.landmarks) {
    const site = SITES.find((s) => s.id === mark.id);
    if (!site) continue;
    const at = toScene(site.lat, site.lon);
    const k = 1 / Math.cos((site.lat * Math.PI) / 180);
    const matrix = new Matrix4().makeScale(k, 1, k).setPosition(at.x, 0, at.z);
    for (const s of mark.solids) {
      const g = new BufferGeometry();
      g.setAttribute('position', new BufferAttribute(readFloats(place, mark, s.v), 3));
      g.setIndex(new BufferAttribute(readWords(place, mark, s.i), 1));
      solids.push(Object.assign(placedBuilding(g, matrix, 0, 0), { name: `${site.id} ${s.name}` }));
    }
  }
}

const FULL = process.argv.includes('--full');
let bad = solids.length ? 0 : 1;
const five = () => Array.from({ length: 5 }, () => new Vector3());
for (const { id, name, craft } of LINES) {
  const course = unpackCourse(JSON.parse(readFileSync(new URL(`../../lib/fly/finish/game/courses/${id}.json`, import.meta.url))));
  const { frame } = course;
  const { x: midX, z: midZ } = toScene(...course.origin);
  if (!solids.some((o) => Math.hypot(o.x - midX, o.z - midZ) < 25000)) continue; // nothing of theirs stands there
  const hits = new Set();
  let nearest = Infinity; // m of air above the aircraft where something spans the line
  const flown = FULL ? craft : [craft[0], craft.at(-1)];
  for (const ac of flown) {
    const F = AIRFRAMES[ac];
    const hull = [[0, 0, 0], [F.b / 2, 0, 0], [-F.b / 2, 0, 0], [0, 0, -9], [0, 0, 9]]; // middle, wingtips, nose, tail
    const was = five();
    const now = five();
    let started = false;
    flyLineNow(course.line, courseFor(course, ac).gates, F, { watch: ({ pos, q }, s) => {
      now.forEach((p, i) => { p.set(...hull[i]).applyQuaternion(q); p.set(frame.x + (pos.x + p.x) * frame.k, pos.y + p.y, frame.z + (pos.z + p.z) * frame.k); });
      if (started) for (const solid of solids) {
        if (Math.hypot(solid.x - now[0].x, solid.z - now[0].z) > solid.r + 60) continue;
        if (now.some((p, i) => buildingHit(was[i], p, solid) <= 1)) hits.add(`${ac}: ${solid.name} at ${s.toFixed(0)} m`);
        nearest = Math.min(nearest, 80 * buildingHit(now[0], new Vector3(now[0].x, now[0].y + 80, now[0].z), solid));
      }
      now.forEach((p, i) => was[i].copy(p));
      started = true;
    } });
  }
  if (hits.size) bad++;
  console.log(`${hits.size ? 'FAIL' : 'PASS'}  ${name} is clear of ${solids.length} solid parts in ${flown.length} aircraft${nearest < 80 ? `, ${nearest.toFixed(0)} m under the lowest deck` : ''}${hits.size ? `: ${[...hits].slice(0, 5).join('; ')}` : ''}`);
}
{
  // HOMES' houses once stood, for the contact check, on the highest point of their whole terrain tile: 380 m of air over every cabin below El Capitan, and a run lost to it.
  const src = readFileSync(new URL('../../components/fly/finish/homes/HomesLayer.jsx', import.meta.url), 'utf8');
  const own = /const heightAt = \(x, z\) => (?:\{ const h = )?runtime\.engine\?\.getElevationAt\(/.test(src) && /engine\.collect\(columns, x, z, radius, bottom, heightAt\)/.test(src);
  if (!own) bad++;
  console.log(`${own ? 'PASS' : 'FAIL'}  a house is as tall as it is: its ground is asked for at its own place, not over a whole tile`);
}
console.log(bad ? `${bad} FAILED` : 'all passed');
process.exit(bad ? 1 : 0);
