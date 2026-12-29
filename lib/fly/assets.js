/**
 * THE single manifest for every third-party Fly-mode asset. The credits UI
 * (components/fly/hud/CreditsPanel.jsx) and CREDITS.md (regenerate with
 * `node scripts/gen-credits.mjs`) both render from this file so they can't
 * diverge. CC-BY entries are a HARD licensing requirement — never ship one
 * without it appearing here.
 *
 * Nine of the thirteen traffic archetypes are GLB-backed (TRAFFIC_MODELS
 * below); the rest keep the first-party primitive geometry in
 * lib/fly/traffic-geometries.js, which since round 15 carries its own baked
 * livery. Round 15 also introduced OFFLINE model surgery for several
 * entries (texture → per-vertex COLOR_0, axis/attitude normalisation): the
 * runtime bake in model-loader.js reads material color FACTORS, so a
 * textured GLB renders as a flat white hull unless its texture is baked to
 * COLOR_0 first. Every such edit is spelled out in `modifications` — CC-BY
 * requires the change to be stated, and the next agent needs to know the
 * file on disk is not byte-identical to the published download.
 */

import landmarkFidelityAssets from './landmark-fidelity-assets.json' with { type: 'json' };
import scannedSurfaces from '../../public/materials/earth-scans-v1/manifest.json' with {type:'json'};
import scannedForest from '../../public/materials/forest-atlas-v1/manifest.json' with {type:'json'};

const flightBanks = [
  ['Vector','F-15 taxi and takeoff','Staff Sgt. Joseph Park, 8th Fighter Wing','460230/f-15-taxi-and-takeoff-b-roll'],
  ['Talon','F-16 taxi and takeoff','Senior Airman Robert Dantzler, 455th Air Expeditionary Wing','484383/f-16-taxi-and-take-off'],
  ['Dart','T-38 flight line','Staff Sgt. Dylan McCrink, 102d Public Affairs Detachment','997699/t-38-talons-conduct-flight-operations-during-sentry-south-26-2'],
  ['Shrike','F-16 taxi and takeoff','Senior Airman Robert Dantzler, 455th Air Expeditionary Wing','484383/f-16-taxi-and-take-off'],
  ['Bane','B-2 taxi and takeoff','Staff Sgt. Whitney Erhart, 131st Bomb Wing','936030/b-2-spirit-taxi-and-take-off-b-roll'],
  ['Umbra','B-2 taxi and takeoff','Staff Sgt. Whitney Erhart, 131st Bomb Wing','936030/b-2-spirit-taxi-and-take-off-b-roll'],
  ['Meridian','C-21A Learjet training flight','Tech. Sgt. Cynthia Belio, 86th Airlift Wing','987371/c-21a-learjet-training-flight-b-roll-package'],
  ['Stratoliner','KC-46 lineup and takeoffs','Tech. Sgt. Jennifer Stai, 22nd Air Refueling Wing','758121/kc-46-elephant-walk-lineup-and-take-offs'],
  ['Leviathan','E-4B takeoff','Kevin Schwandt, 55th Wing','751630/e-4b-takeoff-exercise'],
  ['C17','C-17 taxi and takeoff','Senior Airman James Bentley, 117th Air Refueling Wing','537723/c-17-taxi-and-takeoff-117th'],
  ['Mustang','Three P-51 Mustangs at Paine Field','John Veit','https://commons.wikimedia.org/wiki/File:3_P-51_Mustangs_start-up_and_make_a_fly-by_at_Paine_Field_USA_June_2010_with_sound.ogv','CC0'],
  ['Skylark','Small plane (Cessna) engine start, idle, and takeoff.','JLWSound, Freesound','https://freesound.org/people/JLWSound/sounds/322321/','CC0'],
  ['Whisper','Sailplane Liftoff.wav','Grotelue, Freesound','https://freesound.org/people/Grotelue/sounds/204736/','CC0'],
  ['Concorde','CONCORDE, a First Visit to Helsinki, May the 22nd 1985','Kauko Helavuo','https://commons.wikimedia.org/wiki/File:CONCORDE,_a_First_Visit_to_Helsinki,_May_the_22nd_1985.webm','CC BY 3.0'],
].map(([name, source, author, link, licence]) => ({
  kind:'audio', name: (name==='C17'?'C-17':name)+' flight recording',
  file:'public/audio/immersive/'+name.toLowerCase()+'-states.flac', author,
  source: licence ? source : 'DVIDS, '+source,
  url: licence ? link : 'https://www.dvidshub.net/video/'+link,
  license: licence ?? 'Public domain (US government work)',
  modifications: 'Filtered, level matched and looped as three adaptive layers. Selected passes use granular and spectral processing.' +
    (name==='Concorde'?' Derived from landing footage. Original https://www.youtube.com/watch?v=VRP_jkjOTC8 · https://creativecommons.org/licenses/by/3.0/':''),
}));

