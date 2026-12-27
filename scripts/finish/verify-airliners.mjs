/** The twelve airliners one flies: node scripts/finish/verify-airliners.mjs. Walks over every list of the game that knows an aircraft and says what an id lacks. */
import { existsSync, readFileSync } from 'node:fs';
import { register } from 'node:module';
register('../_node-resolve.mjs', import.meta.url);
const lib = (f) => import(`../../lib/fly/${f}`), root = new URL('../../', import.meta.url), has = (p) => existsSync(new URL(p, root));
const { AIRLINERS, AIRLINER_IDS } = await lib('finish/aircraft/airliners.js');
let bad = 0; const check = (what, ok, more = '') => { if (!ok) bad++; if (!ok || process.argv.includes('-v')) console.log(ok ? 'ok  ' : 'FAIL', what, more); };
const facts = (await lib('finish/aircraft/facts.js')).default, { heroSlug, lampGlass, heroGear } = await lib('finish/aircraft/models.js'), { PLAYER_AIRCRAFT, resolveAircraft } = await lib('player-aircraft.js'), { normalizeSetup } = await lib('flight-plan.js'), { parseDeepLink } = await lib('deep-link.mjs');
const offered = PLAYER_AIRCRAFT.some((a) => a.id === 'a320'); // not in node, on phones, in Medium and Low
const shapes = JSON.parse(readFileSync(new URL('public/finish/screens/silhouettes.json', root))), lists = {
  'the outlines (silhouettes.json)': shapes, 'the presentation (fleet-aircraft.mjs)': (await lib('fleet-aircraft.mjs')).FLEET_PRESENTATION, 'the paints (aircraft-liveries.mjs)': (await lib('aircraft-liveries.mjs')).PRESET_LIVERIES,
  'the flight model (airframes.js)': (await lib('finish/flight/airframes.js')).AIRFRAMES, 'the handling (flight-character.js)': (await lib('flight-character.js')).HANDLING, 'the seat (pilot-seat.js)': (await lib('pilot-seat.js')).PILOT_EYES,
  'the cabins (seats.js)': (await lib('finish/cockpit/seats.js')).MODELLED, 'the wheels and wings (effects/airframe.js)': new Set((await lib('finish/effects/airframe.js')).AERO_IDS), 'the backup (adventure-geometry.mjs)': new Set((await lib('adventure-geometry.mjs')).ADVENTURE_AIRCRAFT_IDS),
};
const { operationsProfile } = await lib('operations-profiles.js'), { flightRecording } = await lib('fleet-recordings.js'), { fleetGroups } = await lib('finish/screens/fleet-order.js'), { DESIGNS } = await lib('finish/aircraft/near/designs.js'), hulls = readFileSync(new URL('lib/fly/finish/physics/hulls.js', root), 'utf8'), { MODELLED } = await lib('finish/cockpit/seats.js');
for (const id of AIRLINER_IDS) {
  const r = AIRLINERS[id], f = facts[id], model = has(`public/finish/aircraft/${id}/${id}.json`) && JSON.parse(readFileSync(new URL(`public/finish/aircraft/${id}/${id}.json`, root)));
  for (const [name, list] of Object.entries(lists)) check(`${id} in ${name}`, list instanceof Set ? list.has(id) : !!list[id]);
  check(`${id}: net, shape for the painter, design`, has(`public/finish/aircraft/${id}/${id}.glb`) && !!model?.coat?.body && !!DESIGNS[r.design]);
  check(`${id}: five ends for the cameras`, facts[id].outline.length === 5, `${facts[id].outline.length}: a sixth stopped every picture of the chase view`);
  check(`${id}: no more moving parts and inks than the shader holds`, model.parts.length <= 64 && model.palette.length <= 48, `${model.parts.length} parts`);
  const drives = new Set(model.parts.map((p) => p.drive)); check(`${id}: everything moves`, ['aileron-left', 'aileron-right', 'elevator', 'rudder', 'flap', 'spoiler-left', 'spoiler-right', 'gear', 'wheel', 'steer', 'oleo-nose', 'reverse', 'fan', 'door', 'look'].every((d) => drives.has(d)), [...drives].join());
  check(`${id}: wheels, lamps, two engines`, heroGear(id)?.gearPoints.length === 3 && lampGlass(id)?.[0].every(Number.isFinite) && f.engines.length === 2 && heroSlug(id) === id);
  check(`${id}: a voice that is in the game`, has(`public${flightRecording(id).url}`)); check(`${id}: a hull to touch with (physics/hulls.js)`, new RegExp(`['"\\s]${id}['"]?:`).test(hulls)); check(`${id}: a cabin`, has(`public/finish/cockpit/${MODELLED[id]}.bin`)); check(`${id}: a picture for its boarding pass`, has(`public/boarding/${id}.webp`));
  const p = operationsProfile(id), a = resolveAircraft(id); check(`${id}: approach near the published one`, Math.abs(p.approach - r.app) < 8, `${p.approach} m/s`);
  const here = offered ? id : 'airliner', flight = normalizeSetup({ flightMode: 'free', aircraftId: id, dest: 'grand-canyon' })?.aircraftId, link = parseDeepLink(`?fly=grand-canyon&aircraft=${id}`); check(`${id}: a saved flight and a shared link open`, flight === here && link?.aircraftId === here, `${flight}, ${JSON.stringify(link)}`);
  check(offered ? `${id}: stands in the hangar` : `${id}: a saved choice falls back where the new models are not drawn`, a.id === (offered ? id : 'airliner'), a.id);
}
const all = [...PLAYER_AIRCRAFT.filter((a) => !AIRLINERS[a.id]), ...AIRLINER_IDS.map((id) => ({ id }))], shown = fleetGroups(all).flatMap((g) => g.list.map((a) => a.id)); check('every aircraft stands once in the line of shapes', shown.length === all.length && new Set(shown).size === shown.length, String(shown.length));
console.log(bad ? `${bad} missing` : `airliners: all twelve are in every list (${AIRLINER_IDS.length} x ${Object.keys(lists).length + 9})`); process.exit(bad ? 1 : 0);
