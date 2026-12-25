import { AIR } from './air.js';
import { BLOCKS } from './blocks.js';
import { EARTH } from './earth.js';
import { factsOf, placeOf } from './index.js';
import { HOUSES } from './houses.js';
import { LIFE } from './life.js';
import { ROADS } from './roads.js';
import { SOUND } from './sound.js';
import { TOWERS } from './towers.js';
import { TREES } from './trees.js';
import { WATER } from './water.js';

/** Every subject of the atlas. For checks and tools: the game imports the one it needs. */
export const COLUMNS = { houses: HOUSES, towers: TOWERS, blocks: BLOCKS, roads: ROADS, earth: EARTH, trees: TREES, life: LIFE, water: WATER, air: AIR, sound: SOUND };
/** Everything the atlas knows about a point. */
export function recordOf(lat, lon) {
  const place = placeOf(lat, lon);
  return { ...place, ...Object.fromEntries(Object.entries(COLUMNS).map(([k, table]) => [k, factsOf(table, place)])) };
}
