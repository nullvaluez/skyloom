/** FINISH LINE: build this worktree, shoot it and set every frame beside the published game.
 *
 *   node scripts/finish/judge.cjs --tag=m1-sky --shots="nycown@noon,rio@golden" [--size=wide] [--strip=...] [--no-build] [--keep]
 *
 * Every other option goes to shoot.cjs as it is. Frames land in .graphics-review/finish/int/<tag>/,
 * the pairs (published above or left, this build below or right) in its folder pairs/.
 * --no-build uses the last build, --keep leaves the server on --port (3490) for the next call.
 */
const { spawn, spawnSync, execFileSync } = require('node:child_process');
const fs = require('node:fs'), path = require('node:path');
const sharp = require('sharp');
const raw = process.argv.slice(2);
const args = Object.fromEntries(raw.map((s) => { const [k, ...v] = s.replace(/^--/, '').split('='); return [k, v.join('=') || true]; }));
const OWN = ['tag', 'no-build', 'keep', 'port', 'out'];
const port = args.port || 3490, tag = args.tag || 'look';
const repo = path.resolve(execFileSync('git', ['rev-parse', '--path-format=absolute', '--git-common-dir'], { cwd: __dirname, encoding: 'utf8' }).trim(), '..');
const review = path.join(repo, '.graphics-review', 'finish'), out = path.join(review, 'int', String(tag));
const here = path.resolve(__dirname, '..', '..');
const answers = () => fetch(`http://127.0.0.1:${port}/`).then((r) => r.ok, () => false);

function baseline(file) {
  const dirs = args.size === 'wide' ? ['wide'] : args.size === 'hd' ? ['small'] : ['world', 'nature', 'fleet'];
  return dirs.map((d) => path.join(review, 'baseline', d, file)).find((f) => fs.existsSync(f));
}
async function pair(file) {
  const before = baseline(file); if (!before) return;
  const wide = args.size === 'wide', W = wide ? 2560 : 1280;
  const [a, b] = await Promise.all([before, path.join(out, file)].map((f) => sharp(f).resize(W).toBuffer({ resolveWithObject: true })));
  const H = Math.max(a.info.height, b.info.height);
  await sharp({ create: { width: wide ? W : W * 2 + 8, height: wide ? H * 2 + 8 : H, channels: 3, background: '#000' } })
    .composite([{ input: a.data, left: 0, top: 0 }, { input: b.data, left: wide ? 0 : W + 8, top: wide ? H + 8 : 0 }])
    .jpeg({ quality: 92 }).toFile(path.join(out, 'pairs', file.replace('.png', '.jpg')));
}

(async () => {
  fs.mkdirSync(path.join(out, 'pairs'), { recursive: true });
  if (!args['no-build']) {
    const r = spawnSync(process.execPath, ['scripts/finish/slot.cjs', 'build', '--', 'npx', 'next', 'build'], { cwd: here, stdio: 'inherit' });
    if (r.status) process.exit(r.status);
  }
  let server = null;
  if (!await answers()) {
    server = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start', '-p', String(port)], { cwd: here, stdio: 'ignore', detached: !!args.keep });
    if (args.keep) server.unref();
    for (let i = 0; i < 60 && !await answers(); i++) await new Promise((r) => setTimeout(r, 1000));
    console.log(`server ${port} pid ${server.pid}`);
  } else if (!args['no-build']) console.log(`WARNING: a server was already on ${port}; it may serve an older build`);
  const pass = raw.filter((s) => !OWN.includes(s.replace(/^--/, '').split('=')[0]));
  const shot = spawnSync(process.execPath, ['scripts/finish/shoot.cjs', `--port=${port}`, `--out=${out}`, ...pass], { cwd: here, stdio: 'inherit' });
  if (server && !args.keep) server.kill();
  for (const f of fs.readdirSync(out).filter((n) => n.endsWith('.png'))) await pair(f);
  console.log(`PAIRS ${path.join(out, 'pairs')}`);
  process.exit(shot.status || 0);
})();
