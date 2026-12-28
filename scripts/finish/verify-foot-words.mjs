/** What is said to a pilot out of his aircraft (lib/fly/finish/foot/words.js, book.js): the name at the edge, silence under the cloth, advice twice in a life, how close he came. */
import { town } from './_foot-bed.mjs';
import { outing } from './_foot-outing.mjs';
import { check, imp } from './_physics-world.mjs';

const { closeness } = await imp('finish/foot/words.js'), { KEY, known, validateFoot } = await imp('finish/foot/book.js'), { createBackup, restoreBackup } = await imp('save-backup.mjs');
const powell = town('powell', { land: () => 280 });

/** One jump with a picture that only counts what is drawn on it. */
function flight({ mark = true, prompts = [] } = {}) {
  const drawn = [], h = { alpha: 1, n: 0, texts: [], group() {}, width: (t, size) => t.length * size * 0.5, text(t) { if (h.alpha > 0.02) { h.n++; h.texts.push(t); } return 10; }, phrase(t) { h.text(t); }, line() { if (h.alpha > 0.02) h.n++; }, ring() { if (h.alpha > 0.02) h.n++; }, box() { h.n++; } }, v = { w: 2560, h: 720, u: 0.66, cx: 1280, cy: 360, half: 640 };
  outing({ sec: 150, place: { x: powell.x, z: powell.z }, town: powell, land: () => 280, at: { agl: 760, speed: 80 }, script(o) {
    const { foot, service } = o; o.runtime.prompts ??= { push: (p) => prompts.push({ ...p, t: o.t, mode: foot.mode }), drop() {} }; o.runtime.geo ??= { x: -83.075, y: 40.158 };
    if (o.t > 0.5 && !o.jed) { o.jed = true; service.begin(); }
    if (mark && foot.mode === 'sill' && foot.since > 2.6 && !o.marks) { o.marks = true; service.E.yaw += 0.1; o.press('mark'); }
    if (foot.mode === 'sill' && foot.since > 9 && !o.out) { o.out = true; o.press('j'); }
    if (foot.mode === 'canopy' && foot.agl < 14) o.press('space');
    if (foot.mode === 'walk' && foot.since > 9) o.over = true;
  }, on(o, r) { h.n = 0; h.texts = []; h.alpha = 1; o.foot.words(h, v, { scale: 1, dt: 1 / 60, now: o.t * 1000, project: (x, y, z) => ({ x: (x - r.eye.x) / 3 + 1280, y: 360 - (y - r.eye.y) / 3 + (z - r.eye.z) * 0, behind: false }) }); drawn.push({ mode: r.mode, film: r.film, agl: r.agl, since: o.foot.since, n: h.n, texts: h.texts }); } });
  return { drawn, prompts };
}
const first = flight(), edge = first.drawn.filter((d) => d.mode === 'sill' && d.since > 4 && d.since < 8);
check('at the edge: the name of the place, the ring one can reach, the mark', edge.every((d) => d.texts.length >= 1 && d.n > 36), `${edge[0]?.texts.join(', ')}; ${edge[0]?.n} strokes`);
const quiet = first.drawn.filter((d) => d.mode === 'canopy' && d.agl > 61 || (d.mode === 'open' && d.film > 0.8)), low = first.drawn.filter((d) => d.mode === 'canopy' && d.agl < 50);
check('from the opening to the last 60 m nothing at all', quiet.length > 300 && quiet.every((d) => d.n === 0) && first.prompts.every((p) => p.mode !== 'open' && p.mode !== 'canopy' || p.text.startsWith('Now')), `${quiet.length} pictures`);
check('then the mark again', low.some((d) => d.n > 0));
check('and how close he came', first.drawn.some((d) => d.mode === 'walk' && d.texts.some((t) => /mark/.test(t))) || first.drawn.some((d) => d.mode === 'touch' && d.texts.some((t) => /mark/.test(t))));
check('where he stands is told once he stands', first.drawn.filter((d) => d.mode === 'walk' && d.since > 3).some((d) => d.texts.length), first.drawn.filter((d) => d.mode === 'walk' && d.since > 3).find((d) => d.texts.length)?.texts.join(', '));
const count = (p, text) => p.filter((q) => q.text === text).length;
check('one word of advice at a time', first.prompts.every((p, i, all) => !i || p.t - all[i - 1].t > 0.2), first.prompts.map((p) => `${p.key} ${p.text}`).join(' | '));
const second = flight(), third = flight();
check('twice, and never again', count(first.prompts, 'Jump') === 1 && count(second.prompts, 'Jump') === 1 && third.prompts.length < first.prompts.length && count(third.prompts, 'Jump') === 0 && known('jump'), `${first.prompts.length}, ${second.prompts.length}, ${third.prompts.length}`);
check('close is told in words', closeness(1) === 'On the mark' && closeness(3) === '10 feet from the mark' && /^\d+ feet/.test(closeness(100)) && /miles/.test(closeness(900)), [1, 3, 40, 900].map(closeness).join(' | '));
check('a damaged book is an empty one', [null, 7, { version: 2, jumps: 4 }].every((v) => validateFoot(v).jumps === 0) && validateFoot({ version: 1, jumps: 3, best: -4, told: { jump: 9, x: 'y' } }).told.jump === 2);
const saved = globalThis.localStorage.getItem(KEY), backup = createBackup(globalThis.localStorage);
globalThis.localStorage.removeItem(KEY); restoreBackup(globalThis.localStorage, backup);
check('it travels with the other saves', !!saved && globalThis.localStorage.getItem(KEY) === saved);
