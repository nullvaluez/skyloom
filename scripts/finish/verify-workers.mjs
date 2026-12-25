/** A worker that reaches three.js dies in the built game ("window is not defined": the bundler takes three's own test for a window as true),
 *  and only there: node, the labs and the dev server run it. So a worker that reaches three, however far down its imports, must import
 *  lib/fly/finish/airports/worker-shim.js before anything else; best is not to reach it (put plain numbers into a *-kinds.js of their own).
 *    node scripts/finish/verify-workers.mjs [root of a worktree] */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = path.resolve(process.argv[2] ?? fileURLToPath(new URL('../../', import.meta.url)));
const files = []; for (const top of ['lib', 'components', 'hooks', 'workers', 'stores']) (function walk(dir) {
  if (!fs.existsSync(dir)) return;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const p = path.join(dir, e.name); if (e.isDirectory()) walk(p); else if (/\.(m?js|jsx)$/.test(e.name)) files.push(p); }
})(path.join(root, top));
const text = new Map(files.map((f) => [f, fs.readFileSync(f, 'utf8')]));
const find = (from, spec) => {
  if (!/^(\.|@\/)/.test(spec)) return null;
  const base = spec.startsWith('@/') ? path.join(root, spec.slice(2)) : path.resolve(path.dirname(from), spec);
  return [base, `${base}.js`, `${base}.mjs`, `${base}.jsx`, path.join(base, 'index.js')].find((p) => text.has(p)) ?? null;
};
const entries = new Set(files.filter((f) => /\.worker\.m?js$/.test(f)));
for (const [f, s] of text) for (const m of s.matchAll(/new (?:Shared)?Worker\(\s*new URL\(\s*['"]([^'"]+)['"]/g)) { const w = find(f, m[1]); if (w) entries.add(w); }
const shimmed = (f) => /^\s*import\s*['"][^'"]*worker-shim(\.js)?['"]/.test(text.get(f).replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, ''));
const short = (p) => path.relative(root, p).replaceAll('\\', '/'), bad = [];
for (const entry of entries) {
  if (shimmed(entry)) continue;
  const from = new Map([[entry, null]]), queue = [entry];
  while (queue.length) {
    const f = queue.shift(), s = text.get(f).replace(/\/\*[\s\S]*?\*\//g, '');
    for (const m of s.matchAll(/(?:^|[;\n])\s*(?:import|export)\b[^'";]*?from\s*['"]([^'"]+)['"]|(?:^|[;\n])\s*import\s*['"]([^'"]+)['"]/g)) {
      const spec = m[1] ?? m[2];
      if (/^(three$|three\/(?!examples\/jsm\/libs\/)|@react-three\/|postprocessing$)/.test(spec)) { const way = [spec]; for (let p = f; p; p = from.get(p)) way.unshift(short(p)); bad.push(way.join(' > ')); continue; }
      const next = find(f, spec); if (next && !from.has(next)) { from.set(next, f); queue.push(next); }
    }
  }
}
if (entries.size < 5) { console.log(`FAIL  only ${entries.size} workers found: this check looks in the wrong place`); process.exit(1); }
for (const b of bad) console.log('FAIL  ' + b);
if (bad.length) process.exit(1);
console.log(`PASS  ${entries.size} workers: none reaches three.js without the shim`);
