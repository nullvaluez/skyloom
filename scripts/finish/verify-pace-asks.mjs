/**
 * PACE: nobody draws a program that he has not asked for.
 *
 *   node scripts/finish/verify-pace-asks.mjs
 *
 * The first draw of a program that has not linked yet holds the page up until it has: 5.5 s in the middle of every arrival, for the picture of
 * the animals. What stands in the world's scene is kept out of the picture until then (composer-preflight.js). Whoever draws a scene of his own
 * has to ask: linked() of lib/fly/finish/pace/when-linked.js before every draw, or a wait for compileAsync before the first. Quad.render() asks by itself.
 * ANSWERED names those whose question stands in another file; whoever is new on that list says where.
 *
 * three makes another program for every number of lights in a scene, also for materials that no light falls on, and another one for the canvas than for
 * a picture. So a mesh asked for alone and drawn among the lights of the world links twice, the second time in the middle of a picture (the hills and the
 * quay lamps in the water's mirror), and one more light in the world makes every program of the world anew. Hence two lists: who may ask the compiler
 * himself instead of through linked(), and where lights stand.
 *
 * In the game window.__flyPace.links.heldBy() names whoever still held a picture, and so does the log of every capture.
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { register } from 'node:module';
import path from 'node:path';
register('../_node-resolve.mjs', import.meta.url);

const ROOT = path.resolve(import.meta.dirname, '../..'), F = 'lib/fly/finish/';
const ANSWERED = {
  [`${F}image/pipeline.js`]: 'the world itself, and Quads', [`${F}cockpit/displays/batch.js`]: 'cockpit/interior.js make()', [`${F}cockpit/displays/chart.js`]: 'cockpit/interior.js make()', [`${F}cockpit/hud.js`]: 'cockpit/interior.js make()',
  [`${F}light/field.js`]: 'light/place-rig.js linked()', [`${F}light/wet-lamps.js`]: 'light/wet.js linked()', [`${F}newyear/glow.js`]: 'newyear/show.js light()',
  [`${F}screens/hall-draw.js`]: 'hall-cast.js asks; the hall itself stands in the world\'s scene', [`${F}sea/foam.js`]: 'land/sea-field.js prepare()',
  'components/fly/CinemaEnvironmentRig.jsx': 'lib/fly/cinema-environment-prewarm.js', 'components/fly/SatEnvironment.jsx': 'the sky of before the finish line',
  'components/fly/PilotInterior.jsx': 'lib/fly/cockpit-warm.js', 'lib/fly/lounge/lounge-probe.js': 'behind the doors of the lounge', 'lib/fly/lounge/room-textures.js': 'prepareRoomTextures()',
  'lib/fly/depth-probe.js': 'a measuring tool', 'lib/fly/light-shafts.js': 'prepare(), and it ships off', 'lib/fly/terrain-shadow.js': 'the sun of before the finish line',
};
const ASKS = /\blinked\(|\bcompileSceneAsync\(|\.compileAsync\(|\bprogramWarm\b|\.isReady\(/, DRAWS = /\b(?:gl|renderer|_gl|_renderer)\.render\(/;
const bare = (t) => t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`\\])\/\/.*$/gm, '$1');

const files = execFileSync('git', ['ls-files', 'lib/fly', 'components/fly'], { cwd: ROOT, encoding: 'utf8' }).split('\n').filter((f) => /\.(js|jsx|mjs)$/.test(f) && !f.includes('/vendor/'));
const mute = [], stale = new Set(Object.keys(ANSWERED)); let draws = 0;
for (const f of files) {
  const text = bare(readFileSync(path.join(ROOT, f), 'utf8'));
  if (!DRAWS.test(text)) continue;
  draws++;
  if (ASKS.test(text)) continue;
  if (f in ANSWERED) stale.delete(f); else mute.push(f);
}
assert.deepEqual(mute, [], 'draws a scene of its own and never asks whether its programs have linked: linked() in lib/fly/finish/pace/when-linked.js');
assert.deepEqual([...stale].filter((f) => !files.includes(f)), [], 'named here, but gone');

// Who asks the compiler himself, and for whom: for a scene as it is drawn, with its own lights, or for the world's scene into the world's picture.
const COMPILES = {
  [`${F}pace/when-linked.js`]: 'linked() itself', 'lib/fly/compile-scene-safe.js': 'compileSceneAsync() itself', 'lib/fly/composer-preflight.js': 'the world and the post chain', 'lib/fly/coastal-reflection.js': 'in its own target, with the lights of the world',
  [`${F}aircraft/near/near.js`]: 'among the lights of the world', [`${F}effects/noise.js`]: 'one full-screen draw', [`${F}land/canvas.js`]: 'its six scenes', [`${F}foot/ground/near-canvas.js`]: 'its two scenes, into its own target', [`${F}land/sea-field.js`]: 'its five scenes', [`${F}sea/foam.js`]: 'its scene',
  [`${F}light/place-rig.js`]: 'full-screen draws', [`${F}light/wet.js`]: 'full-screen draws and its lamps, drawn alone', [`${F}newyear/glow.js`]: 'its scenes, each into its target', [`${F}newyear/show.js`]: 'glow.compile()', [`${F}rocket/billow.js`]: 'one full-screen draw',
  'components/fly/TrafficLayer.jsx': 'the fleet among the lights of the world, as a picture', 'components/fly/SatBuildingLayer.jsx': 'into the picture, among the lights of the world',
  'components/fly/N8AO.jsx': 'of before the finish line', 'components/fly/observation/AirportStructures.jsx': 'of before the finish line', 'components/fly/observation/ParkedFleet.jsx': 'of before the finish line',
  'lib/fly/cinema-environment-prewarm.js': 'its own scenes', 'lib/fly/hangar-prewarm.js': 'the hangar of before the finish line', 'lib/fly/immersive-cloud-pass.js': 'full-screen draws', 'lib/fly/inspect-model.js': 'its own scene and lights',
  'lib/fly/light-shafts.js': 'ships off', 'lib/fly/prewarm.js': 'rests with FINISH_PACE', 'lib/fly/r25-ground.js': 'the ground among the lights of the world', 'lib/fly/sky-overlay-pass.js': 'its own scene',
};
// The world has one sun and one sky. Every other light stands in a scene of its own.
const LIGHTS = { 'components/fly/FlyScene.jsx': 2, 'components/fly/PilotInterior.jsx': 3, 'components/fly/hud/HangarScene.jsx': 9, 'components/fly/hud/inspect/ModelTurntable.jsx': 3, 'lib/fly/inspect-model.js': 3, 'lib/fly/prewarm.js': 1 };
const COMPILE = /\.(?:compile|compileAsync)\(/, LIGHT = /new (?:Point|Spot|Directional|Hemisphere|Ambient|RectArea)Light\(|<(?:point|spot|directional|hemisphere|ambient|rectArea)Light\b/g;
for (const f of files) {
  const text = bare(readFileSync(path.join(ROOT, f), 'utf8')), lights = text.match(LIGHT)?.length ?? 0;
  assert.ok(!COMPILE.test(text) || f in COMPILES, `${f} asks the compiler himself: linked(renderer, mesh, camera, target, scene) asks for the program that is drawn`);
  assert.equal(lights, LIGHTS[f] ?? 0, `${f}: another light in the world makes all its programs anew; into a scene of its own, and into this list`);
}

// What is transparent and seen from both sides three draws twice, back faces first: two programs, two draws, and at each of them the name of its program is put together anew, .05 to .1 ms
// a thing and picture. Only what stands in front of itself needs that. What is flat, or only adds light, says forceSinglePass: true and gives the same picture in one draw.
const TWICE = { [`${F}airports/near.js`]: 'boxes of glass', [`${F}cockpit/glass.js`]: 'the canopy', [`${F}nature/bare-crowns.js`]: 'cards that cross' };
for (const f of files.filter((x) => x.includes('/finish/'))) {
  const text = bare(readFileSync(path.join(ROOT, f), 'utf8'));
  for (const m of text.matchAll(/Material\(\{/g)) {
    let i = m.index + m[0].length; for (let deep = 1; i < text.length && deep; i++) deep += text[i] === '{' ? 1 : text[i] === '}' ? -1 : 0;
    const said = text.slice(m.index, i);
    assert.ok(!/side: DoubleSide/.test(said) || !/transparent: true/.test(said) || /forceSinglePass/.test(said) || f in TWICE, `${f}: transparent and from both sides, so it is drawn twice: forceSinglePass: true, or a reason in this list`);
  }
}

// The question itself, against a renderer that links when it is told to.
{
  const { DoubleSide, Mesh, BufferGeometry, MeshBasicMaterial, OrthographicCamera, Scene, Object3D } = await import('three');
  const { linked, shown } = await import('../../lib/fly/finish/pace/when-linked.js');
  const props = new Map(), compiled = []; let target = null, over = 0;
  const gl = {
    properties: { get: (m) => props.get(m) ?? props.set(m, {}).get(m) }, getRenderTarget: () => target, setRenderTarget: (t) => { target = t; },
    compile(holder, camera, within) { holder.traverse((o) => { const m = o.material; compiled.push([m.name, target, within]); if (o.over) over++; const p = props.get(m) ?? props.set(m, {}).get(m); (p.programs ??= new Map()).set(`${m.name}/${m.version}`, { ready: false, isReady() { return this.ready; } }); if (m.transparent && m.side === DoubleSide && !m.forceSinglePass) m.version += 2; }); },
  };
  const link = () => { for (const p of props.values()) for (const q of p.programs?.values() ?? []) q.ready = true; };
  const mesh = (name, more) => new Mesh(new BufferGeometry(), Object.assign(new MeshBasicMaterial(more), { name })), cam = new OrthographicCamera(), scene = new Scene(), a = mesh('a'), b = mesh('b'), into = { is: 'a target' };
  scene.add(a);
  assert.equal(linked(gl, scene, cam, into), false, 'asked for, not there yet'); assert.deepEqual(compiled, [['a', into, scene]]); assert.equal(target, null, 'the bound target stays');
  assert.equal(linked(gl, scene, cam, into), false); assert.equal(compiled.length, 1, 'asked for once'); link(); assert.equal(linked(gl, scene, cam, into), true);
  b.visible = false; scene.add(b); assert.equal(linked(gl, shown(scene), cam, into, scene), true, 'what is hidden does not count for whoever says so');
  assert.equal(linked(gl, scene, cam, into), false, 'a newcomer is asked for, hidden or not'); assert.equal(compiled.length, 2); link(); assert.equal(linked(gl, scene, cam, into), true);
  a.material.needsUpdate = true; assert.equal(linked(gl, scene, cam, into), false, 'and so is another program of one it knows'); link(); assert.equal(linked(gl, scene, cam, into), true);
  const glass = mesh('glass', { transparent: true, side: DoubleSide }); glass.material.forceSinglePass = false; const alone = new Scene().add(glass), n = compiled.length;
  assert.equal(linked(gl, alone, cam), false); link(); glass.material.version += 2; assert.equal(linked(gl, alone, cam), true, 'glass drawn from both sides is not asked for at every draw'); assert.equal(compiled.length, n + 1);
  const world = new Scene(); assert.equal(linked(gl, mesh('lamp'), cam, into, world), false); assert.equal(compiled.at(-1)[2], world, 'among the lights of the world');
  const flat = new Scene(), hill = mesh('hill'); flat.overrideMaterial = Object.assign(new MeshBasicMaterial(), { name: 'height' }); flat.add(hill);
  assert.equal(linked(gl, flat, cam), false); assert.equal(compiled.at(-1)[0], 'height', 'the material the scene is drawn with'); assert.equal(hill.material.name, 'hill'); link(); assert.equal(linked(gl, flat, cam), true);
  assert.equal(linked({}, new Object3D(), cam), true, 'a stand-in without a compiler');
}
console.log(`verify-pace-asks: ${draws} files draw a scene of their own, all of them ask`);
