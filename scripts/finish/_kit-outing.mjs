/** Whole outings (_foot-outing.mjs) with the real kit of lib/fly/finish/foot/kit/ on him, on a card that is not there: it writes down what it is asked to draw, and where. */
import { readFileSync } from 'node:fs';

export const { outing } = await import('./_foot-outing.mjs'); // first: it makes the desktop the game is asked on
const imp = (p) => import(`../../lib/fly/${p}`), file = (p) => readFileSync(new URL(`../../public${p}`, import.meta.url));
globalThis.location ??= { href: 'http://localhost/', search: '' };
const { workshop } = await imp('finish/pace/workshop.js'), { serve } = await imp('finish/pace/serve.js'), { jobs } = await imp('finish/foot/kit/wing.jobs.js');
/** The hands beside the page, in this process; fails: the wing's file does not come. */
export const asked = { wing: 0, body: 0, fails: false };
for (const [kind, url] of [['wing', '/finish/foot/canopy.bin'], ['body', '/finish/foot/body.bin']]) workshop.kind(kind, { once: true, open: () => {
  asked[kind]++; const port = { onmessage: null, terminate() {}, postMessage(m) { if (kind === 'wing' && asked.fails) queueMicrotask(() => port.onmessage?.({ data: { id: m.id, fault: `${url}: 404` } })); else port.hear({ ...m, input: { ...m.input, file: file(url) } }); } };
  serve(jobs, { port: { hear: (f) => { port.hear = f; }, send: (m) => queueMicrotask(() => port.onmessage?.({ data: m })) } }); return port;
} });
const { createKit } = await imp('finish/foot/kit/kit.js'), { runStages } = await imp('finish/image/stages.js'), { flyView } = await imp('finish/image/view.js'), T = await imp('true-scale.js'), { unpackBody } = await imp('finish/foot/kit/skin.js');
export const { cockpitFrame } = await imp('finish/cockpit/scene-pass.js');

/** A card that draws nothing: draws holds { name, band } of every scene it was given; free: what was given back. */
function hollow() {
  let target = null, range = [0, 1]; const ctx = { depthRange: (a, b) => { range = [a, b]; } };
  const gl = { draws: [], capabilities: { reversedDepthBuffer: true }, autoClear: true, getRenderTarget: () => target, setRenderTarget(t) { target = t; }, clear() {}, getContext: () => ctx, render(scene) { gl.draws.push({ name: scene.children[0].material.name, band: range[0] > 0.9 }); } };
  return gl;
}
const said = console.error;
/** plan: of outing(), and before(kit, o): before every picture; tell(row, kit, o): after it with what was drawn in it. late: s of the outing after which the files are there. */
export async function worn(plan, tell = () => {}, { late = 0 } = {}) {
  const runtime = { origin: { anchor: { x: 0, z: 0 } }, sky: {} }, gl = hollow(); console.error = () => {}; const kit = createKit({ gl, runtime });
  for (let i = 0; i < 600 && !kit.wing && !asked.fails; i++) await new Promise((r) => setTimeout(r, 10)); await new Promise((r) => setTimeout(r, 30)); console.error = said;
  if (!kit.self.body.ready) kit.self.body.fill(await unpackBody(file('/finish/foot/body.bin')), null, null); // its paint comes through a browser only
  const rows = []; let fitted = null;
  const o = outing({ ...plan, on(q, r) {
    if (q.t < late) return;
    Object.assign(runtime, q.runtime); const { camera } = q.runtime; if (fitted !== camera) { fitted = camera; T.installTrueScaleCamera(camera); }
    T.setTrueScaleK(q.service.S.k); camera.updateProjectionMatrix(); camera.updateMatrixWorld(); flyView.projection.copy(camera.projectionMatrix); flyView.frame = 1;
    cockpitFrame.current = null; plan.before?.(kit, q); kit.update(camera, q.dt); gl.draws.length = 0; const target = { texture: {} };
    cockpitFrame.current?.depth(gl, target); cockpitFrame.current?.color(gl, target); runStages(300, 400, { target }); runStages(700, 850, { target });
    const row = { ...r, draws: gl.draws.map((d) => ({ ...d })), wing: kit.shown > 0 && gl.draws.some((d) => d.name === 'foot-wing'), body: gl.draws.some((d) => d.name === 'foot-body') }; rows.push(row); tell(row, kit, q);
  } });
  const held = cockpitFrame.current === kit; kit.dispose(); return { rows, o, kit, gl, held };
}
/** One who jumps, opens, lands: the steps of every script here. more(o): what he does besides. */
export const jump = (more = () => {}) => (o) => { const { foot, service } = o; if (o.t > 0.3 && !o.a) { o.a = 1; service.begin(); } if (foot.mode === 'sill' && foot.since > 0.6 && !o.b) { o.b = 1; o.press('j'); } if (foot.mode === 'fall' && foot.since > 1.5 && !o.c) { o.c = 1; o.press('space'); } more(o); };
export const FIELD = { place: { x: 1e6, z: -4.9e6 }, land: () => 200, at: { agl: 600 }, sec: 240 };