export const FLY_ASSETS = [
  ...[['bane','B-9 BANE'],['shrike','S-48 Shrike']].map(([slug, name]) => ({
    kind:'geometry', name: name+' player aircraft', file:'public/finish/aircraft/'+slug+'/'+slug+'.glb',
    author:'Skyloom', source:'Original Skyloom 2060 aircraft studies', license:'MIT', url:'https://github.com/nullvaluez/skyloom',
    modifications:'Original Blender exterior, cockpit and pilot. Includes custom finishes, compact mobile meshes and boarding art. No third-party aircraft meshes.',
  })),
  {
    kind: 'geometry', name: 'US landmarks and aircraft finishes', file: 'art/finish/landmarks/studio/us_civic.py',
    author: 'Skyloom', source: 'Original Blender models and procedural aircraft paint', license: 'MIT', url: 'https://github.com/nullvaluez/skyloom',
    modifications: 'Eight sites in seven US areas, three levels of detail per site, and 67 original fleet finishes. Reference notes in art/finish/landmarks/studio/US.md. Building measurements from OpenStreetMap via OpenFreeMap, terrain from Esri Terrain3D. No reference photographs or third-party models included.',
  },
  {
    kind: 'geometry', name: 'Making the World Feel Alive', file: 'art/finish/landmarks/studio/build.py',
    author: 'Skyloom', source: 'Original Blender architecture', license: 'MIT', url: 'https://github.com/nullvaluez/skyloom',
    modifications: 'Twenty-four landmarks in eighteen places plus three moving elevator cars. Original meshes in three levels of detail. Dimensions, references and redistribution notes in art/finish/landmarks/studio/ALIVE.md. Footprint checks use OpenStreetMap via OpenFreeMap and elevation checks use Esri Terrain3D.',
  },
  {
    kind: 'geometry', name: 'Kuala Lumpur, Singapore, Beijing, Brasília, Pisa, Chichén Itzá and Giza', file: 'public/finish/landmarks/places.json',
    author: 'Skyloom', source: 'Original Skyloom landmark geometry', license: 'MIT', url: 'https://github.com/nullvaluez/skyloom',
    modifications: 'Eleven landmark groups at three levels of detail. Blender and procedural sources, dimensions and references in art/finish/landmarks/studio. Footprint checks use OpenStreetMap via OpenFreeMap and elevation checks use Esri Terrain3D. No third-party meshes or photographs included.',
  },
  {
    kind: 'image', name: 'Boarding pass aircraft', file: 'public/boarding/vector.webp',
    author: 'Skyloom', source: 'Skyloom player aircraft exteriors, revision 5', license: 'MIT', url: 'https://github.com/nullvaluez/skyloom',
    modifications: 'Thirteen transparent Three.js renders for the title and departure screens. Lighting uses the CC0 Kloofendal sky credited below.',
  },
  {
    kind: 'font', name: 'Barlow Condensed Bold', file: 'public/fonts/barlow-condensed-latin-700-normal.woff2',
    author: 'The Barlow Project Authors', source: 'Fontsource 5.3.1, Latin and Latin Extended', license: 'OFL 1.1',
    url: 'https://github.com/jpt/barlow', modifications: 'Unmodified WOFF2 subsets. License in public/licenses/barlow-condensed-OFL.txt.',
  },
  {kind:'geometry',name:'Player aircraft exteriors, revision 5',file:'scripts/build-fleet-fidelity.mjs',author:'Skyloom',source:'Original Skyloom geometry',url:'https://github.com/nullvaluez/skyloom',license:'MIT',modifications:'Revised lofts, skin details, engine finishes and moving surfaces for thirteen player aircraft at two resolutions. No third-party models.'},
  ...flightBanks,
  {
    kind: 'geometry', name: 'Stratoliner, Mustang and F-35A cockpit assemblies', file: 'lib/fly/cockpit-craft.js',
    author: 'Skyloom', source: 'Original procedural geometry and vertex finishes', license: 'MIT', url: 'https://github.com/nullvaluez/skyloom',
    modifications: 'Three pilot-eye assemblies authored against the Skyloom decks. Existing finish atlases supply the instrument and panel surfaces.',
  },
  {
    kind: 'texture', name: 'Fidelity lounge ambient occlusion', file: 'public/models/lounge-ao-pier-fidelity-v1.bin',
    author: 'Skyloom', source: 'Baked from the first-party lounge geometry', license: 'MIT', url: 'https://github.com/nullvaluez/skyloom',
    modifications: 'scripts/build-lounge-ao.mjs generates the classic and pier fidelity variants. Each buffer includes a signature of its room geometry.',
  },
  {
    kind: 'texture', name: 'Observation gallery ambient occlusion', file: 'public/models/lounge-ao-pier-gallery-v1.bin',
    author: 'Skyloom', source: 'Baked from the original two-level lounge geometry', license: 'MIT', url: 'https://github.com/nullvaluez/skyloom',
    modifications: 'Generated with scripts/build-lounge-ao.mjs --gallery for the furnished observation gallery, with a matching geometry signature.',
  },
  {
    kind: 'texture', name: 'F-35 cockpit surface finishes', file: 'public/materials/f35-cockpit-v2/fascia.webp',
    author: 'Skyloom', source: 'Original ImageGen material atlas', license: 'MIT', url: 'https://github.com/nullvaluez/skyloom',
    modifications: 'Four generated surface samples cropped and normalized for locally lit fascia, rubber, flight-suit twill and restraint webbing.',
  },
  ...scannedForest.sources.map(a=>({kind:'texture',name:`Forest canopy — ${a.name}`,file:'public/materials/forest-atlas-v1/manifest.json',author:a.author,source:'Poly Haven',url:a.url,license:'CC0-1.0',modifications:'Four views baked offline from the CC0 3D source into one shared foliage atlas. Tiered KTX2 derivatives replace procedural forest crowns. Original high-poly authoring meshes are not shipped.'})),
  ...scannedSurfaces.layers.map(a=>({kind:'texture',name:`Earth surface — ${a.name}`,file:'public/materials/earth-scans-v1/manifest.json',author:a.author,source:'Poly Haven',url:a.url,license:'CC0-1.0',modifications:'Albedo, roughness, OpenGL normal XY, displacement and AO packed offline into two eight-layer KTX2 arrays at 128/256/512/1024 px. Original checksums and authoring scales are preserved in the manifest.'})),
  {kind:'data',name:'Yosemite Valley elevation detail',file:'public/regions/yosemite-v1/manifest.json',author:'U.S. Geological Survey',source:'USGS 3D Elevation Program',url:'https://www.usgs.gov/3d-elevation-program',license:'Public domain',modifications:'Offline 3DEP orthometric elevation crop, bilinear tier resampling and 0.1 m quantization. Local terrain replaces the existing mesh and feathers into its surrounding elevation. Not navigation data.'},
  {kind:'software',name:'Basis Universal texture transcoder',file:'public/decoders/basis/basis_transcoder.wasm',author:'Binomial LLC',source:'Basis Universal via Three.js r185',url:'https://github.com/BinomialLLC/basis_universal',license:'Apache-2.0',modifications:'Unmodified decoder distributed with Three.js; used locally to transcode KTX2 surface arrays into device-supported GPU texture formats.'},
  ...landmarkFidelityAssets.map(a => ({
    kind: 'model', name: `${a.poi} — architectural ${a.level} detail`, file: `public${a.file}`,
    author: a.poi === 'Sydney Opera House' ? 'Nick Reinhardt; materials by Skyloom' : a.sourceUrl ? 'Scott Marshall; additions by Skyloom' : 'Skyloom',
    source: a.poi === 'Sydney Opera House' ? 'Sketchfab / Icosa Gallery' : a.sourceUrl ? 'poly.pizza; first-party architectural additions' : 'Original Skyloom architecture',
    url: a.sourceUrl, license: a.poi === 'Sydney Opera House' ? 'CC-BY 4.0' : a.sourceUrl ? 'CC-BY 3.0' : 'MIT',
    modifications: 'Offline architectural model with geometry, vertex albedo, separate surface response and night masks. Three bounded detail levels. See public/licenses/landmark-fidelity.md.',
  })),
  {kind:'model',name:'F-35A Lightning II (player aircraft)',file:'public/models/player-f35-hero-v3.glb',author:'Skyloom',source:'Original Skyloom geometry; USAF published proportions',url:'https://www.af.mil/About-Us/Fact-Sheets/Display/Article/478441/f-35a-lightning-ii/',license:'MIT',modifications:'Original procedural geometry, hero/mobile GLBs, articulated surfaces and hangar glyph built by scripts/build-f35.mjs. No third-party meshes or textures.'},
  {kind:'model',name:'C-17 Globemaster III (player aircraft)',file:'public/models/player-c17-hero-v3.glb',author:'Skyloom',source:'Original Skyloom geometry; USAF published proportions',url:'https://www.af.mil/About-Us/Fact-Sheets/Display/Article/1529726/c-17-globemaster-iii/',license:'MIT',modifications:'Original procedural geometry, hero/mobile GLBs, articulated surfaces and hangar glyph built by scripts/build-c17.mjs. No third-party meshes or textures.'},
  {kind:'model',name:'Concorde (player aircraft)',file:'public/models/player-concorde-hero-v3.glb',author:'Skyloom',source:'Original Skyloom geometry; Smithsonian published proportions',url:'https://airandspace.si.edu/collection-objects/concorde-fox-alpha-air-france/nasm_A20030139000',license:'MIT',modifications:'Original procedural geometry, hero/mobile GLBs, articulated elevons and hangar glyph built by scripts/build-concorde.mjs. Original Skyloom livery; no third-party meshes or textures.'},
  {kind:'data',name:'Worldwide runway catalog',file:'public/data/runways/v1/manifest.json',author:'OurAirports contributors',source:'OurAirports',url:'https://ourairports.com/data/',license:'Public domain',modifications:'Filtered open land runways with validated endpoint geometry; regional static assets. Not navigation data.'},
  {kind:'geometry',name:'Sydney Harbour Bridge silhouette',file:'lib/fly/landmarks-3d.js',author:'Skyloom',source:'Original procedural geometry; NSW structural dimensions',url:'https://www.nsw.gov.au/visiting-and-exploring-nsw/locations-and-attractions/sydney-harbour-bridge',license:'MIT',modifications:'Original twin steel arches, hangers, deck and four pylons; shared lightweight geometry with no external model or texture.'},
  {kind:'geometry',name:'Procedural live-traffic and parked airframes',file:'lib/fly/live-aircraft-geometry.js',author:'Skyloom',source:'Original Skyloom geometry and procedural materials',url:'https://github.com/nullvaluez/skyloom',license:'MIT',modifications:'29 airframe families meshed in code from published proportions (lofted fuselage, airfoil wings, engines, gear, flaps and light lenses) at three levels of detail, painted in a neutral palette (no airline liveries). Window, door and registration markings are drawn at runtime (lib/fly/fleet-material.js). No third-party meshes or textures.'},
  {kind:'geometry',name:'Observation airport set',file:'lib/fly/airport-set/index.js',author:'Skyloom',source:'Original Skyloom geometry and procedural materials',url:'https://github.com/nullvaluez/skyloom',license:'MIT',modifications:'Terminal pier, jet bridges, ground support vehicles, masts, signs and fixtures around the observation lounge, built in code; the sign atlas is drawn at runtime with system fonts. Placement follows OpenStreetMap data (credited under map data). No third-party meshes or textures.'},
  {kind:'geometry',name:'Observed airfield surfaces and lighting',file:'lib/fly/airfield/airfield-ground.js',author:'Skyloom',source:'Original Skyloom geometry and procedural materials',url:'https://github.com/nullvaluez/skyloom',license:'MIT',modifications:'Pavement, runway markings, taxiway paint, grass and airfield lights built in code from OpenStreetMap aeroway data, toned with low-frequency colour from the satellite imagery (both credited under map data and imagery). Runway designators are drawn at runtime with system fonts. No third-party meshes or textures.'},
  {kind:'geometry',name:'Observation lounge interior',file:'lib/fly/lounge/room-build.js',author:'Skyloom',source:'Original Skyloom geometry and procedural materials',url:'https://github.com/nullvaluez/skyloom',license:'MIT',modifications:'Original first-party classic and two-level, two-sided pier lounges built in code (curtain walls, staircase, upper observation room, furniture, fixtures, planting, bar, boards). Surface maps are generated on the GPU at mount (lib/fly/lounge/room-textures.js); matching ambient occlusion is baked offline into public/models/lounge-ao-v1.bin and lounge-ao-pier-v1.bin by scripts/build-lounge-ao.mjs. No third-party meshes, textures or images.'},
  {kind:'geometry',name:'Living Observatory instruments',file:'lib/fly/lounge/observatory-instruments.js',author:'Skyloom',source:'Original Skyloom geometry and procedural materials',url:'https://github.com/nullvaluez/skyloom',license:'MIT',modifications:'Original airport table, directional microphone housings, binocular rails, window compasses and lighting control. One runtime canvas atlas uses system fonts, runway geometry and eligible live positions; no third-party meshes, textures, images or audio recordings.'},
  { kind:'model', name:'Fleet & Adventures player aircraft', file:'public/models/adventure-fleet-v1.json', author:'Skyloom', source:'Original Skyloom geometry', url:'https://github.com/nullvaluez/skyloom', license:'MIT', modifications:'Eight original airframes with desktop/mobile variants, named control surfaces and livery material slots. Generated by scripts/build-adventure-fleet.mjs; aircraft-specific gear is authored in lib/fly/fleet-gear.mjs. Existing traffic meshes are unchanged.' },
  { kind:'model', name:'Umbra stealth flying wing (player aircraft)', file:'public/models/player-umbra-hero-v3.glb', author:'Skyloom', source:'Original Skyloom geometry', url:'https://github.com/nullvaluez/skyloom', license:'MIT', modifications:'Original first-party flying wing: blended lofted skin, double-W trailing edge, serrated intakes, flat exhaust slots and four hinge-aligned elevons, with a mobile variant (player-umbra-mobile-v3.glb) and hangar glyph. Generated by scripts/build-flying-wing.mjs; no third-party meshes or textures.' },
  {
    kind: 'model', name: 'Willis Tower (high detail v1)',
    file: 'public/models/monument-willis-detail-v1.glb',
    author: 'Skyloom contributors', source: 'First-party authored geometry',
    url: 'https://github.com/nullvaluez/skyloom', license: 'MIT',
    modifications: 'Original nine-tube architecture with vertical mullions and two rooftop masts; 3384 triangles, 337232 bytes. Indexed, normalized, vertex albedo and authored surface/lighting attributes.',
  },
  {
    kind: 'model',
    name: 'Eiffel Tower (high detail v1)',
    file: 'public/models/monument-eiffel-detail-v1.glb',
    author: 'Scott Marshall',
    source: 'Poly Pizza',
    url: 'https://poly.pizza/m/aIpJchqtRTg',
    license: 'CC-BY 3.0',
    modifications: 'Landmark detail v1: 56012 triangles, 3283220 bytes; normalized, degenerate triangles removed, vertex albedo and authored surface/lighting attributes. Footprint corrected to 125:330 aspect. Source texture baked offline.',
  },
  {
    kind: 'model',
    name: 'Eiffel Tower (medium detail v1)',
    file: 'public/models/monument-eiffel-medium-v1.glb',
    author: 'Skyloom contributors',
    source: 'First-party authored geometry',
    url: 'https://github.com/nullvaluez/skyloom',
    license: 'MIT',
    modifications: 'Landmark detail v1: 9000 triangles, 337484 bytes; normalized, degenerate triangles removed, vertex albedo and authored surface/lighting attributes. Original architectural approximation; no third-party model geometry.',
  },
  {
    kind: 'model',
    name: 'Empire State Building (high detail v1)',
    file: 'public/models/monument-empire-state-detail-v1.glb',
    author: 'Skyloom contributors',
    source: 'First-party authored geometry',
    url: 'https://github.com/nullvaluez/skyloom',
    license: 'MIT',
    modifications: 'Landmark detail v1: 3552 triangles, 354792 bytes; normalized, degenerate triangles removed, vertex albedo and authored surface/lighting attributes. Original architectural approximation; no third-party model geometry.',
  },
  {
    kind: 'model',
    name: 'CN Tower (far detail v1)',
    file: 'public/models/monument-cn-tower-far-v1.glb',
    author: 'Skyloom contributors',
    source: 'First-party authored geometry',
    url: 'https://github.com/nullvaluez/skyloom',
    license: 'MIT',
    modifications: 'Landmark detail v1: 568 triangles, 46964 bytes; normalized, degenerate triangles removed, vertex albedo and authored surface/lighting attributes. Original architectural approximation; no third-party model geometry.',
  },
  {
    kind: 'model',
    name: 'CN Tower (medium detail v1)',
    file: 'public/models/monument-cn-tower-medium-v1.glb',
    author: 'Skyloom contributors',
    source: 'First-party authored geometry',
    url: 'https://github.com/nullvaluez/skyloom',
    license: 'MIT',
    modifications: 'Landmark detail v1: 2424 triangles, 189904 bytes; normalized, degenerate triangles removed, vertex albedo and authored surface/lighting attributes. Original architectural approximation; no third-party model geometry.',
  },
  {
    kind: 'model',
    name: 'CN Tower (high detail v1)',
    file: 'public/models/monument-cn-tower-high-v1.glb',
    author: 'Skyloom contributors',
    source: 'First-party authored geometry',
    url: 'https://github.com/nullvaluez/skyloom',
    license: 'MIT',
    modifications: 'Landmark detail v1: 2424 triangles, 189904 bytes; normalized, degenerate triangles removed, vertex albedo and authored surface/lighting attributes. Original architectural approximation; no third-party model geometry.',
  },
  {
    kind: 'model',
    name: 'Burj Khalifa (far detail v1)',
    file: 'public/models/monument-burj-khalifa-far-v1.glb',
    author: 'Skyloom contributors',
    source: 'First-party authored geometry',
    url: 'https://github.com/nullvaluez/skyloom',
    license: 'MIT',
    modifications: 'Landmark detail v1: 1300 triangles, 114160 bytes; normalized, degenerate triangles removed, vertex albedo and authored surface/lighting attributes. Original architectural approximation; no third-party model geometry.',
  },
  {
    kind: 'model',
    name: 'Burj Khalifa (medium detail v1)',
    file: 'public/models/monument-burj-khalifa-medium-v1.glb',
    author: 'Skyloom contributors',
    source: 'First-party authored geometry',
    url: 'https://github.com/nullvaluez/skyloom',
    license: 'MIT',
    modifications: 'Landmark detail v1: 10836 triangles, 879216 bytes; normalized, degenerate triangles removed, vertex albedo and authored surface/lighting attributes. Original architectural approximation; no third-party model geometry.',
  },
  {
    kind: 'model',
    name: 'Burj Khalifa (high detail v1)',
    file: 'public/models/monument-burj-khalifa-high-v1.glb',
    author: 'Skyloom contributors',
    source: 'First-party authored geometry',
    url: 'https://github.com/nullvaluez/skyloom',
    license: 'MIT',
    modifications: 'Landmark detail v1: 27732 triangles, 2202220 bytes; normalized, degenerate triangles removed, vertex albedo and authored surface/lighting attributes. Original architectural approximation; no third-party model geometry.',
  },


  { kind:'data', name:'Living Earth regional context', file:'public/data/living-regions.json', author:'Natural Earth contributors', source:'Natural Earth 1:50m Admin 0 Countries', url:'https://www.naturalearthdata.com/about/terms-of-use/', license:'Public domain', modifications:'Retained country code, subregion and geometry. Used only for inferred architectural context; footprints and heights remain sourced from map data.' },
  { kind: 'audio', name: 'Immersive wind texture', file: 'public/audio/immersive/wind.ogg', author: 'IgnasD', source: 'OpenGameArt', url: 'https://opengameart.org/content/wind', license: 'CC0', modifications: 'Selected Wind.ogg; loop boundary crossfaded at runtime, filtered by cloud density and airspeed.' },
  { kind: 'audio', name: 'F-35A engine recordings', file: 'public/audio/immersive/f35a-engine-states.flac', author: 'Senior Airmen Johnny Diaz and Leighton Lucero, U.S. Air Force', source: 'DVIDS 952678 (flight line) and 1024068 (night departure)', url: 'https://www.dvidshub.net/video/952678/jasdf-f-35-taxi-and-takeoff-b-roll', license: 'Public domain (US government work)', modifications: 'Steady flight-line recordings supply the fan and core. Short excerpts of departure exhaust supply the full-power layer. Equalized, level matched and mixed by engine demand. The cockpit perspective filters these exterior recordings.' },
  { kind: 'audio', name: 'Immersive engine texture', file: 'public/audio/immersive/engine.mp3', author: 'pauliuw', source: 'OpenGameArt', url: 'https://opengameart.org/content/engine-sounds2', license: 'CC0', modifications: 'Renamed engine_sound.mp3; loop boundary crossfaded at runtime, pitch and filter follow airspeed.' },
  {
    kind: 'font',
    name: 'Archivo Black',
    file: 'public/fonts/ArchivoBlack-Regular.ttf',
    author: 'Omnibus-Type',
    source: 'Google Fonts',
    url: 'https://fonts.google.com/specimen/Archivo+Black',
    license: 'OFL 1.1',
    modifications: 'none (3D POI letters in the world + the inspect-card display face)',
  },
  {
    kind: 'font',
    name: 'Chango',
    file: 'public/fonts/Chango-Regular.ttf',
    author: 'Eduardo Tunni',
    source: 'Google Fonts',
    url: 'https://fonts.google.com/specimen/Chango',
    license: 'OFL 1.1',
    modifications: 'none (game UI headings — inspect modal)',
  },
  {
    kind: 'font',
    name: 'Patrick Hand',
    file: 'public/fonts/PatrickHand-Regular.ttf',
    author: 'Patrick Wagesreiter',
    source: 'Google Fonts',
    url: 'https://fonts.google.com/specimen/Patrick+Hand',
    license: 'OFL 1.1',
    modifications: 'none (Toy World handwritten UI)',
  },
  {
    kind: 'model',
    name: 'Airplane (widebody airliner, 787-8)',
    file: 'public/models/traffic-airliner.glb',
    author: 'Poly by Google',
    source: 'poly.pizza',
    url: 'https://poly.pizza/m/fzIXe2paBN9',
    license: 'CC-BY 3.0',
    modifications:
      'geometry merged + vertex colors baked at load; rescaled to real meters; nav-light octahedra appended (round 8)',
  },
  {
    kind: 'model',
    name: 'Airplane (regional/business jet)',
    file: 'public/models/traffic-jet.glb',
    author: 'jeremy',
    source: 'poly.pizza',
    url: 'https://poly.pizza/m/9Ev6pklkSYp',
    license: 'CC-BY 3.0',
    modifications:
      'geometry merged + vertex colors baked at load; rescaled to real meters; nav-light octahedra appended (round 8)',
  },
  {
    kind: 'model',
    name: 'Jet (military)',
    file: 'public/models/traffic-military.glb',
    author: 'Poly by Google',
    source: 'poly.pizza',
    url: 'https://poly.pizza/m/dukcCKsLDrS',
    license: 'CC-BY 3.0',
    modifications:
      "round 15: the author's base-color texture is baked to per-vertex COLOR_0 offline and the PNG dropped (the runtime bake reads material color factors only, so the textured hull shipped FLAT WHITE from round 8 to round 14) — same triangles, adaptive-subdivided only where the texture varies; geometry merged + vertex colors baked at load; rescaled to real meters; nav-light octahedra appended (round 8)",
  },
  {
    kind: 'model',
    name: 'Boeing 747',
    file: 'public/models/traffic-cargo.glb',
    author: 'Miha Lunar',
    source: 'poly.pizza',
    url: 'https://poly.pizza/m/49CLof4tP2V',
    license: 'CC-BY 3.0',
    modifications:
      'round 15: LEVELLED offline — the published file bakes the aircraft into a 25.9° nose-up/banked attitude with a further 17.9° yaw, and the loader only corrects yaw, so every cargo 747 flew permanently crabbed and nose-high (its scaled bbox was 69 × 46 × 70m; it is now 63 × 16 × 70m against a real 747 64.4 × 19.4 × 70.7m). Vertices rotated only — same 1904 triangles, material colors baked to COLOR_0; geometry merged at load; rescaled to real meters; nav-light octahedra appended (round 8)',
  },
  {
    kind: 'model',
    name: 'Small Airplane',
    file: 'public/models/traffic-prop.glb',
    author: 'Vojtěch Balák',
    source: 'poly.pizza',
    url: 'https://poly.pizza/m/7cvx6ex-xfL',
    license: 'CC-BY 3.0',
    modifications:
      'geometry merged + vertex colors baked at load; rescaled to real meters; nav-light octahedra appended (round 8)',
  },
  {
    kind: 'model',
    name: 'Airplane (sailplane / motor glider)',
    file: 'public/models/traffic-glider.glb',
    author: 'Poly by Google',
    source: 'poly.pizza',
    url: 'https://poly.pizza/m/4zE4UQ4siZa',
    license: 'CC-BY 3.0',
    modifications:
      'round 15: Z-up source re-axised to the +Y-up rig convention and its three material colors baked to per-vertex COLOR_0 offline (no geometry edits) — the glider archetype no longer reuses the Cessna prop model; geometry merged at load; rescaled to real meters; nav-light octahedra appended',
  },
  {
    kind: 'model',
    name: 'Aeroplane (low-wing piston fighter — warbird prop)',
    file: 'public/models/traffic-warbird-prop.glb',
    author: 'Gilang Romadhan',
    source: 'poly.pizza',
    url: 'https://poly.pizza/m/9VeIc0cybp4',
    license: 'CC-BY 3.0',
    modifications:
      "round 15: the author's base-color texture (green + yellow bands, dark canopy) is baked to per-vertex COLOR_0 offline and the PNG dropped, with adaptive subdivision only where the texture varies (590 → 1157 tris); no silhouette edits; geometry merged at load; rescaled to real meters; nav-light octahedra appended",
  },
  {
    kind: 'model',
    name: 'Helicopter',
    file: 'public/models/traffic-helicopter.glb',
    author: 'Zsky',
    source: 'poly.pizza',
    url: 'https://poly.pizza/m/hG2Qr0A3zR',
    license: 'CC-BY 3.0',
    modifications:
      'geometry merged + vertex colors baked at load; rescaled to real meters; nav-light octahedra appended (round 8)',
  },
  {
    kind: 'model',
    name: 'Low poly Fighter (warbird jet)',
    file: 'public/models/traffic-warbird-jet.glb',
    author: 'Stephen Graybill',
    source: 'poly.pizza',
    url: 'https://poly.pizza/m/1fi8ZIDdFCP',
    license: 'CC-BY 3.0',
    modifications:
      'round 14: downloaded as published. Round 15: its ONE white material meant the hull rendered flat white, so a natural-metal livery (aluminium upper / darker belly, red nose ring + fin band) is baked to per-vertex COLOR_0 offline — no geometry edits, 124 tris unchanged; geometry merged at load; rescaled to real meters; nav-light octahedra appended — warbird-jet archetype',
  },
  {
    kind: 'model',
    name: 'Jet (player aircraft, fighter)',
    file: 'public/models/player-jet.glb',
    author: 'jeremy',
    source: 'poly.pizza',
    url: 'https://poly.pizza/m/6fyLMORhgGK',
    license: 'CC-BY 3.0',
    modifications:
      'reoriented + rescaled at load; on the mounted clone: canopy swapped glossy (round 8), all hull materials regraded to clearcoat MeshPhysical + a per-style fresnel rim, additive nav/strobe lights, throttle afterburner cone (round 13) — GLB on disk untouched',
  },
  // --- Round 20 (C ICONS): MARQUEE MONUMENT models -------------------------
  {
    kind: 'model', name: 'Vector cinematic airframe',
    file: 'public/models/player-vector-hero-v4.glb',
    author: 'Skyloom', source: 'first-party (scripts/build-vector-aircraft.mjs)',
    url: null, license: 'MIT',
    modifications: 'Original aircraft, revision 3: fitted canopy frames, control-surface joints, recognition markings and recessed twin nozzles. Six material roles; no external geometry or textures.',
  },
  {
    kind: 'model', name: 'Vector mobile airframe',
    file: 'public/models/player-vector-mobile-v4.glb',
    author: 'Skyloom', source: 'first-party (scripts/build-vector-aircraft.mjs)',
    url: null, license: 'MIT', modifications: 'Lower tessellation of the original Vector; same silhouette and engine anchors.',
  },
  // Registered `file:`-only ON PURPOSE. verify-fleet derives the mapped traffic
  // archetype count by counting this file's runtime url literals that point
  // into the models folder, and verify-hangar pins that count at 10 — a
  // monument that added one would move both gates. (This comment is itself
  // written the long way round for the same reason: the gate regex is a plain
  // text match, so even naming the pattern here would break it.) The runtime
  // mapping lives in lib/fly/monument-models.js — the round-17
  // player-aircraft precedent.
  //
  // EVERY one was processed offline by scripts/r20-monument-bake.mjs, which is
  // why every `modifications` string below shares a stem: the app's loader is a
  // bare GLTFLoader with no draco/meshopt/KTX2 decoder, and its bake reads only
  // material colour factors × COLOR_0 — a textured GLB renders FLAT WHITE (the
  // round-15 traffic-military trap). So each model is flattened to one
  // node/mesh/primitive, its albedo resolved PER VERTEX into COLOR_0 (texture
  // sampled at each vertex UV, sRGB → linear), all textures/UVs/extensions
  // dropped, vertices welded on the exact attribute triple, and the result
  // re-axised to the monument convention (+Y up, base plane y = 0, origin at
  // the footprint centre, real proportions kept — the runtime scales by HEIGHT).
  {
    kind: 'model',
    name: 'Empire State Building (marquee monument)',
    file: 'public/models/monument-empire-state.glb',
    author: 'Thomas de Rivaz',
    source: 'poly.pizza',
    url: 'https://poly.pizza/m/ea0Q8qnyLCF',
    license: 'CC-BY 3.0',
    modifications:
      'round 20: offline monument bake (see the block header) — 400 tris unchanged, 758 → 242 verts after the weld, 13KB → 10KB; no silhouette edits',
  },
  {
    kind: 'model',
    name: 'Lady Liberty (marquee monument — Statue of Liberty)',
    file: 'public/models/monument-liberty.glb',
    author: 'Anna M',
    source: 'poly.pizza',
    url: 'https://poly.pizza/m/ef9Yd09Doxh',
    license: 'CC-BY 3.0',
    modifications:
      'round 20: offline monument bake (see the block header) — 2458 tris unchanged, 6214 → 1277 verts after the weld, 90KB → 49KB. The source verdigris (#009789) and gold flame survive into COLOR_0; the toy grade keeps that hue at palette value',
  },
  ...['far','medium','high'].map(level=>({
    kind:'model', name:`Statue of Liberty — ${level} detail`,
    file:`public/models/monument-liberty-${level}-v2.glb`,
    author:'jerryfisher; pedestal by Skyloom', source:'Sketchfab / Objaverse',
    url:'https://sketchfab.com/3d-models/statue-of-liberty-bronze-model-5b9aa58d51624f01b9009b52379bf18a',
    license:'CC-BY 4.0',
    modifications:'Bronze-model scan simplified into three LODs; verdigris copper and gold flame; authored Hunt pedestal and Fort Wood. Full provenance: public/licenses/liberty-detail.md.',
  })),
  {
    kind: 'model',
    name: 'Taj Mahal (marquee monument)',
    file: 'public/models/monument-taj-mahal.glb',
    author: 'Enter Inventive Studio',
    source: 'Google Poly archive, via Icosa Gallery',
    url: 'https://icosa.gallery/view/ajc6GfQ7_d_',
    license: 'CC-BY 3.0',
    modifications:
      "round 20: DECIMATED then baked. The source is 542,709 tris / 9.98 MB, but it is one welded shell with a single flat material and no textures or UVs, so `gltf-transform weld` + `simplify --ratio 0.011 --error 0.02` collapses it essentially losslessly to 5,890 tris / 143 KB with the bulbous dome, the four DETACHED minarets, the chattris and the plinth all intact. Then the offline monument bake (see the block header). Downloaded from the GLTF2 format root Icosa's own asset API publishes for this id (a web.archive.org mirror of the retired poly.googleusercontent.com CDN), verified as glTF v2 by magic bytes — the archive will serve an HTML error page behind a 200",
  },
  {
    kind: 'model',
    name: 'Sydney Opera House (marquee monument)',
    file: 'public/models/monument-opera-house.glb',
    author: 'Nick Reinhardt',
    source: 'Sketchfab → Google Poly archive, via Icosa Gallery',
    url: 'https://icosa.gallery/view/1viSkN0IJ-6',
    license: 'CC-BY 4.0',
    modifications:
      "round 20: PROVENANCE FIRST — the aggregator and the file DISAGREE, and the file wins. Icosa's asset API reports authorName 'Jaideep Prasad' (the uploader) and CREATIVE_COMMONS_BY v3.0; the GLB's own `asset.extras`, written by Sketchfab's exporter, names author 'Nick Reinhardt (https://sketchfab.com/Nickardiamond)', license 'CC-BY-4.0' and the original Sketchfab URL, and his page states CC Attribution with 62.4k triangles, matching the archived file's 62,420 exactly. Both readings are CC-BY, so redistribution is permitted either way; crediting the ACTUAL author under the version the asset itself declares satisfies both, and that is what the author/license fields above do. This is a chain STATED in the asset and corroborated at the author's own page — the clean inverse of the One World Trade candidate this round rejected, whose author had to be INFERRED from a triangle-count match. Then: two 4-vertex planes dropped (a water quad that inflated the footprint 1.5x and a backdrop quad that inflated the height 3.6x — with both gone the model measures 2.795 wide : 1 tall against the real building's 183/65 = 2.815); the shell and podium materials recoloured to the real Swedish-tile white and Tarana granite before baking, because the source texture's baked shading resolved to a muddy mauve and the WHITE SHELL is the identity; then the offline monument bake (see the block header) and `simplify --ratio 0.10 --error 0.012`, 62,420 → 6,217 tris / 212 KB. Downloaded from Icosa's published GLTF2 format root (a web.archive.org mirror), verified as glTF v2 by magic bytes",
  },
  {
    kind: 'model',
    name: 'Colosseum (marquee monument)',
    file: 'public/models/monument-colosseum.glb',
    author: 'CreativeTrio',
    source: 'poly.pizza',
    url: 'https://poly.pizza/m/83ftBPyiSf',
    license: 'CC0',
    modifications:
      'round 20: offline monument bake (see the block header) — 6835 tris unchanged, 20418 → 13893 verts after the weld, 713KB → 408KB. Its footprint aspect (5.0 wide : 1 tall) is much nearer the real amphitheatre (3.9) than the alternative that was first considered',
  },
  {
    kind: 'model',
    name: 'BigBen (marquee monument — the Elizabeth Tower)',
    file: 'public/models/monument-big-ben.glb',
    author: 'Daqian Dong',
    source: 'poly.pizza',
    url: 'https://poly.pizza/m/8PaQZ_nLFIQ',
    license: 'CC-BY 3.0',
    modifications:
      'round 20: offline monument bake (see the block header) — 8754 tris unchanged (the most detailed model in the marquee set; its gothic tracery is what makes the tower read), 13866 → 12314 verts, 488KB → 377KB',
  },
  {
    kind: 'model',
    name: 'Sears Tower (marquee monument — Willis Tower)',
    file: 'public/models/monument-willis.glb',
    author: 'Benjamin Weinberg',
    source: 'Google Poly archive, via Icosa Gallery',
    url: 'https://icosa.gallery/view/8WZLzwyxTA3',
    license: 'CC-BY 3.0',
    modifications:
      "round 20: offline monument bake (see the block header) — 3072 tris unchanged, 5652 → 3590 verts, 246KB → 114KB. A Google Blocks source, so its albedo came from COLOR_0 rather than a texture. Downloaded from the GLTF2 format root Icosa's own asset API publishes for this id (a web.archive.org mirror of the retired poly.googleusercontent.com CDN); the API is also where the licence CREATIVE_COMMONS_BY 3.0, the author and the 3072 triangle count are stated. The name is the author's own — the model is of the tower now called Willis",
  },
  {
    kind: 'model',
    name: 'Space Needle (marquee monument)',
    file: 'public/models/monument-space-needle.glb',
    author: 'Microsoft',
    source: 'Wikimedia Commons',
    url: 'https://commons.wikimedia.org/wiki/File:Space_Needle.stl',
    license: 'CC-BY 4.0',
    modifications:
      'round 20: binary STL → GLB through the offline monument bake (see the block header) — 3160 tris unchanged, 9480 → 6268 verts after the weld, Z-up re-axised to +Y up. STL carries no colour, so a single authored stone tone (#d9d7d1) is baked into COLOR_0',
  },
  {
    kind: 'model',
    name: 'Gateway Arch (marquee monument)',
    file: 'public/models/monument-gateway-arch.glb',
    author: 'Microsoft',
    source: 'Wikimedia Commons',
    url: 'https://commons.wikimedia.org/wiki/File:Gateway_Arch.stl',
    license: 'CC-BY 4.0',
    modifications:
      'round 20: binary STL → GLB through the offline monument bake (see the block header) — 4656 tris unchanged, 13968 → 10933 verts after the weld, Z-up re-axised to +Y up. A single authored stainless tone (#b9bec4) is baked into COLOR_0',
  },
  {
    kind: 'hdri',
    name: 'Kloofendal 48d Partly Cloudy (Pure Sky)',
    file: 'public/hdri/kloofendal_48d_partly_cloudy_puresky_2k.hdr',
    author: 'Greg Zaal',
    source: 'Poly Haven',
    url: 'https://polyhaven.com/a/kloofendal_48d_partly_cloudy_puresky',
    license: 'CC0',
    modifications: 'none (2K .hdr as published) — satellite daytime sky',
  },
  {
    kind: 'hdri',
    name: 'Qwantani Dawn (Pure Sky)',
    file: 'public/hdri/qwantani_dawn_puresky_1k.hdr',
    author: 'Jarod Guest, Sergej Majboroda',
    source: 'Poly Haven',
    url: 'https://polyhaven.com/a/qwantani_dawn_puresky',
    license: 'CC0',
    modifications: 'none (1K .hdr as published) — round 13: satellite dawn sky (time-of-day swap)',
  },
  {
    kind: 'hdri',
    name: 'Qwantani Dusk 1 (Pure Sky)',
    file: 'public/hdri/qwantani_dusk_1_puresky_1k.hdr',
    author: 'Jarod Guest, Sergej Majboroda',
    source: 'Poly Haven',
    url: 'https://polyhaven.com/a/qwantani_dusk_1_puresky',
    license: 'CC0',
    modifications: 'none (1K .hdr as published) — round 13: satellite dusk sky (time-of-day swap)',
  },
  {
    kind: 'hdri',
    name: 'Qwantani Night (Pure Sky)',
    file: 'public/hdri/qwantani_night_puresky_1k.hdr',
    author: 'Jarod Guest, Sergej Majboroda',
    source: 'Poly Haven',
    url: 'https://polyhaven.com/a/qwantani_night_puresky',
    license: 'CC0',
    modifications: 'none (1K .hdr as published) — round 13: satellite night sky (first real night since R7)',
  },
  {
    kind: 'texture',
    name: 'Clouds with Transparency',
    file: 'public/textures/cloud.png',
    author: 'WickedInsignia',
    source: 'OpenGameArt',
    url: 'https://opengameart.org/content/clouds-with-transparency',
    license: 'CC0',
    modifications: 'downscaled to 512px; RGB flattened to white (alpha carries the shape) — toy/night cloud puff',
  },
  {
    kind: 'texture',
    name: 'Particle Pack — soft cumulus puff (smoke_08)',
    file: 'public/textures/cloud-cumulus.png',
    author: 'Kenney Vleugels (Kenney.nl)',
    source: 'Kenney',
    url: 'https://kenney.nl/assets/particle-pack',
    license: 'CC0',
    modifications: 'round 13: smoke_08 resized to 512px; RGB flattened to white (alpha carries the shape) — satellite cumulus deck',
  },
  {
    kind: 'texture',
    name: 'Toon cumulus puff',
    file: 'public/textures/cloud-toon.png',
    author: 'SkyTracker (self-made)',
    source: 'first-party (scripts/gen-toon-cloud.mjs)',
    url: null,
    license: 'CC0',
    modifications: 'round 13 P5: procedurally generated 512px 2–3-step toon cumulus silhouette (white RGB, alpha shape) — toy cloud deck',
  },
  {
    kind: 'texture',
    name: 'Cirrus wisp',
    file: 'public/textures/cloud-cirrus.png',
    author: 'SkyTracker (self-made)',
    source: 'first-party (scripts/gen-cirrus.mjs)',
    url: null,
    license: 'CC0',
    modifications:
      'round 19 D: procedurally generated 512px anisotropic-fbm cirrus filament sheet (white RGB, alpha shape, peak alpha 0.72) — the satellite high deck',
  },
  {
    kind: 'texture',
    name: 'Water normals',
    file: 'public/textures/waternormals.jpg',
    author: 'three.js authors (mrdoob et al.)',
    source: 'three.js (examples/textures)',
    url: 'https://github.com/mrdoob/three.js/blob/dev/examples/textures/waternormals.jpg',
    license: 'MIT',
    modifications: 'round 13: downscaled to 512px — satellite water-glint normal map (specular sparkle)',
  },
  {
    kind: 'data',
    name: 'Current weather (open-meteo)',
    file: 'app/api/weather/route.js (live proxy — nothing is bundled)',
    author: 'Open-Meteo',
    source: 'open-meteo.com',
    url: 'https://open-meteo.com/',
    license: 'CC-BY 4.0',
    modifications:
      "round 16: the keyless free-tier `v1/forecast` current block (cloud cover, wind, visibility, precipitation, temperature) proxied through /api/weather, snapped to a 0.25° cell and normalized — it drives the live cloud deck, the overcast/fog atmosphere and the precipitation layer. CC-BY REQUIRES this credit. (The route's failover source, aviationweather.gov METAR, is US Government work in the public domain and needs none.)",
  },
  {
    kind: 'data',
    name: 'World coastlines (1:110m)',
    file: 'public/atlas/coastlines.bin',
    author: 'Natural Earth',
    source: 'naturalearthdata.com',
    url: 'https://www.naturalearthdata.com/downloads/110m-physical-vectors/',
    license: 'Public Domain',
    modifications: 'simplified + packed to a binary polyline blob (scripts/gen-atlas-map.mjs) for the Atlas map',
  },
];

