/** Eyes closed, by sound and shake alone, one knows at whose door one stands (lib/fly/finish/foot/exit/shake.js, noise.js): every way out has an air, a beat and a trembling of its own; the horizon stays readable; whoever wants no motion is given none; and all of it is small. */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { TYPES, check, imp } from './_physics-world.mjs';

const { TABLE } = await imp('finish/foot/exit/table.js'), { SHAKE, createShake } = await imp('finish/foot/exit/shake.js'), { AIR, airOf } = await imp('finish/foot/exit/noise.js'), { actOf } = await imp('finish/foot/exit/acts.js'), noise = readFileSync(new URL('../../lib/fly/finish/foot/exit/noise.js', import.meta.url), 'utf8');
const DEG = 180 / Math.PI, HZ = 240, SEC = 12, dir = new URL('../../public/finish/foot/exits/', import.meta.url);

/** What a head does there for some seconds: { rms, most } degrees, and the share of it at each rhythm. */
function feels(id, o = {}) {
  const s = createShake(), row = TABLE[id], a = []; let most = 0;
  for (let i = 0; i < HZ * SEC; i++) { const f = s.step(1 / HZ, row, { open: 1, wind: 1, air: 0.1, ...o }); a.push(f.pitch * DEG); most = Math.max(most, Math.hypot(f.pitch, f.yaw, f.roll) * DEG); }
  const mean = a.reduce((x, y) => x + y, 0) / a.length, rms = Math.sqrt(a.reduce((x, y) => x + (y - mean) ** 2, 0) / a.length), share = (from, to) => { let e = 0; for (let k = Math.ceil(from * SEC); k < to * SEC; k++) { let c = 0, z = 0; for (let i = 0; i < a.length; i++) { const w = (2 * Math.PI * k * i) / a.length; c += a[i] * Math.cos(w); z += a[i] * Math.sin(w); } e += c * c + z * z; } return Math.sqrt(e) / a.length; };
  return { rms, most, share };
}
const f = Object.fromEntries(['c17', 'a320', 'b777', 'prop', 'glider', 'warbird-prop', 'military', 'bizjet', 'flying-wing'].map((id) => [id, feels(id)]));
check('never more than a degree, for nobody', TYPES.every((id) => feels(id, { more: 1, wind: 1.6 }).most <= SHAKE.most + 0.02));
check('a hall and an airliner heave: most of it slower than 8 Hz; an open cockpit buzzes: most of it faster', f.c17.share(3, 8) > f.c17.share(8, 30) && f.a320.share(2, 8) > 0.6 * f.a320.share(8, 30) && f.military.share(3, 8) < 0.6 * f.military.share(8, 30), ['c17', 'a320', 'military', 'prop', 'glider'].map((id) => `${id} ${f[id].share(2, 8).toFixed(3)}/${f[id].share(8, 30).toFixed(3)}`).join('  '));
check('a sailplane is the calmest of all, a jet with its canopy off the roughest', f.glider.rms < 0.75 * Math.min(f.a320.rms, f.military.rms, f.c17.rms) && f.military.rms > f.prop.rms, Object.entries(f).map(([id, x]) => `${id} ${x.rms.toFixed(3)}`).join('  '));
check('shut in, it hardly trembles', TYPES.every((id) => feels(id, { open: 0, air: 0 }).rms < 0.55 * feels(id).rms));
check('whoever wants no motion is given none, but his pad', (() => { const s = createShake(); let m = 0, w = 0; for (let i = 0; i < 500; i++) { const x = s.step(1 / 60, TABLE.a320, { open: 1, wind: 1, more: 1, calm: true }); m = Math.max(m, Math.abs(x.x), Math.abs(x.y), Math.abs(x.z), Math.abs(x.pitch), Math.abs(x.yaw), Math.abs(x.roll)); w = Math.max(w, x.weak); } return m === 0 && w > 0.1; })());

const told = JSON.parse(readFileSync(new URL('sound/sound.json', dir), 'utf8')), air = Object.fromEntries(TYPES.map((id) => [id, airOf(id, { open: 1 })]));
check('every way out has its air, and there is a file of it', TYPES.every((id) => told.loops[air[id].name]) && new Set(Object.values(AIR)).size === 6);
const far = (a, b) => (a.name !== b.name ? 1 : 0) + Math.abs(Math.log2(a.beat / b.beat)) + 1.5 * Math.abs(Math.log2(a.rate / b.rate)) + Math.abs(20 * Math.log10(a.level / b.level)) / 6;
const ways = Object.groupBy(TYPES, (id) => TABLE[id].way), pairs = []; for (const a of TYPES) for (const b of TYPES) if (a < b && TABLE[a].way !== TABLE[b].way) pairs.push([far(air[a], air[b]), a, b]); pairs.sort((x, y) => x[0] - y[0]);
check('no two ways out sound alike', pairs[0][0] > 0.35, `nearest: ${pairs.slice(0, 3).map(([d, a, b]) => `${a} and ${b} ${d.toFixed(2)}`).join(', ')}`);
check('nor do the doors of an E-jet, an A320 and a 777', far(air.ejet, air.a320) > 0.1 && far(air.a320, air.b777) > 0.6 && ways.liner.length === 13, `${far(air.ejet, air.a320).toFixed(2)}, ${far(air.a320, air.b777).toFixed(2)}`);
check('a sailplane is the quietest, some 10 dB under an airliner; nothing is louder than the shot of a seat', 20 * Math.log10(air.a320.level / air.glider.level) > 6 && TYPES.every((id) => air[id].level < 1.35), `${(20 * Math.log10(air.a320.level / air.glider.level)).toFixed(1)} dB`);
check('with the door shut one hears none of it', TYPES.every((id) => airOf(id, { open: 0 }).level === 0));
{ const said = new Set(TYPES.flatMap((id) => [actOf(id), TABLE[id].seat && actOf(id, 'seat')].filter(Boolean).flatMap((a) => a.cues.map((c) => c[1])))), known = new Set([...noise.matchAll(/(\w+): \[(?:\[|\])/g)].map((m) => m[1])), names = new Set([...noise.matchAll(/\[\['(\w+)'|, \['(\w+)'/g)].map((m) => m[1] ?? m[2])); said.delete('cracks');
  check('whatever is done at a door is heard, or on purpose not', [...said].every((n) => known.has(n)), [...said].filter((n) => !known.has(n)).join(' ')); check('and what is to be heard is there', [...names].every((n) => told.cues[n]), [...names].filter((n) => !told.cues[n]).join(' ')); }
{ const { lookOf } = await imp('finish/foot/exit/looks.js'), sets = new Set(TYPES.map((id) => lookOf(id).set).filter(Boolean)), size = (d) => readdirSync(d, { withFileTypes: true }).reduce((n, e) => n + (e.isDirectory() ? size(new URL(`${e.name}/`, d)) : statSync(new URL(e.name, d)).size), 0), mb = size(dir) / 1048576;
  check('every set that is asked for is there', [...sets].every((n) => existsSync(new URL(`${n}.bin`, dir))), [...sets].filter((n) => !existsSync(new URL(`${n}.bin`, dir))).join(' ')); check('all of it together stays under 6 MB', mb < 6, `${mb.toFixed(2)} MB`); }
