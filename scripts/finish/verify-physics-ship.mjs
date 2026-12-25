/** The ship as the game has it: into the wind, there only where it belongs, and nothing in the way of who lands or starts. */
import { existsSync, readFileSync, statSync } from 'node:fs';
import { Vector3 } from 'three';
import { D, check, imp } from './_physics-world.mjs';

const { course, createWaters, seaOf } = await imp('finish/physics/ship/waters.js');
const { WATERS, nearestWater, placeOf } = await imp('finish/physics/ship/places.js');
const { shipSolid } = await imp('finish/physics/ship/solid.js');
const { CARRIER, Deck } = await imp('finish/physics/deck.js');
const { SHIP_FILE } = await imp('finish/physics/ship/name.js');
const { buildingHit } = await imp('building-contact.js');

{
  let across = 0;
  let least = 99;
  for (let u = 2; u <= 20; u += 3) for (let a = 0; a < 360; a += 20) {
    const [x, z] = [u * Math.sin(a / D), u * Math.cos(a / D)];
    const { heading, speed } = course(x, z);
    const way = heading - CARRIER.strip.turn;
    const [rx, rz] = [x - Math.sin(heading) * speed, z + Math.cos(heading) * speed];
    across = Math.max(across, Math.abs(rx * Math.cos(way) + rz * Math.sin(way)));
    least = Math.min(least, -(rx * Math.sin(way) - rz * Math.cos(way)));
  }
  check('in any wind the ship finds a course on which it blows down the landing strip: under .5 m/s across, 11 m/s or more against', across < 0.5 && least > 11, `${across.toFixed(2)} across, ${least.toFixed(1)} against`);
}
{
  const runtime = { sky: { windX: 6, windZ: 3 } };
  const waters = createWaters(runtime);
  const bad = [];
  for (const w of WATERS) {
    const [x, z] = placeOf(w);
    runtime.worldLoading = false;
    waters.update(2, { x: x + 9e4, z });
    if (runtime.deck) bad.push(`${w.id}: still there 70 km off`);
    waters.update(2, { x: x + 2e4, z });
    const { deck } = runtime;
    if (deck?.water !== w) { bad.push(`${w.id}: not there`); continue; }
    const start = nearestWater(deck.pos).metres;
    // Somebody sits on her for two hours.
    for (let t = 0; t < 7200; t++) { deck.update(t); waters.update(2, deck.pos, () => true); if (nearestWater(deck.pos).metres > w.clear) { bad.push(`${w.id}: sails out of its water`); break; } }
    // Then he jumps to her place: she has to be there again.
    runtime.worldLoading = true;
    waters.update(2, { x, z }, () => false);
    if (start > 1000 || runtime.deck === deck || nearestWater(runtime.deck.pos).metres > 1000) bad.push(`${w.id}: ${Math.round(nearestWater(runtime.deck.pos).metres)} m from its place after a jump`);
    const s = seaOf(20);
    if (s.heave > 2 || s.pitch * D > 1.5) bad.push('the sea is rougher than the landings are proven for');
  }
  check('one ship, only near its five waters; it stays in them, and after a jump it is within a kilometre of its place', !bad.length, bad.join('; '));
}
{
  const deck = new Deck({ x: -9.1e6, z: -4.9e6, heading: 0.6, heave: 1, pitch: 0.7 / D, roll: 1 / D });
  const runtime = { deck };
  const collect = shipSolid(runtime);
  const place = (x, y, z) => new Vector3(x, y, z).applyQuaternion(deck.q).multiply(new Vector3(deck.k, 1, deck.k)).add(deck.pos);
  const free = (a, b) => { const columns = []; const [p, q] = [place(...a), place(...b)]; collect(columns, (p.x + q.x) / 2, (p.z + q.z) / 2, p.distanceTo(q), -99); return columns.filter((c) => buildingHit(p, q, c) <= 1).map((c) => c.part); };
  const line = (l, d, off, y) => [l.x - d * Math.sin(l.turn) + off * Math.cos(l.turn), y, l.z - d * Math.cos(l.turn) - off * Math.sin(l.turn)];
  const hit = new Set();
  for (const off of [-9, -4.5, 0, 4.5, 9]) for (const y of [0.4, 2, 5]) for (const p of free(line(CARRIER.strip, -4, off, y), line(CARRIER.strip, 300, off, y))) hit.add(`strip: ${p}`);
  for (const [i, cat] of CARRIER.cats.entries()) for (const off of [-8, -4, 0, 4, 8]) for (const y of [0.6, 2.5]) for (const p of free(line(cat, -16, off, y), line(cat, 160, off, y))) hit.add(`catapult ${i + 1}: ${p}`);
  check('nothing stands in the way along the strip and the two catapults, a wing and a half wide', !hit.size, [...hit].join('; '));
  check('the island and the side of the hull are there to be hit, the open deck is not', free([10, 8, 30], [45, 8, 30]).includes('island') && free([-80, -8, 0], [0, -8, 0]).includes('hull') && !free([-20, 1, 60], [-10, 1, -20]).length);
}
{
  const file = `public${SHIP_FILE}`;
  const there = existsSync(file);
  check('its file is where its name says, under a megabyte', there && statSync(file).size < 1e6 && readFileSync('lib/fly/finish/physics/ship/name.js', 'utf8').includes(SHIP_FILE), file);
}
