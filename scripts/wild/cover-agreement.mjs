/** Does /api/land-cover's resampling give the tile the ESA map service gives? Compares real tiles, pixel by pixel.
 *
 *   node scripts/wild/cover-agreement.mjs <dir of <name>_<z>_<x>_<y>.png from the map service> [--fetch]
 *
 * --fetch asks the service (one request at a time, it limits) for the tiles in PLACES that the directory lacks.
 */
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import '../_node-register.mjs';
const { decodeWorldCover, worldCoverURL } = await import('../../lib/fly/world-cover.js');
const { landCoverBlock, landCoverTile } = await import('../../lib/fly/land-cover-tiles.js');
const { readLandCover } = await import('../../lib/fly/land-cover-source.mjs');
