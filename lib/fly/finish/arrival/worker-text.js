import { EARTH, LAND, LIT, NX, NY, PUFFS, SKY, STREET, STREET_V, TOP, WAYS } from './fall-earth.js';
import { BOX, BOX_V, CLOUD, CRAFT, CRAFT_V, VEIL } from './fall-air.js';
import { fall } from './fall.js';
import { streets } from './fall-streets.js';
import { START } from './first-earth.js';

/** A shader without its comments and spaces. */
const small = (text) => text.replace(/[ \t]*\/\/[^\n]*/g, '').replace(/\n\s+/g, '\n').replace(/\n(?!#)/g, (m, i, all) => (/^#[^\n]*$/.test(all.slice(all.lastIndexOf('\n', i - 1) + 1, i)) ? '\n' : ''));
/** The worker as text: it stands in the HTML and runs before any file of the game has come. */
export const workerText = () => `(${fall.toString()})(self,${JSON.stringify({ LAND, TOP, NX, NY, SKY, LIT, WAYS, PUFFS, START, ...Object.fromEntries(Object.entries({ EARTH, BOX, BOX_V, CLOUD, CRAFT, CRAFT_V, STREET, STREET_V, VEIL }).map(([k, v]) => [k, small(v)])) })},${streets.toString()})`;
