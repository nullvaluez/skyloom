/** A hand of the workshop outside the browser: it serves the jobs of the module it is told, over whatever joins it to its asker. */
import { register } from 'node:module'; import { parentPort } from 'node:worker_threads'; import { fileURLToPath } from 'node:url'; import fs from 'node:fs';
const resolve = new URL('../scripts/_node-resolve.mjs', import.meta.url); if (fs.existsSync(fileURLToPath(resolve))) register(resolve.href, import.meta.url); // the game's own import paths; a packed program brings its jobs bundled
const { serve } = await import('../lib/fly/finish/pace/serve.js'), { jobs } = await import(process.argv.at(-1));
const port = parentPort ? { send: (m, hand) => parentPort.postMessage(m, hand), hear: (f) => parentPort.on('message', f) } : process.parentPort ? { send: (m) => process.parentPort.postMessage(m), hear: (f) => process.parentPort.on('message', ({ data }) => f(data)) } : { send: (m) => process.send(m), hear: (f) => process.on('message', f) };
if (!parentPort && process.send) process.on('disconnect', () => process.exit(0));
serve(jobs, { port });
