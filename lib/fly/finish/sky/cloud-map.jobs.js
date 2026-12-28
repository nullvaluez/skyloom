import { given } from '../pace/serve.js';
import { packCloudMap } from './cloud-map.js';

/** For the workshop (finish/pace/workshop.js). */
export const jobs = { pack() { const map = packCloudMap(), { edge, cells, top, tops } = map.cpu; return given(map, [map.texels.buffer, edge.buffer, cells.buffer, top.buffer, tops.buffer]); } };
