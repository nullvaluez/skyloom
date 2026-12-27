import '../pace/give-back.js';
import { buffersOf, unpack } from './unpack.js';

self.onmessage = async ({ data: { id, kind, url } }) => {
  try {
    const out = await unpack(kind, url);
    self.postMessage({ id, out }, [...buffersOf(out)]);
  } catch (error) {
    self.postMessage({ id, error: String(error?.message ?? error) });
  }
};
