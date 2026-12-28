/**
 * While he turns head over heels out of his aircraft his body turns with him: nothing of it is seen from its inner side near his eyes, nothing of it is cut open by the near plane. The real body on its bones, every corner
 * of it, through his own lens, in every picture from the leap until the turn is over. Found by the lead on 28 December in the first film on the real card: the picture turned and the body did not, and one looked
 * into one's own trouser leg with the sun behind it. The same is run once with the body left behind, as it was then: this check has to see that.
 */
import { worn } from './_kit-outing.mjs';
import { B, posed } from './_kit-looks.mjs';
import { TYPES, check, imp } from './_physics-world.mjs';

const { TABLE } = await imp('finish/foot/exit/table.js'), { KT } = await imp('finish/foot/exit/rules.js'), { OVER } = await imp('finish/foot/exit/acts.js'), only = process.argv[2];
const NEAR = 0.05, CLOSE = 0.6, WIDE = 240, HIGH = 68, SPEED = { cessna: 105, glider: 65, mustang: 200, cockpit: 220 }, Z = new Float32Array(WIDE * HIGH), odd = new Uint8Array(WIDE * HIGH), card = { getRenderTarget: () => null, setRenderTarget() {}, render() {}, clear() {}, getContext: () => ({ depthRange() {} }), autoClear: true, capabilities: { reversedDepthBuffer: true } };
const P = new Float32Array(B.corners * 3);
/** Of one picture: how many of its places show the inner side of something within .6 m of the eye, and how many triangles the near plane cuts inside the picture. V: posed(), m: his lens, e: his eye. */
function inside(V, m, e, blind, why = null) { // blind: m in which its program leaves out the inner side of what he wears (uInside)
  Z.fill(-1); odd.fill(0); let cut = 0; const I = B.index, hw = WIDE / 2, hh = HIGH / 2;
  for (let i = 0; i < V.length; i += 3) { const x = V[i], y = V[i + 1], z = V[i + 2], w = m[3] * x + m[7] * y + m[11] * z + m[15]; P[i + 2] = w; const k = w >= NEAR ? 1 / w : 1; P[i] = (m[0] * x + m[4] * y + m[8] * z + m[12]) * k; P[i + 1] = (m[1] * x + m[5] * y + m[9] * z + m[13]) * k; }
  const stands = (q) => P[q + 2] >= NEAR && P[q] > -1 && P[q] < 1 && P[q + 1] > -1 && P[q + 1] < 1;
  for (let t = 0; t < I.length; t += 3) {
    const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3, wa = P[a + 2], wb = P[b + 2], wc = P[c + 2]; if (wa < NEAR && wb < NEAR && wc < NEAR) continue;
    if (wa < NEAR || wb < NEAR || wc < NEAR) { if (stands(a) || stands(b) || stands(c)) { cut++; if (why) why.cut = (why.cut ?? 0) + 1; } continue; }
    const ax = P[a] * hw + hw, ay = P[a + 1] * hh + hh, bx = P[b] * hw + hw, by = P[b + 1] * hh + hh, cx = P[c] * hw + hw, cy = P[c + 1] * hh + hh;
    const x0 = Math.max(0, Math.ceil(Math.min(ax, bx, cx) - 0.5)), x1 = Math.min(WIDE - 1, Math.floor(Math.max(ax, bx, cx) - 0.5)); if (x0 > x1) continue; const y0 = Math.max(0, Math.ceil(Math.min(ay, by, cy) - 0.5)), y1 = Math.min(HIGH - 1, Math.floor(Math.max(ay, by, cy) - 0.5)); if (y0 > y1) continue;
    const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax); if (area < 1e-9 && area > -1e-9) continue; const far = area < 0 ? Math.hypot(V[a] - e.x, V[a + 1] - e.y, V[a + 2] - e.z) : 9; if (far < blind) continue; const bad = far < CLOSE ? 1 + B.aBone[I[t] * 4] : 0;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const px = x + 0.5, py = y + 0.5, u = ((bx - px) * (cy - py) - (by - py) * (cx - px)) / area; if (u < 0) continue; const v = ((cx - px) * (ay - py) - (cy - py) * (ax - px)) / area; if (v < 0 || u + v > 1) continue; const k = u / wa + v / wb + (1 - u - v) / wc, o = y * WIDE + x; if (k > Z[o]) { Z[o] = k; odd[o] = bad; } }
  }
  let inner = 0; for (let o = 0; o < odd.length; o++) if (odd[o]) { inner++; if (why) { const n = `bone ${odd[o] - 1}`; (why[n] ??= [0, 0, 0])[0]++; why[n][1] += (o % WIDE) / WIDE; why[n][2] += Math.floor(o / WIDE) / HIGH; } }
  return { inner, cut };
}
async function ride(id, seat, left = false) {
  const kt = seat ? 420 : SPEED[TABLE[id].way] ?? 240, worst = { inner: 0, cut: 0, at: null, n: 0 }; let pressed = 0, waits = 0;
  const { o } = await worn({ id, place: { x: 1e6, z: -4.9e6 }, land: () => 200, at: { alt: 2200, speed: kt / KT, heading: 0.7 }, ways: true, fps: 30, sec: 14, before(kit, q) { if (left && q.foot.exit) { q.foot.exit.over = null; q.foot.exit.sits = q.foot.exit.blind = 0; } }, script(q) { q.runtime.prompts ??= { push() {}, drop() {} };
    if ((q.t > 0.4 && pressed === 0) || (seat && pressed === 1 && q.t > 1.2 && !q.foot.on)) { pressed++; q.service.begin(); } if (q.foot.mode === 'sill' && q.foot.exit?.phase === 'edge' && ++waits === 3) q.press('j'); if (q.foot.mode === 'fall' && q.foot.since > OVER.ends + 0.3) q.over = true; } },
  (row, kit, q) => { if (row.mode !== 'fall' || !row.body) return; kit.self.depth(card, { texture: {} }); const { u, arms } = kit.self.body, r = inside(posed(arms), u.uViewProj.value.elements, u.uEye.value, u.uInside.value); if (!u.uInside.value && r.inner < 4) r.inner = 0; /* once he lies in the air, the rim of a cuff */ worst.n++; if (r.inner + r.cut > worst.inner + worst.cut) { const why = {}; inside(posed(arms), u.uViewProj.value.elements, u.uEye.value, u.uInside.value, why); Object.assign(worst, r, { at: q.foot.since, why }); } });
  return { id, seat, ...worst, errors: o.errors };
}
const list = TYPES.filter((id) => !only || id === only), said = (r) => `${r.id}${r.seat ? ' by its seat' : ''}: ${r.inner} of ${WIDE * HIGH} places from inside, ${r.cut} cut, at ${r.at?.toFixed(2)} s${r.why ? ` (${Object.entries(r.why).map(([k, v]) => (k === 'cut' ? '' : `${k}: ${v[0]} at ${(v[1] / v[0]).toFixed(2)}, ${(v[2] / v[0]).toFixed(2)}`)).filter(Boolean).join('; ')})` : ''}`, rows = [];
for (const id of list) { if (TABLE[id].seat) rows.push(await ride(id, true)); rows.push(await ride(id, false)); }
check('his body is there while he falls', rows.every((r) => r.n > 60), rows.filter((r) => r.n <= 60).map((r) => `${r.id} ${r.n} ${r.errors[0]?.slice(0, 160) ?? ''}`).join(' | '));
const bad = rows.filter((r) => r.inner > 0 || r.cut > 0).sort((a, b) => b.inner + b.cut - a.inner - a.cut);
check('no picture of the turn looks into him, none is cut by the near plane', !bad.length, bad.length ? bad.slice(0, 6).map(said).join(' | ') : `${rows.length} ways out, ${rows.reduce((s, r) => s + r.n, 0)} pictures`);
if (!only) { const was = await ride('fighter', true, true); check('and with the body left behind, as it was, this check sees it', was.inner > 50 || was.cut > 5, said(was)); }
process.exit(); // the kit's helpers would keep it waiting