// Tile/data attributions live in ./tile-sources (TERRAIN_ATTRIBUTIONS — the
// ONLY place providers are defined); the credits panel imports them from
// there directly. Not re-exported here so scripts/gen-credits.mjs can load
// this manifest in plain node without pulling in three-tile.

/**
 * Traffic archetype → GLB mapping, indexed in the worker contract order:
 * airliner, jet, prop, helicopter, military, cargo, glider, drone, unknown,
 * warbird-prop, warbird-jet, warbird-heavy, classic-transport (13 total;
 * round 14 appended indices 9–12).
 * `null` keeps the primitive-built geometry — which since round 15 carries a
 * BAKED LIVERY, so a null slot (or a failed load) is a finished look, not a
 * flat blob (drone/unknown read better as abstract shapes; warbird-heavy and
 * classic-transport still have no license-clean era-correct GLB anywhere —
 * the round-15 scout re-checked poly.pizza, Quaternius, Kenney and
 * OpenGameArt — so those two primitives ARE the shipped models).
 * targetLenM = real nose-to-tail meters the merged geometry is scaled to
 * (display scale still applies at render). yawFixRad overrides the loader's
 * tail-detection heuristic when needed.
 */
// yawFixRad is ABSOLUTE and set for every model from measured ground truth
// (scripts/inspect-glb.mjs prints each GLB's end-slab profile: the tapered
// end is the nose — except helicopters, whose thin end is the tail boom).
// Convention: nose must face -Z; models natively facing +Z get π.
// Round 8 fleet: airliner = widebody 787-8 (gear-up cruise config, nose +Z
// raw → π), jet = jeremy's regional/business jet (fuselage on X, nose +X →
// π/2 maps +X onto -Z), player = jeremy's fighter (nose +Z raw → π).
export const TRAFFIC_MODELS = [
  { url: '/models/traffic-airliner.glb', targetLenM: 57, yawFixRad: Math.PI }, // airliner (787-8)
  { url: '/models/traffic-jet.glb', targetLenM: 20, yawFixRad: Math.PI / 2 }, // jet
  { url: '/models/traffic-prop.glb', targetLenM: 9, yawFixRad: 0 }, // prop
  { url: '/models/traffic-helicopter.glb', targetLenM: 16, yawFixRad: 0 }, // helicopter
  { url: '/models/traffic-military.glb', targetLenM: 17, yawFixRad: Math.PI }, // military
  // Round 15: the 747 was LEVELLED on disk (it shipped baked into a 26°
  // nose-up/banked, 18°-yawed attitude — see its FLY_ASSETS modifications), so
  // it is now natively nose -Z / length on Z and yawFixRad stays 0.
  { url: '/models/traffic-cargo.glb', targetLenM: 70, yawFixRad: 0 }, // cargo (747)
  // Round 15: a real sailplane instead of a retinted Cessna. Measured nose +Z
  // (the source is Z-up; the offline re-axis put length on Z, tail at -Z) → π.
  // 8m fuselage ⇒ ~15m span, the standard club-class planform.
  { url: '/models/traffic-glider.glb', targetLenM: 8, yawFixRad: Math.PI }, // glider
  null, // drone — primitive quad reads better
  null, // unknown — abstract primitive stays
  // Round 14 warbird/classic archetypes (indices 9–12):
  // Round 15: warbird-prop got a real low-wing piston fighter. Measured nose
  // +Z (prop/spinner end) → π. 10m fuselage ⇒ ~12m span (P-51 is 9.8 × 11.3).
  { url: '/models/traffic-warbird-prop.glb', targetLenM: 10, yawFixRad: Math.PI }, // warbird-prop
  // warbird-jet — Graybill delta fighter; measured nose +Z (end-slab -Z 0.63
  // tail / +Z 0.13 nose) → yawFixRad = π maps +Z onto the -Z convention.
  { url: '/models/traffic-warbird-jet.glb', targetLenM: 12, yawFixRad: Math.PI }, // warbird-jet
  null, // warbird-heavy — purpose-built primitive (4-engine heavy, olive-drab livery)
  null, // classic-transport — purpose-built primitive (DC-3 planform, bare-metal livery)
];

