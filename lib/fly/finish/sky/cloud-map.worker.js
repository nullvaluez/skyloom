import '../pace/give-back.js';
import { packCloudMap } from './cloud-map.js';

const map = packCloudMap(), { edge, cells, top, tops } = map.cpu;
postMessage(map, [map.texels.buffer, edge.buffer, cells.buffer, top.buffer, tops.buffer]);
