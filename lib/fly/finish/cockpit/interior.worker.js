import { fetchAgain } from '../fetch-again.js';
import { unpackInterior } from './unpack.js';

/** Fetches and unpacks one interior away from the game's own thread. */
self.onmessage = async ({ data: url }) => {
  try {
    const file = await unpackInterior(await fetchAgain(url, 'arrayBuffer'));
    self.postMessage(file, [file.index.buffer, ...Object.values(file.arrays).map((a) => a.buffer)]);
  } catch (error) {
    self.postMessage({ error: String(error?.message ?? error) });
  }
};