// canopyMaterial: the hero GLB's canopy material name (materials are named
// by hex color, so the generic /canopy|glass|cockpit/i match can't see it) —
// PlayerPlane swaps it for a glossy physical material on the mounted CLONE.
export const PLAYER_MODEL = {
  url: '/models/player-jet.glb',
  targetLenM: 20,
  yawFixRad: Math.PI,
  canopyMaterial: '80DEEA',
};

/** First-party material treatment; original model credits and baked albedo remain above.
 * Source maps are reused when present. These defaults never claim an authored texture.
 */
export const MODEL_SURFACE_ROLES = {
  paintedAircraft: { roughness: 0.36, metalness: 0.28, clearcoat: 0.45, clearcoatRoughness: 0.24, envMapIntensity: 0.7 },
  canopy: { roughness: 0.17, metalness: 0.12, clearcoat: 0.8, clearcoatRoughness: 0.12, envMapIntensity: 0.9 },
  stone: { roughness: 0.84, metalness: 0, envMapIntensity: 0.55 },
  iron: { roughness: 0.57, metalness: 0.55, envMapIntensity: 0.7 },
  steel: { roughness: 0.32, metalness: 0.82, envMapIntensity: 0.85 },
  glass: { roughness: 0.26, metalness: 0.34, envMapIntensity: 0.8 },
  copper: { roughness: 0.73, metalness: 0.38, envMapIntensity: 0.6 },
  ceramic: { roughness: 0.45, metalness: 0.05, envMapIntensity: 0.65 },
};

