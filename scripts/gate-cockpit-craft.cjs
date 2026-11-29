/* COCKPIT_CRAFT gate (role COCKPIT). Hermetic: no browser, no GPU, no network.
 * 1. Static: flag on by default, flag-off paths pass null/skip, stations mirror their
 *    base builders, eye point / near-depth camera / pivots untouched.
 * 2. Pure-module run: the base fleet builders (light-cockpits, transport-
 *    cockpits) and the three craft decks run against a counting mock kit.
 *    Each deck must be distinct, add no draws (finish batches) and no pivots,
 *    and add at most budget.triangleShare of its base deck's triangles. The
 *    F-35 base needs three/DOM, so its deck gets the smaller fleet budget.
 * 3. F-35 sightline: no deck part in front of the panoramic display or above
 *    the coaming crown in the forward view.
 * Usage: node scripts/gate-cockpit-craft.cjs   (exit 1 on any failure)
 */
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const root = path.resolve(__dirname, '..');
const fly = f => path.join(root, 'lib', 'fly', f);
const src = f => fs.readFileSync(fly(f), 'utf8');
const failures = [];
const check = (ok, msg) => { if (!ok) failures.push(msg); };

// ---- 1. static contract ---------------------------------------------------
const constants = src('fly-constants.js');
check(/export const COCKPIT_CRAFT = \{\s*enabled: true/.test(constants), 'COCKPIT_CRAFT is enabled by default');
const craftSrc = src('cockpit-craft.js');
check(/cockpitCraftDeck\(aircraftId\)\s*\{\s*if \(!cockpitCraftOn\(\)\) return null;/.test(craftSrc), 'cockpitCraftDeck must return null when off');
check(/decks: Object\.freeze\(\{ airliner: 'stratoliner', 'warbird-prop': 'mustang', f35: 'f35' \}\)/.test(craftSrc), 'deck map changed');
const fleet = src('fleet-interior.js');
check(/createCockpitModel\(scene, compact, fit \? cockpitCraftConfig\(\) : null\)/.test(fleet), 'fleet: craft config must be null with no deck');
check(/fit\?\.\(kit\);/.test(fleet), 'fleet: deck fit must be optional');
const model = src('cockpit-model.js');
check(/createCockpitModel\(scene, compact, craft = null\)/.test(model), 'model: craft defaults to null');
check(/const marks = craft \? new Map\(\) : null/.test(model) && /if \(marks\) for \(const \[parent, bins\] of batches\)/.test(model), 'model: bake must be gated by craft');
const f35 = src('f35-interior.js');
check(/const craft = cockpitCraftDeck\('f35'\) === 'f35' \? cockpitCraftConfig\(\) : null;/.test(f35), 'f35: craft must be null when off');
check((f35.match(/if \(craft\) bakeCockpitCraft/g) || []).length === 2 && /craft && fitF35Deck\(/.test(f35), 'f35: deck/bake must be gated by craft');
check(/return \[Math\.sin\(a\) \* rx, -\.54 \+ Math\.cos\(a\) \* \(ry\+\.27\), -\.63 - \.17 \* Math\.cos\(a\) \+ depth\];/.test(f35), 'f35: bow() changed; update gate mirror');
check(/return -\.275 - \.024\*\(x\/\.53\)\*\*2 - \.125\*shoulder\*\*2;/.test(f35), 'f35: crown() changed; update gate mirror');
check(/stick\.position\.set\(\.487,-\.591,-\.18\)/.test(f35) && /throttle\.position\.set\(-\.483,-\.62,-\.175\)/.test(f35), 'f35: pivots moved');
const deckF35 = src('f35-flight-deck.js');
check(/const rake = -\.36/.test(deckF35) && /\[x, -\.58\+y\*cos-z\*sin, -\.905\+y\*sin\+z\*cos\]/.test(deckF35) &&
  /slab\('paint','#353c41',0,0,-\.069,1\.19,\.518,\.118,\.025\)/.test(deckF35) && /new PlaneGeometry\(1,\.40\)/.test(deckF35), 'f35: display stations changed');
const transport = src('transport-cockpits.js');
check(/airliner: \{ seat:1\.28,wall:\.59, top:\.57, depth:1\.17, brow:-\.19, rake:\.48, panel:'#566267', trim:'#858e8e', pad:'#30393e'/.test(transport), 'stratoliner: stations no longer mirror shapes.airliner');
const light = src('light-cockpits.js');
check(/sixPack\(k,-\.101,-\.345,\.091,\.108,z\+\.016\)/.test(light) &&
  /gauges\(k,z,\[\['rpm',\.135,-\.342,\.090\],\['pressure',\.249,-\.355,\.092\],\['temperature',\.141,-\.458,\.076\],\['fuel',\.251,-\.461,\.076\],\['fuel',\.355,-\.459,\.056\]\]\)/.test(light) &&
  /stick\(k,0,-\.817,-\.55,\.345/.test(light) && /quadrant\(k,-\.345,-\.455,-\.366\)/.test(light), 'mustang: stations no longer mirror vintage()');
const interior = fs.readFileSync(path.join(root, 'components', 'fly', 'PilotInterior.jsx'), 'utf8');
check(/new PerspectiveCamera\(62, 1, \.016, 14\)/.test(interior), 'near-depth optical camera changed');
check(/const displays = aircraftId === 'f35' \? createPilotDisplays\(compact\) : null;/.test(interior) &&
  /buildFleetInterior\(aircraftId, scene, compact\)/.test(interior), 'selected-deck build path changed');
const seat = src('pilot-seat.js');
check(/'warbird-prop': \[0, \.62, -1\]/.test(seat) && /airliner: \[-\.65, 1\.68, -23\.9\]/.test(seat), 'pilot eye points changed');
const deckFiles = ['cockpit-craft-stratoliner.js', 'cockpit-craft-mustang.js', 'cockpit-craft-f35.js'];
for (const f of deckFiles) {
  const s = src(f);
  check(!/^import /m.test(s), f + ': deck modules must stay dependency-free');
  check(!/\.control\(/.test(s), f + ': decks may not add pivots');
}
check(new Set(deckFiles.map(src)).size === 3, 'deck sources are not distinct');

// ---- 2. counting mock kit -------------------------------------------------
function counter() {
  const stats = { tris: 0, draws: new Set(), pivots: 0, calls: {}, shade: 0, wear: 0, wearControl: [] };
  const kit = (parent) => {
    const tally = (type, n, call) => { stats.tris += n; stats.draws.add(parent + '|' + type); stats.calls[call] = (stats.calls[call] || 0) + 1; };
    const k = {
      frame: (p, r, draw) => draw(k),
      box: (type, tint, p, size, r, bevel = .004) => tally(type, bevel ? 108 : 12, 'box'),
      rod: (type, tint, a, b, radius, sides = 10) => { if (Math.hypot(b[0]-a[0], b[1]-a[1], b[2]-a[2]) >= 1e-6) tally(type, 4*sides, 'rod'); },
      tube: (type, tint, points, radius, segments = 24, radial = 8) => tally(type, 2*segments*radial, 'tube'),
      skin: (type, tint, rows) => tally(type, (rows.length-1)*(rows[0].length-1)*2, 'skin'),
      label: () => tally('lettering', 2, 'label'),
      gauge: () => { tally('paint', 108 + 4*12 + 144, 'gauge'); tally('alloy', 4*32 + 144, 'gauge'); tally('rubber', 128, 'gauge'); tally('dial', 40, 'gauge'); },
      screen: () => { tally('rubber', 108, 'screen'); tally('paint', 108, 'screen'); tally('display', 2, 'screen'); },
      hud: () => tally('hud', 2, 'hud'),
      control: (which, pivot, draw) => { stats.pivots++; draw(kit(which + stats.pivots)); },
      shade: () => { stats.shade++; },
      wear: () => { stats.wear++; },
      wearControl: (which) => { stats.wearControl.push(which); },
    };
    return k;
  };
  return { stats, kit: kit('root') };
}
const snapshot = s => ({ tris: s.tris, draws: new Set(s.draws), pivots: s.pivots, calls: { ...s.calls } });

(async () => {
  const load = f => import(pathToFileURL(fly(f)).href);
  const [{ buildLightCockpit }, { buildTransportCockpit }, strat, mustang, f35deck, craft] = await Promise.all([
    load('light-cockpits.js'), load('transport-cockpits.js'), load(deckFiles[0]), load(deckFiles[1]), load(deckFiles[2]),
    load('cockpit-craft.js').catch(() => null),
  ]);
  // cockpit-craft.js reads browser pins; fall back to the static share if it cannot load in node.
  const share = craft?.COCKPIT_CRAFT_DEFAULTS?.budget?.triangleShare ?? Number(/triangleShare: ([\d.]+)/.exec(craftSrc)?.[1]);
  check(share > 0 && share <= .35, 'budget.triangleShare missing or above .35');
  const report = {};
  const fleetDeck = (name, base, fit) => {
    const { stats, kit } = counter();
    base(kit);
    const before = snapshot(stats);
    fit(kit);
    const added = { tris: stats.tris - before.tris, draws: stats.draws.size - before.draws.size, pivots: stats.pivots - before.pivots };
    const budget = Math.floor(before.tris * share);
    report[name] = { baseTriangles: before.tris, baseDraws: before.draws.size, addedTriangles: added.tris, budget, addedDraws: added.draws,
      shade: stats.shade, wear: stats.wear, wearControl: stats.wearControl };
    check(added.tris > 0, name + ': deck adds nothing');
    check(added.tris <= budget, `${name}: ${added.tris} added triangles over budget ${budget}`);
    check(added.draws === 0, name + ': deck adds a draw (new finish batch)');
    check(added.pivots === 0, name + ': deck adds a pivot');
    check(stats.shade > 0, name + ': no contact shadows');
    return { added, calls: Object.fromEntries(Object.entries(stats.calls).map(([k, v]) => [k, v - (before.calls[k] || 0)])) };
  };
  const a = fleetDeck('stratoliner', k => buildTransportCockpit('airliner', k), strat.fitStratolinerDeck);
  const m = fleetDeck('mustang', k => check(buildLightCockpit('warbird-prop', k), 'warbird-prop has no light builder'), mustang.fitMustangDeck);
  check(report.mustang.wear > 0 && report.mustang.wearControl.includes('stick') && report.mustang.wearControl.includes('throttle'), 'mustang: hand-contact wear missing');
  check(mustang.MUSTANG_INSTRUMENTS.length === 11, 'mustang: every analog instrument needs its own recess');

  // F-35: tools mock with the builder's own bins; bow/crown mirrored (checked above).
  const bins = /const bins = \{([^}]*)\}/.exec(f35)?.[1].match(/\w+(?=:)/g) || [];
  const f = { tris: 0, types: new Set(), points: [] };
  const add = (type, n, pts) => { f.tris += n; f.types.add(type); f.points.push(...pts); };
  const bow = (a, rx = .75, ry = .94, depth = 0) => [Math.sin(a) * rx, -.54 + Math.cos(a) * (ry+.27), -.63 - .17 * Math.cos(a) + depth];
  const crown = x => { const shoulder = Math.max(0, (Math.abs(x)-.47)/.21); return -.275 - .024*(x/.53)**2 - .125*shoulder**2; };
  const marks = f35deck.fitF35Deck({
    block: (type, c, p, size, r, bevel = .004) => add(type, bevel ? 108 : 12, [p]),
    rod: (type, c, a2, b, radius, sides = 8) => add(type, 4*sides, [a2, b]),
    tube: (type, c, coords, radius, detail = 20, radial = 7) => add(type, 2*detail*radial, coords),
    surface: (type, c, rows) => add(type, (rows.length-1)*(rows[0].length-1)*2, rows.flat()),
    bow, crown,
  });
  const f35Budget = Math.min(report.stratoliner.budget, report.mustang.budget);
  report.f35 = { addedTriangles: f.tris, budget: f35Budget, types: [...f.types], shade: marks.shade.length, wear: marks.wear.length };
  check(f.tris > 0 && f.tris <= f35Budget, `f35: ${f.tris} added triangles over budget ${f35Budget}`);
  check([...f.types].every(t => bins.includes(t)), 'f35: deck uses a finish outside the builder bins (new draw)');
  check(marks.shade.length > 0 && marks.wear.length > 0, 'f35: contact shadows / grip wear missing');
  // Ray from the seated eye (optical camera at the scene origin) through each
  // part point: a hit inside the 1.0 x 0.40 display before the plane occludes it.
  const rake = -.36, sin = Math.sin(rake), cos = Math.cos(rake);
  const C = [0, -.58, -.905], n = [0, -sin, cos], ey = [0, cos, sin];
  const dot = (u, v) => u[0]*v[0] + u[1]*v[1] + u[2]*v[2], cn = dot(C, n);
  for (const [x, y, z] of f.points) {
    const pn = dot([x, y, z], n), s = cn / pn;
    if (pn * cn > 0 && s >= 1) {
      const h = [x*s - C[0], y*s - C[1], z*s - C[2]];
      if (Math.abs(h[0]) < .5 && Math.abs(dot(h, ey)) < .2) failures.push(`f35: part at ${[x, y, z].map(v => v.toFixed(3))} occludes the panoramic display`);
    }
    if (z < -.84 && Math.abs(x) < .47 && y > crown(x) + .001) failures.push(`f35: part at ${[x, y, z].map(n => n.toFixed(3))} rises above the coaming sightline`);
  }

  // Distinct assemblies: the primitive mix differs deck to deck.
  const sig = c => JSON.stringify(Object.keys(c).sort().map(k => [k, c[k]]));
  check(sig(a.calls) !== sig(m.calls) && a.added.tris !== m.added.tris && m.added.tris !== f.tris && a.added.tris !== f.tris, 'decks are not distinct assemblies');

  console.log(JSON.stringify({ gate: 'cockpit-craft', report, failures }, null, 1));
  process.exit(failures.length ? 1 : 0);
})().catch(error => { console.error(error); process.exit(1); });
