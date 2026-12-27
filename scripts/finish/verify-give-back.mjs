/** Every worker gives back what it does not need (lib/fly/finish/pace/give-back.js): a page and its workers share 4 GB of script memory, and over Cairo they were used up. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const root = fileURLToPath(new URL('../../', import.meta.url)), home = path.join(root, 'lib/fly/finish/pace/give-back.js'), files = [];
(function walk(dir) { for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const p = path.join(dir, e.name); if (e.isDirectory()) walk(p); else if (/\.worker\.m?js$/.test(e.name)) files.push(p); } })(path.join(root, 'lib'));
assert.ok(files.length > 20, `only ${files.length} workers found: this check looks in the wrong place`);
for (const f of files) {
  const m = fs.readFileSync(f, 'utf8').match(/^import (?:\{ giveBack \} from )?'([^']*give-back\.js)';/m);
  assert.ok(m && path.resolve(path.dirname(f), m[1]) === home, `${path.relative(root, f)} does not import give-back.js`);
}

// In a page's worker of Chrome: two seconds after the last word it asks once for what nobody can give; in the page, in node and elsewhere never.
const Real = globalThis.ArrayBuffer; let asked = [], timers = [], heard = [], n = 0;
const load = async (chrome, worker) => {
  asked = []; timers = []; heard = [];
  class Scope {} if (worker) globalThis.WorkerGlobalScope = Scope; else delete globalThis.WorkerGlobalScope;
  Object.setPrototypeOf(globalThis, worker ? Scope.prototype : Object.prototype);
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { userAgent: chrome ? 'Mozilla/5.0 Chrome/159.0.0.0 Safari/537.36' : 'Mozilla/5.0 Gecko/20100101 Firefox/150.0' } });
  globalThis.addEventListener = (kind, f) => heard.push(f); globalThis.postMessage = (...a) => asked.push(['said', ...a]);
  globalThis.setTimeout = (f, ms) => { timers.push({ f, ms, on: true }); return timers.length; }; globalThis.clearTimeout = (i) => { if (timers[i - 1]) timers[i - 1].on = false; };
  globalThis.ArrayBuffer = class { constructor(v) { asked.push(v); if (Scope.gives) return; throw new RangeError('Array buffer allocation failed'); } transfer() { asked.push('let go'); } };
  const m = await import(`${pathToFileURL(home).href}?${++n}`); return { ...m, Scope };
};
let w = await load(true, true); assert.equal(heard.length, 1); heard[0](); globalThis.postMessage('done', [1]);
assert.deepEqual(asked, [['said', 'done', [1]]], 'the answer goes out as it was'); assert.deepEqual(timers.map((t) => [t.ms, t.on]), [[2000, false], [2000, true]]);
timers[1].f(); assert.equal(asked[1], 31 * 2 ** 30); assert.equal(w.gaveBack.n, 1); w.giveBack(); assert.equal(w.gaveBack.n, 2);
// One that never rests: after an answer, but not after every one.
{ const now = performance.now; let t = now.call(performance) + 2600; performance.now = () => t; const was = timers.length; globalThis.postMessage('more'); assert.deepEqual(timers.slice(was).map((x) => x.ms), [2000, 0]); t += 100; globalThis.postMessage('more'); assert.deepEqual(timers.slice(was).map((x) => x.ms), [2000, 0, 2000]); performance.now = now; }
w.Scope.gives = true; w.giveBack(); assert.equal(asked.at(-1), 'let go'); const before = asked.length; w.giveBack(); assert.equal(asked.length, before, 'a browser that does give it is never asked again');
for (const [chrome, worker] of [[false, true], [true, false]]) { w = await load(chrome, worker); w.giveBack(); assert.equal(heard.length, 0); assert.equal(asked.length, 0); }
globalThis.ArrayBuffer = Real;
console.log(`PASS  give back: ${files.length} workers, two seconds after the last word, in Chrome's workers alone`);
process.exit(0);