/** Rendering contracts, separate from each source asset's unchanged credits.
 * supportedSlots describes loader capability, NOT maps claimed to exist in a
 * particular file. No supplemental texture files or third-party masks are used.
 * A reused aircraft GLB can have both a source-PBR player representation and a
 * textureless, merged traffic representation; they must not share a map claim.
 */
export const MODEL_RENDERING_PROFILES = {
  player: {
    representation: 'source-pbr-materials',
    materialMaps: { policy: 'retain-supported-embedded-maps-if-present',
      supportedSlots: ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap'],
      supplementalFiles: [] },
    materialRoles: ['paintedAircraft', 'canopy'],
    roleProvenance: 'first-party treatment; canopy selected from source material/name hints',
    lightingMask: { type: 'procedural-nav-strobe-and-rim', provenance: 'first-party',
      definition: 'components/fly/PlayerPlane.jsx', textureFiles: [] },
  },
  traffic: {
    representation: 'merged-baked-vertex-color',
    materialMaps: { policy: 'no-runtime-source-texture-sampling', usedSlots: [], supplementalFiles: [] },
    materialRoles: ['paintedAircraft'],
    roleProvenance: 'first-party shared hull treatment; source albedo remains baked in vertex color',
    lightingMask: { type: 'aEmissive', provenance: 'source emissive factors plus first-party navigation-light geometry',
      definition: 'lib/fly/model-loader.js', textureFiles: [] },
  },
  landmark: {
    representation: 'merged-baked-vertex-color',
    materialMaps: { policy: 'no-runtime-source-texture-sampling', usedSlots: [], supplementalFiles: [] },
    roleProvenance: 'first-party inferred surface treatment',
    lightingMask: { type: 'aModelLight', provenance: 'first-party-unit-height-radial-v1',
      definition: 'lib/fly/cinematic-models.js', accentDefinition: 'lib/fly/monument-models.js',
      textureFiles: [], observation: 'authored approximation, not a live lighting schedule' },
  },
};

