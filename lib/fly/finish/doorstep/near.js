import { Group, Vector4 } from 'three';
import { fetchAgain } from '../fetch-again.js';
import { openTexturePack } from '../texture-pack.js';
import { createDoorstepMaterial, meshOf, paintsOf, spans } from './doorstep-material.js';
import { buildHouse, frameOf } from './house.js';
import { readKit } from './kit.js';
import { levelOf } from './mesh.js';

const HOME = '/finish/doorstep/';
/** What all near houses share: the pictures of their stuffs, the parts of their kit. What does not come is asked for again; without its kit no house is built. */
export async function openNear(gl) {
  const [pack, heights, parts] = await Promise.all([openTexturePack(`${HOME}stuff/pack.json`, gl, { whole: true }), fetchAgain(`${HOME}stuff/heights.json`, 'json'), fetchAgain(`${HOME}kit.bin`, 'arrayBuffer')]);
  await pack.request(); const kit = readKit(parts);
  const shared = { uTone: { value: pack.maps.tone }, uForm: { value: pack.maps.form }, uSpan: { value: spans(heights, (n) => pack.layer(n)) }, uNight: { value: new Vector4() } };
  /** A house that was built somewhere else, as a mesh. paints: of its sheet; k: scene units a true metre. */
  const house = (packed, sheet, k = 1) => { const material = createDoorstepMaterial(shared, paintsOf(sheet.paints ?? {}, sheet.seed), packed, k), mesh = meshOf(packed, material); return { mesh, dispose() { mesh.geometry.dispose(); material.dispose(); } }; };
  return {
    shared, kit, house,
    /**
     * Builds on the page. sun: the way to it in the house's frame; k: scene units a true metre; metres: from where it is seen first. -> { group, stats, dispose,
     * see(metres, lens): draws it as one sees it from so far; lens: metres a pixel covers a metre away, 2 tan(fov / 2) / rows, here of 29 degrees on 1,440 rows }
     */
    build(sheet, sun = null, { k = 1, metres = 40 } = {}) {
      const frame = frameOf(sheet), group = new Group(), levels = [], stats = {}; let now = null;
      const made = {
        group, stats,
        see(far, lens = 0.000364) {
          const level = levelOf(Math.max(0, far) * lens, now); if (level === now) return; now = level;
          levels[level] ??= (() => { const t0 = performance.now(), packed = buildHouse(sheet, kit, { sun, level, frame }); return { ...house(packed, sheet, k), stats: { level, shades: packed.shade.count, corners: packed.n, triangles: packed.triangles, ms: Math.round(performance.now() - t0) } }; })();
          Object.assign(stats, levels[level].stats); group.clear(); group.add(levels[level].mesh);
        },
        dispose() { for (const l of levels) l?.dispose(); },
      };
      made.see(metres); return made;
    },
  };
}
