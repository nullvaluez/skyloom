/** The number of a house that stands whole (lib/fly/finish/doorstep/number.js) lies on that house's own roof and at its own door, on the invented houses of the fixtures; and the simple home's own number is silent meanwhile. The rows are read as the shader reads them. */
import fs from 'node:fs';
import { register } from 'node:module';
import houses from './fixtures/doorstep-houses.mjs';
register('../_node-resolve.mjs', import.meta.url);
const F = '../../lib/fly/finish/', { rowsOf } = await import(process.env.NUMBER_JS ?? `${F}doorstep/number.js`), { bodyOf, roofAt } = await import(`${F}doorstep/shell.js`), S = await import(`${F}numbers/signs.js`);
let bad = 0; const check = (name, ok, more = '') => { if (!ok) bad++; process.exitCode = bad ? 1 : 0; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${more === '' ? '' : `: ${more}`}`); }, TAU = 2 * Math.PI;
const read = (r, o) => ({ kind: (r[o + 1] >>> 24) & 15, ink: r[o + 1] >>> 28, x: ((r[o + 2] & 65535) - 32768) / 200, z: ((r[o + 2] >>> 16) - 32768) / 200, y: (r[o + 3] & 16383) / 100, size: ((r[o + 3] >>> 14) & 1023) / 200, tilt: ((r[o + 3] >>> 24) / 255) * (Math.PI / 2), yaw: ((r[o + 4] & 1023) / 1024) * TAU, half: (r[o + 4] >>> 21) & 63, climb: r[o + 4] >>> 27, from: r[o + 5] & 63, to: (r[o + 5] >>> 6) & 63, turn: (r[o + 5] >>> 20) & 3 });
const serves = (s, w) => s.from === s.to || (w - s.from + S.WAYS) % S.WAYS < (s.to - s.from + S.WAYS) % S.WAYS, text = '1204', wide = S.widthOf(S.codes(text)), SHIFT = [0.4, 7.1];
let off = 0, hidden = 0, beside = 0, asked = 0, twice = 0, none = [], small = 9, doors = [], sunk = 0; const list = Object.entries(houses);
for (const [name, sheet] of list) {
  const bodies = sheet.bodies.map(bodyOf), out = rowsOf(sheet, text, { u: 0.5, v: 0.5, look: 1 }, ...SHIFT), rows = Array.from({ length: out.length / 8 }, (_, i) => read(out, i * 8)), roofs = rows.filter((r) => r.kind === S.KIND.roof), at = rows.filter((r) => r.kind === S.KIND.door);
  if (!roofs.length) none.push(name); if (rows.length !== roofs.length + at.length) none.push(`${name} (another kind)`);
  for (let w = 0; w < S.WAYS; w++) if (roofs.filter((r) => serves(r, w)).length !== 1) twice++;
  for (const r of roofs) {
    small = Math.min(small, r.size); const [right, up] = S.axes(r);
    for (let i = 0; i <= 12; i++) for (let j = 0; j <= 4; j++) { const a = (i / 12 - 0.5) * wide * r.size, b = (j / 4 - 0.5) * r.size, [x, y, z] = [r.x - SHIFT[0], r.y, r.z - SHIFT[1]].map((v, k) => v + right[k] * a + up[k] * b), roof = roofAt(bodies, x, z); asked++; if (roof === -Infinity) beside++; else if (roof > y + 0.035) hidden++; else off = Math.max(off, y - roof); }
  }
  for (const r of at) { doors.push(name); const x = r.x - SHIFT[0], z = r.z - SHIFT[1]; if (bodies.some((B) => !B.open && r.y < B.soffit && B.inner.every((h) => h[0] * x + h[2] * z < h[3] - 0.03))) sunk++; }
}
check('every whole house shows its number', !none.length, none.join(', ') || `${list.length} houses, from ${small.toFixed(1)} m on`);
check('from every side once, never twice, never not', !twice, `${twice} of ${list.length * S.WAYS} ways`);
check('it lies on its own roof to a finger, all of it, with nothing over it', off < 0.035 && !hidden && !beside, `${asked} places, ${(100 * off).toFixed(1)} cm at most over the shingles, ${hidden} hidden, ${beside} in the air`);
check('at the door it hangs before a wall or on the beam, not in it', doors.length >= 2 && !sunk, `${doors.join(', ')}; ${sunk} sunk`);
check('it follows nothing but the ground the whole house stands on', list.every(([, s]) => { const o = rowsOf(s, text, { u: 0.5, v: 0.5, look: 1 }, 0, 0); return Array.from({ length: o.length / 8 }, (_, i) => read(o, i * 8)).every((r) => !r.climb && !r.half); }));
{ const t = fs.readFileSync(new URL(`${F}numbers/sign-shader.js`, import.meta.url), 'utf8'); check('and the number of the simple home is silent meanwhile', /if \(kind == SN_ROOF \|\| kind == SN_DOOR\) return false;/.test(t) && /if \(whole >= 0\) y = uHomeOut\[whole\]\.w;/.test(t) && !/hmOutLift/.test(t)); }
