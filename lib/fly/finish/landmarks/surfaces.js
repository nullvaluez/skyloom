/**
 * What landmarks are made of. Pure data, for the shape scripts (art/finish/landmarks) and the material.
 * The pictures are drawn by art/finish/landmarks/sheets.py and packed to public/finish/landmarks/sheets.
 *
 * FACADES carry windows, read in bays and storeys, with the same columns as the city's families
 * (finish/city/families.js): bay and storey in metres; glass: mirror square on, light through the pane, pane tilt,
 * own shade; window: bottom, top, panes a bay; belt: none; use: 2 offices, 1 homes, 0 nobody at night.
 * like: drawn on the sheet of another one.
 * The first is the city's own masonry: glass shows it as the block across the street.
 * PLAIN sheets are read in metres and repeat every `size`. bump: how deep the relief looks.
 */
const never = [1, 9, 9, 250];
export const FACADES = [
  { name: 'ny_masonry', bay: 3.2, storey: 3.6, glass: [0.10, 0.62, 0.025, 1], window: [0.24, 0.81, 1], belt: [11, 3, 4, 12], use: 1 },
  { name: 'curtain', bay: 3.0, storey: 4.0, glass: [0.30, 0.30, 0.013, 0.8], window: [0.14, 0.845, 2], belt: never, use: 2 },
  { name: 'deco', bay: 2.9, storey: 3.65, glass: [0.11, 0.62, 0.025, 1.1], window: [0.28, 1, 1], belt: never, use: 2 },
  { name: 'esb', bay: 2.2, storey: 3.6, glass: [0.12, 0.60, 0.022, 1], window: [0.25, 0.85, 1], belt: never, use: 2 },
  { name: 'chrysler', bay: 2.55, storey: 3.55, glass: [0.11, 0.60, 0.022, 1], window: [0.28, 0.84, 1], belt: never, use: 2 },
  { name: 'owtc', bay: 3.05, storey: 4.063, glass: [0.42, 0.26, 0.004, 0.1], window: [0.25, 0.99, 2], belt: never, use: 2 },
  { name: 'owtcbase', bay: 3.05, storey: 4.4, glass: [0.22, 0.10, 0.02, 0.6], window: [0.05, 0.95, 5], belt: never, use: 0 },
  { name: 'park432', bay: 4.75, storey: 4.72, glass: [0.14, 0.45, 0.006, 1.2], window: [0.19, 0.81, 1], belt: never, use: 1 },
  { name: 'citi', bay: 3.0, storey: 3.87, glass: [0.16, 0.45, 0.010, 0.5], window: [0.45, 0.95, 2], belt: never, use: 2 },
  { name: 'homeglass', bay: 3.2, storey: 3.3, glass: [0.205, 0.42, 0.008, 0.5], window: [0.11, 0.99, 3], belt: never, use: 1 },
  { name: 'burj', bay: 2.8, storey: 3.6, glass: [0.46, 0.30, 0.005, 0.5], window: [0.29, 0.99, 2], belt: never, use: 1 },
  { name: 'sailside', bay: 3.6, storey: 7.0, glass: [0.22, 0.45, 0.012, 1], window: [0.14, 0.96, 3], belt: never, use: 1 },
  { name: 'leveque', bay: 2.35, storey: 3.55, glass: [0.11, 0.62, 0.025, 1.1], window: [0.29, 0.81, 2], belt: never, use: 1 },
  { name: 'rhodes', bay: 1.83, storey: 3.9, glass: [0.13, 0.35, 0.010, 1.2], window: [0.30, 0.91, 1], belt: never, use: 2 },
  { name: 'huntington', bay: 2.9, storey: 3.95, glass: [0.15, 0.42, 0.012, 0.7], window: [0.27, 0.73, 2], belt: never, use: 2 },
  { name: 'nationwide', bay: 1.52, storey: 3.75, glass: [0.14, 0.38, 0.010, 1.4], window: [0.25, 0.89, 1], belt: never, use: 2 },
  { name: 'gothic', bay: 4.0, storey: 5.6, glass: [0.10, 0.62, 0.025, 1], window: [0.27, 0.84, 4], belt: never, use: 1 },
  { name: 'diagrid', bay: 2.5, storey: 4.15, glass: [0.26, 0.32, 0.003, 0.4], window: [0.04, 0.99, 1], belt: never, use: 2 },
  { name: 'diagriddark', like: 'diagrid', bay: 2.5, storey: 4.15, glass: [0.15, 0.16, 0.003, 0.4], window: [0.04, 0.99, 1], belt: never, use: 2 },
  { name: 'flats', bay: 3.6, storey: 3.4, glass: [0.15, 0.50, 0.012, 1.2], window: [0.29, 0.87, 2], belt: never, use: 1 },
  { name: 'willis', bay: 4.572, storey: 3.92, glass: [0.18, 0.26, 0.008, 0.9], window: [0.30, 0.93, 3], belt: never, use: 2 },
  { name: 'hancock', like: 'willis', bay: 4.572, storey: 3.2, glass: [0.16, 0.34, 0.010, 1], window: [0.30, 0.93, 3], belt: never, use: 1 },
  { name: 'curtain_fin', bay: 3.0, storey: 3.72, glass: [0.42, 0.28, 0.004, 0.6], window: [0.2, 1, 3], belt: never, use: 1 },
];
export const PLAIN = [
  { name: 'plain', size: 1, bump: 0 },
  { name: 'ashlar', size: 8, bump: 1 },
  { name: 'limestone', size: 6, bump: 0.8 },
  { name: 'brickwork', size: 4, bump: 0.8 },
  { name: 'steelwork', size: 4, bump: 1 },
  { name: 'steel', size: 2.4, bump: 0 },
  { name: 'floorbeams', size: 4.572, bump: 1 },
  { name: 'road', size: 24, bump: 0.3 },
  { name: 'planks', size: 3, bump: 0.8 },
  { name: 'stainless', size: 2.4, bump: 1 },
  { name: 'metal', size: 3, bump: 0.7 },
  { name: 'louvres', size: 4, bump: 1 },
  { name: 'concrete', size: 8, bump: 1 },
  { name: 'truss', size: 4.572, bump: 0, holes: true },
  { name: 'lampglass', size: 1, bump: 0 },
  { name: 'roof_gravel', size: 8, bump: 0 },
  { name: 'roof_membrane', size: 8, bump: 0 },
  { name: 'lacing', size: 1, bump: 0, holes: true },
  { name: 'warren', size: 1, bump: 0, holes: true },
  { name: 'lattice', size: 1, bump: 0, holes: true },
  { name: 'xbrace', size: 1, bump: 0, holes: true },
  { name: 'track', size: 3.6, bump: 1 },
  { name: 'copper', size: 6, bump: 1 },
  { name: 'panes', size: 3, bump: 0 },
  { name: 'soapstone', size: 3, bump: 0.6 },
  { name: 'rock', size: 16, bump: 3 },
  { name: 'seats', size: 6, bump: 0 },
  { name: 'pitch', size: 20, bump: 0 },
  { name: 'cloth', size: 6, bump: 0 },
  { name: 'sails', size: 1, bump: 0 },
  { name: 'shellribs', size: 1, bump: 2 },
  { name: 'granite', size: 4, bump: 0.6 },
  { name: 'glassweb', size: 1, bump: 0 },
];
export const facadeIndex = Object.fromEntries(FACADES.map((f, i) => [f.name, i]));
export const plainIndex = Object.fromEntries(PLAIN.map((f, i) => [f.name, i]));

/** Bytes of one vertex on the wire: position in 5 mm steps (3 x int32), normal, uv, tint, A, B, light. */
export const STRIDE = 36;
export const BLOCK = 16384; // vertices packed together: what the game unpacks and sends in one step
export const POSITION_UNIT = 0.005, UV_UNIT = 1 / 256;
/** Vertex byte A.z. */
export const KIND = { plain: 0, wall: 1, raised: 2, glow: 3 };
/** Light groups of a landmark: floodlight, crown, accent. Bytes hold the square root of light / LIGHT_MAX. */
export const LIGHT_MAX = 4;
