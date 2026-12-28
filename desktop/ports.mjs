/** Hands of the workshop (lib/fly/finish/pace/workshop.js) beside the page of the desktop program, and in checks: a thread, or a process of its own as Electron's utility process is one. jobs: address of a module that exports `jobs`. */
import { fork } from 'node:child_process'; import { fileURLToPath } from 'node:url'; import { Worker } from 'node:worker_threads';
const HAND = fileURLToPath(new URL('./hand.mjs', import.meta.url));
const door = (on, postMessage, terminate) => { const port = { postMessage, terminate, onmessage: null, onerror: null }; let over = false; port.terminate = () => { over = true; terminate(); }; on('message', (data) => port.onmessage?.({ data })); on('error', (e) => { if (!over) port.onerror?.(e); }); on('exit', (code) => { if (!over) port.onerror?.(new Error(`ended with ${code}`)); }); return port; };
export function thread(jobs) { const w = new Worker(HAND, { argv: [String(jobs)], execArgv: process.execArgv }); return door((e, f) => w.on(e, f), (m, hand) => w.postMessage(m, hand), () => w.terminate()); }
/** What goes over is copied, never handed: a process has a memory of its own. */
export function child(jobs) { const p = fork(HAND, [String(jobs)], { serialization: 'advanced', stdio: ['ignore', 'inherit', 'inherit', 'ipc'] }); return door((e, f) => p.on(e, f), (m) => p.send(m), () => p.kill()); }
/** With Electron: utility(electron.utilityProcess, jobs). Not tried: Electron is not installed here. */
export function utility(utilityProcess, jobs) { const p = utilityProcess.fork(HAND, [String(jobs)]); return door((e, f) => p.on(e, f), (m) => p.postMessage(m), () => p.kill()); }
