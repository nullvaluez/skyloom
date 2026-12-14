import { Vector4 } from 'three';
import { airportFrame } from '../operations-airports.js';
import { runwayFlightOn } from '../runway-flight.js';

// A coarse triangle can span the entire runway without having a vertex on
// it. Keep the underlying terrain outside the *opaque* replacement, including
// during a parent/child LOD handover. Both use the pre-bend world frame.
const axis = new Vector4(), extent = new Vector4();
let owner = null;
export function syncGradeMask(field, anchor) {
  if (!field) { extent.x=0; owner=null; return; }
  const a = field.flightAirport;
  const r = field.activeRunway;
  if (!r || field.state!=='ready') return;
  owner=field;
  const f = field.gradeFrame ??= airportFrame(a);
  axis.set(f.x-anchor.x, f.z-anchor.z, f.ux, f.uz);
  extent.set(f.length*f.k, (r.halfW+r.shoulder)*field.site.k, a.a.elevation, a.b.elevation);
}
export function releaseGradeMask(field) {
  if (owner===field) syncGradeMask(null);
}

export function addGradeMask(material) {
  if (!runwayFlightOn()) return;
  const compile=material.onBeforeCompile, key=material.customProgramCacheKey;
  material.customProgramCacheKey = () => key.call(material)+'|runway-cut-1';
  material.onBeforeCompile = function(shader, renderer) {
    compile.call(this,shader,renderer);
    if (!shader.fragmentShader.includes('varying vec2 vEarthFlat;')) return;
    shader.uniforms.uStripAxis={value:axis};
    shader.uniforms.uStripSize={value:extent};
    shader.fragmentShader = shader.fragmentShader
      .replace('varying vec2 vEarthFlat;', 'varying vec2 vEarthFlat;\nuniform vec4 uStripAxis, uStripSize;')
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        if (uStripSize.x > 0.) {
          vec2 d = vEarthFlat - uStripAxis.xy;
          float s = dot(d, uStripAxis.zw);
          float c = dot(d, vec2(-uStripAxis.w,uStripAxis.z));
          if (s > .05 && s < uStripSize.x-.05 && abs(c) < uStripSize.y-.05 &&
              vEarthHeight > mix(uStripSize.z,uStripSize.w,s/uStripSize.x)-.1) discard;
        }`);
  };
}
