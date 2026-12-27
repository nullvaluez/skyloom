import '../pace/give-back.js';
import { fetchAgain } from '../fetch-again.js';
import { panesOf } from './panes.js';
import { unpackInterior } from './unpack.js';

/** Fetches and unpacks one interior away from the game's own thread. */
self.onmessage = async ({ data: { url, pages } }) => {
  try {
    const file = await unpackInterior(await fetchAgain(url, 'arrayBuffer'));
    file.panes = panesOf(file, pages);
    self.postMessage(file, [file.index.buffer, ...Object.values(file.arrays).map((a) => a.buffer)]);
  } catch (error) {
    self.postMessage({ error: String(error?.message ?? error) });
  }
};
