/** PACE: whose code is it? Reads a CPU profile through the source maps of the build it ran (FLY_SOURCE_MAPS=1). Used by pace.cjs and pace-visit.cjs. */
const fs = require('node:fs'), path = require('node:path'), { AnyMap, originalPositionFor } = require('@jridgewell/trace-mapping'), root = path.resolve(__dirname, '../..');
const maps = new Map(), sources = new Map();
/** file:line of a frame in our own source, through the source maps of the build it ran. */
function place(cf, dir) {
  const file = cf.url.split('/').pop().split('?')[0];
  if (!file.endsWith('.js')) return null;
  if (!maps.has(file)) { let t = null; try { const name = /sourceMappingURL=(\S+\.map)/.exec(fs.readFileSync(path.join(dir, file), 'utf8').slice(-300))[1]; t = new AnyMap(JSON.parse(fs.readFileSync(path.join(dir, name), 'utf8'))); } catch { /* no map */ } maps.set(file, t); }
  const t = maps.get(file); if (!t) return null;
  const o = originalPositionFor(t, { line: cf.lineNumber + 1, column: cf.columnNumber });
  if (!o.source) return null;
  return { file: decodeURIComponent(o.source).replace(/^turbopack:\/\/\/(\[project\]\/)?/, '').replace(/^.*node_modules\//, 'nm:'), line: o.line, name: o.name };
}
const text = (p) => { if (!p || p.file.startsWith('nm:')) return ''; if (!sources.has(p.file)) { let s = []; try { s = fs.readFileSync(path.join(root, p.file), 'utf8').split('\n'); } catch { /* generated */ } sources.set(p.file, s); } return (sources.get(p.file)[p.line - 1] || '').trim().slice(0, 70); };

function analyse(profile, frames, dir) {
  const byId = new Map(profile.nodes.map((n) => [n.id, n])), parent = new Map();
  for (const n of profile.nodes) for (const c of n.children || []) parent.set(c, n.id);
  const label = new Map(), fileOf = new Map();
  for (const n of profile.nodes) {
    const cf = n.callFrame, p = place(cf, dir);
    fileOf.set(n.id, p ? p.file : cf.url ? cf.url.split('/').pop().slice(0, 24) : cf.functionName);
    label.set(n.id, p ? `${cf.functionName || '(anon)'}  ${p.file}:${p.line}${cf.functionName ? '' : '  ' + text(p)}` : `${cf.functionName || '(anon)'}${cf.url ? '  ' + cf.url.split('/').pop().slice(0, 24) + ':' + cf.lineNumber + ':' + cf.columnNumber : ''}`);
  }
  const self = new Map(); profile.samples.forEach((id, i) => self.set(id, (self.get(id) || 0) + Math.max(0, profile.timeDeltas[i] || 0)));
  const add = (m, k, v) => m.set(k, (m.get(k) || 0) + v), fn = new Map(), file = new Map(), incl = new Map(), inclFile = new Map();
  let idle = 0, all = 0;
  for (const [id, us] of self) {
    all += us; if (byId.get(id).callFrame.functionName === '(idle)') { idle += us; continue; }
    add(fn, label.get(id), us); add(file, fileOf.get(id), us);
    const seen = new Set(), seenF = new Set();
    for (let q = id; q; q = parent.get(q)) { const l = label.get(q), f = fileOf.get(q); if (!seen.has(l)) { seen.add(l); add(incl, l, us); } if (!seenF.has(f)) { seenF.add(f); add(inclFile, f, us); } }
  }
  const per = (us) => (us / 1000 / frames).toFixed(2).padStart(7);
  return { byId, parent, label, fileOf, busy: (all - idle) / 1000 / frames, print(top) {
    const list = (title, m, n) => { console.log(title); [...m].sort((a, b) => b[1] - a[1]).slice(0, n).forEach(([k, v]) => console.log(per(v), k)); };
    list('SELF by file, ms a frame', file, 40); list('SELF by function', fn, top); list('INCLUSIVE by function', incl, top * 2); list('INCLUSIVE by file', inclFile, 60);
  } };
}

/** What the thread did between two moments (ms on the page's clock; t0: the profile's own start on it): the longest chain of names, outermost first. */
function between(A, profile, t0, from, to, share = 0.2, most = 12) {
  const incl = new Map(); let t = t0, sum = 0;
  profile.samples.forEach((id, i) => { const d = (profile.timeDeltas[i] || 0) / 1000; t += d; if (t < from || t > to) return; sum += d; const seen = new Set(); for (let q = id; q; q = A.parent.get(q)) { const l = A.label.get(q); if (!seen.has(l)) { seen.add(l); incl.set(l, (incl.get(l) || 0) + d); } } });
  return [...incl].filter(([k, v]) => !/^\(root\)/.test(k) && v > sum * share).sort((a, b) => b[1] - a[1]).slice(0, most).map(([k, v]) => [Math.round(v), k]);
}
/** When the profile began on the page's clock: the page ran a function of this name at that moment, and its first sample is in there. */
function startOf(profile, name, ranAt) {
  const ids = new Set(profile.nodes.filter((n) => n.callFrame.functionName === name).map((n) => n.id)); let t = 0;
  for (let i = 0; i < profile.samples.length; i++) { t += (profile.timeDeltas[i] || 0) / 1000; if (ids.has(profile.samples[i])) return ranAt - t; }
  return ranAt - t;
}
/** The lines of our own code in an error's stack, innermost first. */
const asked = (stack, dir) => [...String(stack).matchAll(/at (?:(\S+) \()?(\S+?\.js)[^:\s]*:(\d+):(\d+)\)?/g)].map(([, fn, url, line, col]) => [fn, place({ url, lineNumber: line - 1, columnNumber: col - 1 }, dir)]).filter(([, p]) => p && !p.file.startsWith('nm:')).map(([fn, p]) => `${p.name || fn || '(anon)'} ${p.file}:${p.line}`);

/* ---- by area ------------------------------------------------------------ */
const OLD = [[/toy-world\/(sat-building|sat-stand-in|sat-skyline|wp-|vector|sat-photo)|horizon-fill|HorizonFill|SatBuilding|SatSkyline|city-|architecture/i, 'city (older layers)'], [/sat-road|SatRoad|satellite-water|SatClutter|clutter|vehicle/i, 'land (older layers)'], [/sat-veg|SatVeg|\/wild|WildForest|living-forest|GroundDetail|earth-scenery|parcel|scrub/i, 'nature (older layers)'],
  [/airport|airfield|runway|lounge|observation/i, 'airports (older layers)'], [/monument|landmark|bridge/i, 'landmarks (older layers)'], [/traffic|fleet|live-aircraft|livery|airline/i, 'aircraft (older layers)'], [/three-tile|terrain|r25-ground|r25-relief|earth-surface|EarthSurface|tile-|lod-crossfade|ridge|raster/i, 'the ground (tiles)'],
  [/hud|label|atlas|minimap|inspect|explorer|poi|PoiLetters|InkFrame/i, 'screens (older layers)'], [/flight|chase|autopilot|operations|\/ops|contact|crash|boost|warp|tunnel/i, 'flight (older layers)'], [/audio|sound|music/i, 'sound'], [/cinema|sky|cloud|weather|night|star|sun|shadow|exposure|composer|post|grade|look-/i, 'light and sky (older layers)']];
const areaOf = (f) => { if (!f || f.startsWith('nm:')) return null; const m = /fly\/finish\/([a-z]+)\//.exec(f); if (m) return m[1].toUpperCase(); if (/finish\/|finish-line/.test(f)) return 'FINISH (shared)'; for (const [r, name] of OLD) if (r.test(f)) return name; return f.startsWith('lib/') || f.startsWith('components/') || f.startsWith('stores/') || f.startsWith('hooks/') ? `other: ${f.split('/').pop()}` : null; };
/** Self time by the innermost of our own files on the stack: what three, the browser and the driver do is put down to who asked. area -> { ms a frame, by: function -> ms } */
function areasOf(A, prof, frames) {
  const own = new Map(), where = (id) => { if (own.has(id)) return own.get(id); const f = A.fileOf.get(id), a = areaOf(f), n = A.byId.get(id).callFrame.functionName; let r = a ? [a, A.label.get(id)] : null; if (!r) { const up = A.parent.get(id); r = n === '(garbage collector)' ? ['garbage', n] : n === '(program)' ? ['the browser itself', n] : n === '(idle)' ? ['idle', n] : up ? where(up) : ['nobody', n]; } own.set(id, r); return r; };
  const areas = new Map();
  prof.samples.forEach((id, i) => { const d = Math.max(0, prof.timeDeltas[i] || 0) / 1000 / frames, [a, l] = where(id), e = areas.get(a) ?? areas.set(a, { ms: 0, by: new Map() }).get(a); e.ms += d; e.by.set(l, (e.by.get(l) || 0) + d); });
  return areas;
}
module.exports = { analyse, between, startOf, asked, areasOf };
