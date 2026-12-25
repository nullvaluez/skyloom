import { Group } from 'three';

/**
 * The sheet is blended over the land, so the picture's alpha (what share of a pixel's light a cloud's shade cannot take, ../image/chunk.js)
 * stays the land's. That land has a relief the paving has not: in a low sun one half of it turns away from the light, and concrete under a
 * cloud was black rock with white flakes. terrain.js makes the normals of the land shorter where a sheet covers it, and there it is lit as level.
 * Off until the game has shown it (airports/PROGRESS.md); window.__flyAirfieldLevel = true before the page loads turns it on.
 */
export const LEVEL_ON = globalThis.window?.__flyAirfieldLevel === true;
export const LEVEL_DECL = 'varying float vAirfield;';
export const LEVEL_VERTEX = 'vAirfield = 1. - smoothstep(.55, .95, length(normal));';
export const LEVEL_NORMAL = 'if (vAirfield > 0.) normal = normalize(mix(normal, normalize((viewMatrix * vec4(0., 1., 0., 0.)).xyz), vAirfield));';

/** Stands where LivingAirports stood in EarthSurfaceLayer: airports draw their own paving now (sheet-shader.js). */
export const noPavement = () => ({ group: new Group(), stats: { tiles: 0, draws: 0, triangles: 0, nearPending: 0, nearHiddenPending: 0, mappedPolygons: 0, inferredWidths: 0 }, update() {}, dispose() {} });
