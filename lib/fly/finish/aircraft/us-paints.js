// Free hangar finishes. The original fleet renderer reads pattern, marking and code.
// The detailed hull also gets the fitted artwork, without a second set of textures.
// The numbers of what us-paint-glsl.js draws. What the four of `fit` mean stands beside each design there.
export const US_STYLES = {
  chevron: 23, field: 24, deck: 25, ranges: 26, eclipse: 27, plumes: 28, scaleskin: 29, enamel: 30, shards: 31, smoke: 32, currents: 33, dunes: 34,
  squadron: 35, contours: 36, checks: 37, sunline: 38, scallops: 39, cygnus: 40, coach: 41, opal: 42, titanium: 43, deco: 44, hedgerow: 45,
};
/**
 * Where wing and fin of a hull stand, in metres, measured on the model from above and from the side (x right, y up, z aft): station of the leading edge at the
 * middle and its sweep, the same of the trailing edge; how far out the leading edge bends, its sweep from there, the tip, half width of the body; the fin's
 * first station, its least distance from the middle, foot and top; its sweep and its last station.
 */
export const US_PLANS = {
  vector: [[-3.3, .89, 6.39, -.263], [99, .89, 7, 1.9], [2.7, 1.6, .45, 2.8], [.96, 7.35, 0, 0]],
  f35: [[-2.69, .66, 3.81, -.267], [99, .66, 5.34, 1.75], [1.35, 1.1, .42, 2.3], [1.03, 5.1, 0, 0]],
  talon: [[-3.58, 1.075, 5.15, 0], [99, 1.075, 6.8, 2], [3.3, 1.7, .36, 2.2], [1.1, 7.05, 0, 0]],
  shrike: [[-5.04, .978, 5, -.125], [99, .978, 7.6, 2.4], [3.2, 2.1, .42, 2.7], [1.04, 7.9, 0, 0]],
  dart: [[-2.63, 1.46, 4.27, .055], [3.5, 1.9, 4.3, .68], [1.9, -1, .84, 2.8], [1.2, 5.5, 0, 0]],
  mustang: [[-1.75, .06, .83, -.167], [99, .06, 5.64, .46], [3.6, -1, .42, 1.35], [.5, 5.4, 0, 0]],
  bane: [[-13, 1.067, 10.5, .04], [10.5, .66, 25.8, 0], [1e3, 1e3, 1e3, 1e4], [0, 0, 0, 0]],
  umbra: [[-9.2, .645, -5.8, .672], [99, .645, 22, 0], [1e3, 1e3, 1e3, 1e4], [0, 0, 0, 0]],
};
const livery = (id, name, description, pattern, hull, trim, accent, code, detail) => Object.freeze({
  id, name, description, pattern, hull, trim, accent, marking: name.toUpperCase(), code, ...detail,
});
const flash = (id, name, description, colors, code, fit, pattern = 'tactical') =>
  livery(id, name, description, pattern, ...colors.slice(0, 3), code,
    { style: US_STYLES.chevron, more: colors[3], fit, cover: .84, metal: .13 });
const special = (id, name, description, code, design, [hull, trim, accent, more], fit, cover, metal) => {
  const pattern = design === 'field' || design === 'shards' ? 'splinter' : ['smoke', 'currents', 'dunes', 'hedgerow'].includes(design) ? 'camo' : 'tactical'; // for the older fleet, which draws no design
  return livery(id, name, description, pattern, hull, trim, accent, code,
    { style: US_STYLES[design], more, fit, cover, metal });
};
const route = (id, name, description, hull, trim, accent, code) =>
  livery(id, name, description, 'airline', hull, trim, accent, code);

