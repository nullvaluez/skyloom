import { steady } from './steady.js';

/**
 * Every new tile of the ground brings a material of its own, and each goes through eight hooks that look through eighty kilobytes of shader text for
 * their places, only for three to find that it has that program already and throw the text away. The text is the same for all tiles of one key and the
 * same settings of three (lights, maps, shadows), or three could not share the program. So the first two tiles go the whole way, and what they have in
 * common is what every tile has: the text, and the values that are one and the same thing in both. What differs is a tile's own; where it hangs on the
 * material (userData) it is taken from there. If anything is found that hangs nowhere, or a hook that notes something on the material, all tiles of
 * that key go the whole way as before. Call it last, when all hooks are on.
 */
const told = new Map(), MOST = 64;
/** audit: so many more tiles are dressed both ways and compared (review); wrong: how many differed. */
export const dressed = { full: 0, short: 0, never: 0, why: '', audit: 0, wrong: 0 };

/** Everything three has settled for this program, in one line: numbers, words and yes or no; its text and its values are not. */
function settled(shader) { let s = ''; for (const k in shader) { const v = shader[k], t = typeof v; if ((t === 'number' || t === 'boolean' || (t === 'string' && v.length < 200)) && k !== 'vertexShader' && k !== 'fragmentShader') s += `${v},`; } return s; }
/** Where a value hangs on a material: ['__lodFade', 'mix'], or null. */
function trail(data, holder) { for (const a in data) { const v = data[a]; if (v === holder) return [a]; if (v && typeof v === 'object') for (const b in v) if (v[b] === holder) return [a, b]; } return null; }
const at = (data, [a, b]) => (b === undefined ? data[a] : data[a]?.[b]);

/** What two tiles that went the whole way have in common. */
function learn(t, material, shader, given, before) {
  const { uniforms } = shader, one = t.first; t.first = null;
  if (one.vertex !== shader.vertexShader || one.fragment !== shader.fragmentShader) return 'two texts';
  for (const k in material.userData) if (before[k] !== material.userData[k]) return `a hook notes ${k}`;
  for (const name in uniforms) { const u = uniforms[name]; if (given[name] === u) continue; if (one.uniforms[name] === u) { t.common.push(name, u); continue; } const way = trail(material.userData, u); if (!way) return `${name} hangs nowhere`; t.own.push(name, way); }
  if (Object.keys(one.uniforms).length !== Object.keys(uniforms).length) return 'other values';
  t.vertex = shader.vertexShader; t.fragment = shader.fragmentShader; t.ready = true; return null;
}
function short(t, material, uniforms) { for (let i = 0; i < t.own.length; i += 2) if (at(material.userData, t.own[i + 1]) === undefined) return false; for (let i = 0; i < t.common.length; i += 2) uniforms[t.common[i]] = t.common[i + 1]; for (let i = 0; i < t.own.length; i += 2) uniforms[t.own[i]] = at(material.userData, t.own[i + 1]); return true; }

export function dressOnce(material) {
  const make = material.onBeforeCompile; let kept = null; // three keeps one list of values a material, for all its programs (r25-ground.js): it stays the same list
  const keep = (shader) => { if (kept && kept !== shader.uniforms) shader.uniforms = Object.assign(kept, shader.uniforms); kept = shader.uniforms; };
  material.onBeforeCompile = function (shader, renderer) {
    if (!steady.ground) { make.call(this, shader, renderer); keep(shader); return; }
    const { vertexShader: v, fragmentShader: f } = shader, key = settled(shader) + material.customProgramCacheKey(), given = { ...shader.uniforms }, before = { ...material.userData }; let t = told.get(key);
    if (t?.ready && t.v === v && t.f === f && short(t, material, shader.uniforms)) {
      if (dressed.audit > 0) { dressed.audit--; const whole = { ...shader, uniforms: { ...given }, vertexShader: v, fragmentShader: f }; make.call(this, whole, renderer); const names = Object.keys(whole.uniforms); if (whole.vertexShader !== t.vertex || whole.fragmentShader !== t.fragment || names.length !== Object.keys(shader.uniforms).length || names.some((n) => whole.uniforms[n] !== shader.uniforms[n])) dressed.wrong++; }
      shader.vertexShader = t.vertex; shader.fragmentShader = t.fragment; keep(shader); dressed.short++; return;
    }
    make.call(this, shader, renderer); dressed.full++;
    if (!t || t.v !== v || t.f !== f) { if (told.size >= MOST) told.clear(); told.set(key, (t = { v, f, first: { vertex: shader.vertexShader, fragment: shader.fragmentShader, uniforms: { ...shader.uniforms } }, common: [], own: [], ready: false })); } else if (t.first) { const why = learn(t, material, shader, given, before); if (why) { dressed.never++; dressed.why = why; } }
    keep(shader);
  };
  return material;
}
