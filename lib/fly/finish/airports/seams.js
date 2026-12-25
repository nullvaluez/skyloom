import { Group } from 'three';

/** Stands where LivingAirports stood in EarthSurfaceLayer: airports draw their own paving now (sheet-shader.js). */
export const noPavement = () => ({ group: new Group(), stats: { tiles: 0, draws: 0, triangles: 0, nearPending: 0, nearHiddenPending: 0, mappedPolygons: 0, inferredWidths: 0 }, update() {}, dispose() {} });