export const US_PAINTS = {
  fighter: [
    special('carrier-01','Air Group One','Warm gull grey under a charcoal back and charcoal fins, gold lines and a row of checks','AG','squadron', ['#cbc8bd','#23282e','#dc9a24','#e6e4da'], [0,0,0,0], 1,.05),
    special('pacific-haze','Pacific Haze','Straight-edged splinters of ice, blue and slate over a pale underside','PH','shards', ['#b9c8d0','#7d9bb0','#45627b','#dde4e5'], [3.4,1,0,.8], 1,.03),
    special('high-sierra','High Sierra','Snow on the summits, the last amber light behind them and firs along the tail','HS','ranges', ['#354765','#101d32','#ed6f3c','#ffdda0'], [7,4.35,5.3,-4.12], 1,.12),
    special('kingfisher-run','Kingfisher Run','Turquoise feathers with a pale spot on each, over a copper breast','KF','plumes', ['#1b93b0','#0f4a63','#e2812f','#a5e6ec'], [.62,0,1,.35], 1,.05),
  ],
  f35: [
    special('flight-test','Flight Test','A pearl flight-test jet with vermilion tips, fin caps and white witness lines','FT','deck', ['#cbd0d1','#354454','#d24626','#f4efe2'], [5.34,2.32,4.62,2.92], 1,.17),
    special('sea-smoke','Sea Smoke','Winter fog drifting aft over dark water','SM','smoke', ['#5a7888','#2b4352','#93adb8','#d3dfe1'], [3.1,3.1,0,0], 1,.05),
    special('umbra-sun','Totality','A copper corona around the port roundel and flecks of light across the spine','TE','eclipse', ['#131b2e','#823039','#fb752b','#ffdfa2'], [-3.55,1.21,.91,2], 1,.19),
    special('black-pearl','Black Pearl','Black lacquer that turns petrol in the light, with coach lines in platinum along every edge','BP','coach', ['#14181f','#1d4a5a','#d2d6d4','#406977'], [.22,.034,0,0], 1,.1),
  ],
  military: [
    special('sky-raider','Sky Raider','Gunship grey and pale sea green in long tongues that flow aft','SR','currents', ['#7d8b90','#a3bdb0','#4c5a61','#dfe6e0'], [2.6,4.4,0,0], 1,.03),
    special('gold-flight','Gold Flight','Satin midnight paint with golden squadron bands on the fins and tips','GF','deck', ['#203655','#131f33','#edb537','#eee8d8'], [6.8,2.21,5.93,5.41], 1,.21),
    special('sidewinder','Sidewinder','The diamonds of a rattlesnake down the back and out along each wing, scale by scale','SW','scaleskin', ['#c2a170','#3b2a1f','#93683f','#e8d6b0'], [1.9,.95,.17,-7.4], 1,.02),
    special('storm-petrel','Storm Petrel','Sooty feathers, a pale bar across the wing and a white rump','SP','plumes', ['#3d454c','#23292e','#8b9196','#d9dcd6'], [.58,-1,0,.08], 1,.03),
  ],
  shrike: [
    special('alpine-test','Alpine Test','The contour lines of a mountain on mist grey, with nose, fins and tips in rescue vermilion','AT','contours', ['#d3d6d2','#4b5660','#d4451f','#f4f1ea'], [5.2,26,2.3,0], 1,.04),
    special('glacier-bay','Glacier Bay','Deep navy and glacial teal over a light underside','GB','field', ['#a9c6cb','#4b7c8d','#1c3a4e','#cddcdf'], [3.9,.26,.23,1.73], 1,.06),
    special('black-opal','Black Opal','Dark stone with patches of fire, each lit from its own angle as you turn','BO','opal', ['#221a2c','#0f0e16','#e0a368','#c98f5a'], [1.7,0,0,0], 1,.25),
    special('timber-hawk','Timber Hawk','Umber feathers with pale bars across the flight feathers and a cream breast','TH','plumes', ['#6b4a33','#4a3325','#dcc8a2','#e6d3ad'], [.62,.75,0,0], 1,.02),
  ],
  bane: [
    special('titanium-night','Titanium Night','Titanium the air has heated: straw, copper, violet and blue behind the leading edge, then graphite','TN','titanium', ['#3b4048','#22262c','#aab9c0','#68788d'], [6.4,1.9,0,0], 1,.6),
    special('ember-ridge','Ember Ridge','The glow of a wildfire behind the dark ridges of a western range','ER','ranges', ['#5c3a49','#1d2131','#e84b24','#ffc064'], [25.8,8,13,12.25], 1,.14),
    special('ravens-wing','Raven’s Wing','Black feathers with the violet and green a raven has in the sun','RW','plumes', ['#232b38','#131924','#3c4c60','#7f97ad'], [1.25,0,0,.75], 1,.08),
  ],
  'warbird-jet': [
    special('flight-58','Flight 58','Polished metal, with blue and cream checks on nose, fin and tips','58','checks', ['#c9ced0','#343f4e','#1f4a8c','#f3eedd'], [.36,0,0,0], 1,.88),
    special('red-sands','Red Sands','Broad bands of red earth and olive over sand, eggshell below','RS','dunes', ['#cdb083','#94492f','#5a5a3c','#e3dcc6'], [1.9,2.2,0,0], 1,.03),
    special('sunliner','Sunliner','Polished metal and the three stripes of a sunset, along the wings and up into the fin','SL','sunline', ['#d3d5d2','#a9281f','#e8641f','#f4b53c'], [.19,.22,0,0], 1,.9),
    special('blue-marlin','Blue Marlin','Cobalt that breaks to cyan as you turn, pale bars down the flanks and a silver belly','BM','enamel', ['#12386a','#0c2036','#efb750','#2aa3b8'], [0,.62,1.1,.55], 1,.22),
  ],
  'warbird-prop': [
    special('red-racer','Red Racer','Claret scallops over bone white and a chequered rudder, as air racers wore them','RR','scallops', ['#f1ead6','#1c1b1d','#b3201f','#f7f1e2'], [.86,.95,0,0], 1,0),
    special('hedgerow','Hedgerow','Field green and slate grey, a duck-egg band before the tail and yellow on the leading edges','HG','hedgerow', ['#4f5f32','#66757c','#e0a82a','#b9cbb5'], [1.15,3.6,0,0], 1,0),
    special('sunbird','Sunbird','Amber feathers, black flight feathers and a crimson breast','SB','plumes', ['#e39a26','#2a2320','#b5341f','#ffe2a0'], [.42,0,.9,.15], 1,.05),
    special('pacific-blue','Pacific Blue','Deep sea-blue lacquer with chalk-white bands and a white fin top','PB','enamel', ['#16305a','#101c30','#ecebe2','#2c6aa0'], [1,0,.75,0], 1,.12),
  ],
  'flying-wing': [
    special('jet-black','Jet Black','Black lacquer and brass: a fan of rays and three lines out along each wing, like a theatre of 1930','JB','deco', ['#0f1216','#1a2027','#c79a55','#414954'], [.55,12,0,0], 1,.05),
    special('northern-cross','Northern Cross','The Swan flying down the Milky Way, star by star; it glows after dark','NC','cygnus', ['#141c4a','#070a1e','#7a5aa6','#cfe6ff'], [0,0,0,0], 1,.05),
  ],
  cargo: [
    flash('heavy-haul', 'Heavy Haul', 'An amber sash across a slate hold', ['#364651','#eaa92b','#f4f1de','#1f2c32'], 'HH', [-1.1,.49,1.12,7.9], 'airline'),
    route('orchard-freight','Orchard Freight','Ivory, leaf green and apricot','#ede9d7','#317a54','#ef8951','OF'),
  ],
  airliner: [
    flash('golden-gate-air', 'Golden Gate Air', 'A vermilion ribbon edged with pale gold', ['#e9ebeb','#c5482f','#ecad51','#19394c'], 'GG', [-.56,.46,.92,8.62], 'airline'),
    route('everglades','Everglades','Midnight green with pale jade and sand','#163f40','#98cbb5','#e4c98d','EG'),
  ],
  c17: [
    flash('ice-runway', 'Ice Runway', 'A red rescue stripe on snow and blue steel', ['#d4dbe0','#b62b26','#fba91f','#526677'], 'IR', [1.18,.37,1.31,8.55]),
    livery('dust-devil','Dust Devil','Sand, brown and chalk camouflage','camo','#b09169','#786046','#d7ccae','DD'),
  ],
  prop: [
    flash('air-mail', 'Air Mail', 'Red, white and blue on a cream wing', ['#e7d8b8','#245080','#c0312b','#fcf6eb'], 'AM', [-1.6,.21,1.47,10.86], 'sport'),
    livery('huckleberry','Huckleberry','Plum wings and lemon yellow trim','sport','#6e3758','#eff1e5','#f4c249','HB'),
  ],
  glider: [
    flash('lift-line', 'Lift Line', 'Cobalt bands with fluorescent orange edges', ['#e8ede8','#23539b','#f8661a','#dce3ee'], 'LL', [-2.41,.12,1.25,19.8], 'sport'),
    livery('meadowlark','Meadowlark','Marigold with black and white tips','sport','#e8ad28','#1f2b31','#fdf6e8','ML'),
  ],
  bizjet: [
    flash('sonoma', 'Sonoma', 'A burgundy sweep edged in rose gold', ['#efe9dc','#68334a','#ce8555','#343942'], 'SN', [0,.48,.89,7.8], 'executive'),
    livery('malachite','Malachite','Pale jade on a dark green hull','executive','#204643','#b8d8c8','#dcb170','MA'),
  ],
  concorde: [
    flash('silver-streak', 'Silver Streak', 'A long charcoal dart on satin silver', ['#d2d9dd','#313d4f','#c16b44','#f3eee6'], 'SS', [-2.68,1.73,.88,3.32], 'airline'),
    route('gulf-stream','Gulf Stream','Porcelain with peacock blue and sea green','#eceeea','#166084','#51b29f','GS'),
  ],
  // These aircraft use their own shapes and tail motifs in near/designs.js.
  a220: [
    route('anemone','Anemone','Pearl wing, a plum wedge edged in pink','#efe8e5','#693359','#ea867c','AN'),
    route('tidewater','Tidewater','Dark teal with a jade wedge and ivory trim','#204a55','#58b799','#f8eec9','TW'),
  ],
  a320: [
    route('mesa-wind','Mesa Wind','Woven red and sand threads on clay','#ae4b36','#f3dcaf','#813730','MS'),
    route('longleaf','Longleaf','Pine and pistachio threads on white','#edeee4','#205247','#aaca72','LF'),
  ],
  a330: [
    route('copper-river','Copper River','Turquoise feathers on midnight green','#184645','#87c9ba','#d47e45','CR'),
    route('desert-bloom','Desert Bloom','Pink feathers over pale sand','#eae0c9','#a43759','#ec9556','DB'),
  ],
  a350: [
    route('redwood','Redwood','Deep fir over cream with a copper seam','#e9e4d9','#21453d','#b76532','RW'),
    route('lilac','Lilac','Indigo sky with a lavender belly','#c2bcdd','#333263','#e8bc77','LI'),
  ],
  b737: [
    route('teton','Teton','Purple ridges in the first blush of dawn','#f6ded2','#524476','#ec7751','TT'),
    route('adirondack','Adirondack','Silver peaks over forest green','#1c4f49','#cbd9d3','#f2b342','AD'),
  ],
  b757: [
    route('flint','Flint','A silver arrow against charcoal','#343f47','#d4d8d6','#e69c3f','FT'),
    route('pinwheel','Pinwheel','Cherry and coral swept over linen','#f3eee2','#b32846','#e68068','PW'),
  ],
  b767: [
    route('harvest','Harvest','Red horizon over wheat gold','#e7b860','#9f2c2c','#fff3d7','HV'),
    route('peninsula','Peninsula','Horizon in blue and copper on mist','#d7dfe2','#285779','#cb7546','PN'),
  ],
  b777: [
    route('rio-grande','Rio Grande','Turquoise and cinnamon rings over sand','#ebdcc4','#287479','#ad5039','RG'),
    route('night-train','Night Train','Porcelain and amber rings on graphite','#363849','#ebe8e1','#eea23a','NT'),
  ],
  b787: [
    route('laguna','Laguna','A sea green wave with a white crest','#6dc1b4','#164c60','#eef8ef','LG'),
    route('papaya','Papaya','Orange surf with a red crest','#f6ecda','#e48030','#a8343e','PY'),
  ],
  business: [
    route('sterling','Sterling','Fine black and gold over silver','#c6ccd0','#2b2e35','#be8649','SL'),
    route('pacific-crest','Pacific Crest','A turquoise blade on midnight blue','#183a50','#38abbb','#d4c794','PC'),
  ],
  crj: [
    route('wren','Wren','Cream plumage and a copper breast','#f3e7d3','#7a4b3b','#de884a','WR'),
    route('bluejay','Bluejay','Black and white on cornflower blue','#5684c2','#202b43','#f3eddb','BJ'),
  ],
  ejet: [
    route('palisade','Palisade','Violet weave on vanilla with tangerine edges','#f1e6cb','#543463','#ed8841','PS'),
    route('rainier','Rainier','White cords on dark spruce','#2b5852','#daeae1','#b3cd6a','RA'),
  ],
};
