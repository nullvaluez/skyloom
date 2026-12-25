import { ShaderChunk } from 'three';
import { ultraActive, ultraLive } from './ultra-cpu.js';

// Streaming creates many independent materials with the exact same GLSL.
// Retain one terrain expansion and one replacement per cascade include.
// No material, renderer, program, texture snapshot or input uniforms here.
export const sourceCounts = { surfaces: 0, surfaceHits: 0, includes: 0, includeHits: 0 };
const surfaces = new Map(); // by variant: the ground and its twin
const includes = new Map();

// This stage runs *after* the tile's original hook and material-local ground
// binding. Its only additional bindings are the shared, live uniform cells
// from the surface modules. Record those in a fresh dictionary on a miss.
// Never copy a tile's own uniforms or cache the shader passed in by Three.
export function expandSurface(shader, build, variant, seaRegion, seaArgs, ground, cinema) {
  if (!ultraLive || !ultraActive.glsl || !cinema) {
    build(shader, seaRegion, seaArgs, ground, cinema);
    return;
  }
  sourceCounts.surfaces++;
  const { vertexShader, fragmentShader } = shader;
  const lighting = ShaderChunk.lights_physical_pars_fragment;
  let surface = surfaces.get(variant);
  if (surface && surface.vertexShader === vertexShader && surface.fragmentShader === fragmentShader &&
      surface.lighting === lighting && surface.variant === variant && surface.ground === ground &&
      surface.seaRegion === seaRegion && surface.seaArgs === seaArgs) {
    sourceCounts.surfaceHits++;
  } else {
    const result = { vertexShader, fragmentShader, uniforms: {} };
    build(result, seaRegion, seaArgs, ground, cinema);
    // Publish only after every anchor check and transformation succeeded.
    surfaces.set(variant, (surface = { vertexShader, fragmentShader, lighting, variant, seaRegion, seaArgs, ground, result }));
  }
  const { result } = surface;
  shader.vertexShader = result.vertexShader;
  shader.fragmentShader = result.fragmentShader;
  Object.assign(shader.uniforms, result.uniforms);
}

// Both inputs are compared as strings, after any directional callback.
// A changed chunk or hook result cannot reuse a previous expansion.
export function expandCascade(source, anchor, replacement) {
  if (!ultraLive || !ultraActive.glsl) return source.replace(anchor, replacement);
  sourceCounts.includes++;
  const saved = includes.get(anchor);
  if (saved && saved.source === source && saved.replacement === replacement) {
    sourceCounts.includeHits++;
    return saved.output;
  }
  const output = source.replace(anchor, replacement);
  includes.set(anchor, { source, replacement, output });
  return output;
}