const monumentRoles = {
  'monument-empire-state.glb': 'stone', 'monument-liberty.glb': 'copper',
  'monument-taj-mahal.glb': 'stone', 'monument-opera-house.glb': 'ceramic',
  'monument-colosseum.glb': 'stone', 'monument-big-ben.glb': 'stone',
  'monument-willis.glb': 'glass', 'monument-space-needle.glb': 'steel',
  'monument-gateway-arch.glb': 'steel',
};
for (const asset of FLY_ASSETS) {
  if (asset.kind !== 'model') continue;
  const file = asset.file.split('/').pop();
  if (file.startsWith('traffic-')) {
    asset.rendering = { traffic: MODEL_RENDERING_PROFILES.traffic };
    // The hangar reuses every mapped traffic GLB except the helicopter.
    if (file !== 'traffic-helicopter.glb') asset.rendering.player = MODEL_RENDERING_PROFILES.player;
  } else if (file === 'player-jet.glb') {
    asset.rendering = { player: MODEL_RENDERING_PROFILES.player };
  } else if (monumentRoles[file] || file.startsWith('monument-')) {
    asset.rendering = { landmark: { ...MODEL_RENDERING_PROFILES.landmark, materialRoles: [monumentRoles[file] ?? (file.includes('eiffel') ? 'iron' : file.includes('burj') ? 'glass' : 'stone')] } };
  }
}
