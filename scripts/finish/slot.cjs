/** FINISH LINE: room for heavy work on this PC, shared by every worktree.
 *
 *   node scripts/finish/slot.cjs build -- npx next build
 *   node scripts/finish/slot.cjs blender -- "C:/Program Files/Blender Foundation/Blender 5.0/blender.exe" --background --python x.py
 *
 * A command waits for a free slot of its kind and for enough free memory (Windows refuses
 * allocations at the commit limit, long before the RAM is full), then runs with the slot held.
 * The capture tools take their gpu slots themselves through take().
 */
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), { execFileSync, spawn } = require('node:child_process');
// Windows grows its page file by itself (it had 360 GB of disk to do so on 24 December), but slowly: at 3 GB free other programs already failed to start.
// So one job's whole appetite must be free, and enough real memory that nothing starts to page.
// A light bake on the card (`slot.cjs gpu -- blender ...`) has a line of its own: the captures leave half of the card idle, and thirty of them wait.
const KINDS = { gpu: { slots: 3, freeGB: 6 }, bake: { slots: 1, freeGB: 5 }, build: { slots: 2, freeGB: 5 }, blender: { slots: 2, freeGB: 5 } }, REAL_GB = 4;
const STALE_MS = 12 * 60000, WAIT_MS = 4 * 60 * 60000;
const root = process.env.FINISH_LOCKS || path.join(path.resolve(execFileSync('git', ['rev-parse', '--path-format=absolute', '--git-common-dir'], { cwd: __dirname, encoding: 'utf8' }).trim(), '..'), '.graphics-review', 'finish-locks');
const held = [];

/** While somebody works or plays on this PC: finish-locks/easy.json, { "gpu": 1, "build": 1, "blender": 1, "fps": 30 }. Fewer slots, all at idle priority, and pages that draw no more than so many pictures a second. */
function easy() { try { return JSON.parse(fs.readFileSync(path.join(root, 'easy.json'), 'utf8')); } catch { return {}; } }
function calm(fps) {
  const { chromium } = require('playwright'), launch = chromium.launch;
  const slow = (gap) => {
    const raf = window.requestAnimationFrame.bind(window), wait = new Map(); let id = 0, on = false, next = 0;
    const tick = (t) => { if (t < next - 2) return raf(tick); next = Math.max(next + gap, t); const now = [...wait.values()]; wait.clear(); on = false; for (const f of now) f(t); };
    window.requestAnimationFrame = (f) => { wait.set(++id, f); if (!on) { on = true; raf(tick); } return id; };
    window.cancelAnimationFrame = (i) => { wait.delete(i); };
  };
  chromium.launch = async function (...o) {
    const browser = await launch.apply(this, o);
    for (const make of ['newPage', 'newContext']) { const was = browser[make]; browser[make] = async function (...a) { const made = await was.apply(this, a); await made.addInitScript(slow, 1000 / fps); return made; }; }
    return browser;
  };
}

/** Which program held a picture (lib/fly/finish/pace/links.js) stands in the log of every capture: the first dozen a page. */
function listen() {
  const { chromium } = require('playwright'), tell = (page) => { let n = 0; page.on('console', (m) => { const t = m.text(); if (/^held(?: \d+ ms by|:) /.test(t) && (++n <= 12 || /ten seconds/.test(t))) console.log(`  ${t}`); }); return page; };
  const { launch, launchPersistentContext } = chromium, context = (c) => { c.pages().forEach(tell); c.on('page', tell); return c; };
  chromium.launch = async function (...o) {
    const browser = await launch.apply(this, o), { newContext } = browser;
    browser.newContext = async function (...a) { return context(await newContext.apply(this, a)); }; // newPage() comes through here as well
    return browser;
  };
  chromium.launchPersistentContext = async function (...o) { return context(await launchPersistentContext.apply(this, o)); };
}

/** What easy.json asks of this process. page: it opens browser pages itself. */
function gentle(page = true) { if (page) try { listen(); } catch { /* no browser in this one */ } const { fps } = easy(); if (!fps) return; os.setPriority(os.constants.priority.PRIORITY_LOW); if (page) try { calm(fps); } catch { /* no browser in this one */ } }

