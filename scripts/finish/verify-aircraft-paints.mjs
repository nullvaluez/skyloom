/** FINISH_AIRCRAFT: every aircraft has its two paints to be won, each is complete, and the shader knows how to draw it. No GPU. */
import { register } from 'node:module';
register('../_node-resolve.mjs', import.meta.url);
globalThis.window = { __flyFinishUsOverride: { enabled: true }, location: { search: '' }, localStorage: { getItem: () => null } }; // the paints of FINISH_US are listed only while it is on
const { DRAWN, PAINTS, paintById, patternsOf } = await import('../../lib/fly/finish/aircraft/paints.js');
const { US_PAINTS } = await import('../../lib/fly/finish/aircraft/us-paints.js');
const { DRAWN_GLSL } = await import('../../lib/fly/finish/aircraft/paint-glsl.js');
const { isAirliner } = await import('../../lib/fly/finish/aircraft/airliners.js');
const { MEDALS } = await import('../../lib/fly/finish/game/medals.js');
const { PRESET_LIVERIES, presetLivery, validLiveryChoice } = await import('../../lib/fly/aircraft-liveries.mjs');

let bad = 0;
const check = (name, ok, detail = '') => { if (!ok) bad++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : `: ${detail}`}`); };
const hex = /^#[0-9a-f]{6}$/;
const drawn = new Set(Object.values(DRAWN));

for (const id of Object.keys(PRESET_LIVERIES)) {
  const rows = US_PAINTS[id];
  check(`${id}: free paints are selectable without a medal`, rows.length >= 2 && rows.every((r) =>
    presetLivery(id, r.id) === r && !paintById(id, r.id) && validLiveryChoice(id, r.id)));
  check(`${id}: fitted markings have a program and a fallback`, rows.every((r) => !r.fit ||
    (r.fit.length === 4 && r.fit.every(Number.isFinite) && hex.test(r.more) && drawn.has(r.style) &&
     patternsOf(id, r)[`DRAWN_${r.style}`] && ['tactical', 'airline', 'sport', 'executive', 'camo', 'splinter'].includes(r.pattern))));
}

check('all hangar aircraft have paints', Object.keys(PAINTS).sort().join() === Object.keys(PRESET_LIVERIES).filter((id) => !isAirliner(id)).sort().join() /* the airliners have no paints to win, theirs are free */, Object.keys(PAINTS).join());
for (const [id, rows] of Object.entries(PAINTS)) {
  check(`${id}: one that honours, one that is bold`, rows.map((r) => r.kind).join() === 'heritage,bold', rows.map((r) => r.kind).join());
  for (const r of rows) {
    check(`${id}/${r.id}: name, note, three swatches, four colours, four numbers`, !!r.name && !!r.note && r.swatches.length === 3 && [...r.swatches, r.hull, r.trim, r.accent, r.more].every((c) => hex.test(c)) && r.fit.length === 4 && r.fit.every(Number.isFinite), JSON.stringify(r));
    check(`${id}/${r.id}: won by a medal there is`, r.won.medal in MEDALS && r.won.count >= 1 && r.won.count <= 13, JSON.stringify(r.won));
    check(`${id}/${r.id}: the shader draws it`, r.pattern <= 3 || drawn.has(r.pattern), r.pattern);
    check(`${id}/${r.id}: found again by its key, and no preset has the same`, paintById(id, r.id) === r && !presetLivery(id, r.id) && validLiveryChoice(id, r.id));
  }
}
for (const [name, n] of Object.entries(DRAWN)) check(`pattern ${name} has its lines in the shader`, DRAWN_GLSL.includes(`style==${n}`));
const all = Object.values(PAINTS).flat().map((r) => r.id);
check('no two paints share a key', new Set(all).size === all.length);
for (const medal of ['bronze', 'silver', 'gold', 'ace']) {
  const counts = Object.values(PAINTS).flat().filter((r) => r.won.medal === medal).map((r) => r.won.count).sort((a, b) => a - b);
  check(`${medal} medals open one paint after the other`, counts.every((n, i) => !i || n > counts[i - 1]), counts.join());
}
console.log(bad ? `${bad} FAILED` : 'paints: all checks pass');
process.exit(bad ? 1 : 0);
