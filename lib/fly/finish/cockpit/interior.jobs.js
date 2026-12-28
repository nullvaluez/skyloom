import { fetchAgain } from '../fetch-again.js';
import { given } from '../pace/serve.js';
import { panesOf } from './panes.js';
import { unpackInterior } from './unpack.js';

/** For the workshop (finish/pace/workshop.js). */
export const jobs = { async interior({ url, pages, file: here }) { const file = await unpackInterior(here ?? await fetchAgain(url, 'arrayBuffer')); file.panes = panesOf(file, pages); return given(file, [file.index.buffer, ...Object.values(file.arrays).map((a) => a.buffer)]); } };