/** Free commit in GB, asked once in six seconds for all who wait. */
function freeCommitGB() {
  if (process.platform !== 'win32') return Infinity;
  const note = path.join(root, 'memory.txt');
  try { if (Date.now() - fs.statSync(note).mtimeMs < 6000) return Number(fs.readFileSync(note, 'utf8')) || Infinity; } catch { /* nobody has asked yet */ }
  try { fs.utimesSync(note, new Date(), new Date()); } catch { /* first one */ }
  try {
    const gb = Number(execFileSync('powershell', ['-NoProfile', '-Command', '(Get-CimInstance Win32_OperatingSystem).FreeVirtualMemory'], { encoding: 'utf8' })) / 1048576;
    fs.writeFileSync(note, String(gb)); return gb;
  } catch { return Infinity; }
}
const names = () => fs.readdirSync(root).filter(n => /slot-|gate/.test(n));
const alive = pid => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };
const drop = p => { try { fs.rmSync(p, { recursive: true, force: true }); } catch { /* already gone */ } };
// A lock is a folder with its owner's process id in it, so that a job somebody killed frees its room at once.
function lock(p) { try { fs.mkdirSync(p); } catch { return false; } held.push(p); try { fs.writeFileSync(path.join(p, String(process.pid)), ''); } catch { /* the age of the folder still counts */ } return true; }
function sweep() { for (const n of names()) { const p = path.join(root, n); if (held.includes(p)) continue; try { const pid = Number(fs.readdirSync(p)[0]); if ((pid && !alive(pid)) || Date.now() - fs.statSync(p).mtimeMs > STALE_MS) drop(p); } catch { /* another process released it */ } } }

// First come, first served: who waits leaves a ticket with its time and process id, and only the oldest one still alive may take a slot.
function myTurn(kind, mine) {
  const line = fs.readdirSync(root).filter(n => n.startsWith(`wait-${kind}-`)).sort();
  for (const n of line) { if (n === mine) return true; if (alive(Number(n.split('-').pop()))) return false; drop(path.join(root, n)); }
  return true;
}

async function take(kind, all = false) {
  const { freeGB } = KINDS[kind]; fs.mkdirSync(root, { recursive: true }); let said = '';
  const ticket = `wait-${kind}-${process.env.SLOT_FIRST ? 0 : Date.now()}-${process.pid}`; fs.writeFileSync(path.join(root, ticket), ''); held.push(path.join(root, ticket));
  const at = n => path.join(root, `${kind === 'gpu' ? '' : kind + '-'}${n}`), gate = at('gate');
  for (const t0 = Date.now(); Date.now() - t0 < WAIT_MS;) {
    sweep(); let why = `a ${kind} slot`;
    // One job at a time gathers all slots, and single jobs stand back meanwhile: two half-served ones would wait for each other for ever.
    const through = all ? held.includes(gate) || lock(gate) : !fs.existsSync(gate) && !(kind === 'bake' && fs.existsSync(path.join(root, 'gate'))) && myTurn(kind, ticket);
    const slots = all && easy()[kind] !== 0 ? KINDS[kind].slots : Math.min(KINDS[kind].slots, easy()[kind] ?? 9);
    for (let i = 0; through && i < slots; i++) {
      const p = at(`slot-${i}`); if (held.includes(p)) continue;
      // Someone must be able to run: with nothing else in progress, low memory does not hold a job back.
      const free = freeCommitGB(), real = os.freemem() / 1073741824;
      if ((free < freeGB || real < REAL_GB) && names().some(n => !held.includes(path.join(root, n)))) { why = `memory (${free.toFixed(1)} GB of commit free, ${freeGB} needed; ${real.toFixed(1)} GB real, ${REAL_GB} needed)`; break; }
      if (lock(p) && held.filter(h => h !== path.join(root, ticket)).length >= (all ? slots + 1 : 1)) { drop(path.join(root, ticket)); held.splice(held.indexOf(path.join(root, ticket)), 1); gentle(kind === 'gpu'); return; }
    }
    if (said !== why.split(' (')[0]) { said = why.split(' (')[0]; console.log(`waiting for ${why}`); }
    await new Promise(r => setTimeout(r, 2000));
  }
  throw Error(`no ${kind} slot within four hours`);
}
function release() { for (const p of held.splice(0)) drop(p); }
setInterval(() => { for (const p of held) try { fs.utimesSync(p, new Date(), new Date()); } catch { /* swept */ } }, 60000).unref();
process.on('exit', release);
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => process.exit(130));
module.exports = { take, release, gentle };

if (require.main === module) {
  const [asked, sep, cmd, ...rest] = process.argv.slice(2), kind = asked === 'gpu' && [cmd, ...rest].some((w) => /blender/i.test(w ?? '')) ? 'bake' : asked;
  if (!KINDS[kind] || sep !== '--' || !cmd) { console.error(`usage: slot.cjs ${Object.keys(KINDS).join('|')} -- command args`); process.exit(2); }
  take(kind).then(() => {
    const quote = s => (/[\s"]/.test(s) ? `"${s.replaceAll('"', '\\"')}"` : s);
    // npx and other .cmd shims need a shell on Windows.
    const child = spawn([cmd, ...rest].map(quote).join(' '), { stdio: 'inherit', shell: true });
    child.on('exit', code => process.exit(code ?? 1));
  }).catch(e => { console.error(e.message); process.exit(1); });
}
