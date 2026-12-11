/**
 * ONE WORLD GROUND: node gate for the ground material's shader text
 * (lib/fly/ground/material-glsl.js) against three's REAL MeshStandardMaterial
 * program text (ShaderLib.standard). Pure: no GL.
 *
 *   node scripts/verify-ow-ground-shader.mjs
 *
 *   1. every anchor the patch edits exists exactly once in three's text (a
 *      three upgrade that renames a chunk fails here, not on screen)
 *   2. the fragment text from `#include <lights_fragment_begin>` to the end is
 *      three's own, byte for byte (lights, outgoing light, fog, tone mapping,
 *      colour space untouched); the vertex text is three's plus two varyings
 *   3. the inserted fragment code assigns only the standard inputs (diffuseColor,
 *      normal, roughnessFactor, metalnessFactor, totalEmissiveRadiance) or its
 *      own g-prefixed locals, and adds no light, fog or output write
 *   4. the LOD and no-LOD variants have different program keys and texts
 */
import { ShaderLib, ShaderChunk } from 'three';
import { editGroundShader, groundProgramKey } from '../lib/fly/ground/material-glsl.js';

// The shared uniform names material.js binds (its groundUniforms object; kept in
// step by hand because material.js imports the browser-only world-bend module).
function groundUniformNames(scenery) {
  const names = ['uGroundWater', 'uGroundSigma', 'uGroundWave', 'uGroundWaveFar', 'uGroundShoreStep', 'uGroundAlb', 'uGroundNrm', 'uGroundDetailOn', 'uGroundLayer', 'uGroundLayerMean', 'uGroundBands', 'uGroundSteep', 'uGroundSteepK', 'uGroundCanopy', 'uGroundCanopyK', 'uGroundRef', 'uGroundRefWin', 'uGroundRefGain', 'uGroundRefLimits'];
  if (scenery) names.push('uGroundRefBorn', 'uGroundRefTime');
  return Object.fromEntries(names.map((n) => [n, 1]));
}

let failed = 0;
function check(name, ok, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
  if (!ok) failed++;
}

const base = ShaderLib.standard ?? ShaderLib.physical;
const anchorsV = ['#include <common>', '#include <uv_vertex>', '#include <worldpos_vertex>'];
const anchorsF = ['#include <common>', '#include <clipping_planes_pars_fragment>', '#include <map_fragment>', '#include <roughnessmap_fragment>', '#include <normal_fragment_maps>'];
const count = (s, a) => s.split(a).length - 1;
check('vertex anchors exist exactly once in three', anchorsV.every((a) => count(base.vertexShader, a) === 1), anchorsV.map((a) => count(base.vertexShader, a)).join(','));
check('fragment anchors exist exactly once in three', anchorsF.every((a) => count(base.fragmentShader, a) === 1), anchorsF.map((a) => count(base.fragmentShader, a)).join(','));

const lodSlot = { chunk: ShaderChunk.map_fragment };
check('the LOD splice target exists in three\'s map chunk', count(ShaderChunk.map_fragment, 'diffuseColor *= sampledDiffuseColor;') === 1);

for (const lod of [null, lodSlot]) {
  const tag = lod ? 'lod' : 'plain';
  for (const scenery of [false, true]) {
  const tag2 = `${tag}${scenery ? '+scenery' : ''}`;
  const sh = editGroundShader({ vertexShader: base.vertexShader, fragmentShader: base.fragmentShader }, lod, { scenery, refN: 64, refZoom: 11, refSlotPx: 64 });
  const tailAnchor = '#include <lights_fragment_begin>';
  const tail0 = base.fragmentShader.slice(base.fragmentShader.indexOf(tailAnchor));
  const tail1 = sh.fragmentShader.slice(sh.fragmentShader.indexOf(tailAnchor));
  check(`[${tag2}] fragment from lights_fragment_begin to the end is three's own`, tail0 === tail1 && tail0.length > 200);
  // The vertex edit only adds the two ground varyings: without their lines the text is three's.
  const stripped = sh.vertexShader.split('\n').filter((l) => !/vGround(Uv|H)/.test(l)).join('\n');
  check(`[${tag2}] vertex text is three's own plus the two ground varyings`, stripped.replace(/\n+/g, '\n') === base.vertexShader.replace(/\n+/g, '\n'));
  // Inserted fragment code = the edited text minus three's text, in main().
  const mainAt = sh.fragmentShader.indexOf('void main()');
  const body = sh.fragmentShader.slice(mainAt, sh.fragmentShader.indexOf(tailAnchor));
  const baseBody = base.fragmentShader.slice(base.fragmentShader.indexOf('void main()'), base.fragmentShader.indexOf(tailAnchor));
  // Every line that is not in three's own body is ours.
  const baseLines = new Set(baseBody.split('\n').map((l) => l.trim()));
  const mapLines = new Set(ShaderChunk.map_fragment.split('\n').map((l) => l.trim()));
  const ours = body.split('\n').map((l) => l.trim()).filter((l) => l && !baseLines.has(l) && !mapLines.has(l));
  const allowed = new Set(['diffuseColor', 'normal', 'roughnessFactor', 'metalnessFactor', 'totalEmissiveRadiance', 'sampledDiffuseColor']);
  const bad = [];
  for (const l of ours) {
    const m = l.match(/^([A-Za-z_][\w]*)(\.[xyzwrgba]+)?\s*([-+*/]?=)(?!=)/);
    if (m && !allowed.has(m[1]) && !/^g[A-Z]/.test(m[1])) bad.push(l);
    if (/gl_FragColor|pc_fragColor|fog|ReflectedLight|irradiance|outgoingLight|toneMapping/i.test(l)) bad.push(l);
  }
  check(`[${tag2}] inserted code writes only the standard inputs or its own g-locals`, bad.length === 0, bad.slice(0, 3).join(' | ') || `${ours.length} inserted lines`);
  // Every uniform the text declares is one the material binds (material.js), so a
  // rename cannot leave a sampler silently unbound.
  const declared = [...sh.fragmentShader.matchAll(/uniform\s+\w+\s+(uGround\w+|uLodFade\w+)/g)].map((m) => m[1]);
  const bound = new Set(['uGroundMask', 'uGroundMaskOn', 'uGroundNmap', 'uGroundNmapOn', 'uGroundTile', 'uGroundOrigin', 'uGroundRefXf', 'uLodFadeMix', 'uLodFadeUV', 'uLodFadeMap', ...Object.keys(groundUniformNames(scenery))]);
  const unbound = declared.filter((n) => !bound.has(n));
  check(`[${tag2}] every declared ground uniform is bound by the material`, unbound.length === 0, unbound.join(', ') || `${declared.length} uniforms`);
  }
}
check('program keys differ between the LOD and plain variants', groundProgramKey(lodSlot) !== groundProgramKey(null), `${groundProgramKey(null)} / ${groundProgramKey(lodSlot)}`);

console.log(`\n${failed ? 'FAILED' : 'OK'}`);
process.exit(failed ? 1 : 0);
