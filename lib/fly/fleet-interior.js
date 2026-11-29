import { createCockpitModel } from './cockpit-model.js';
import { cockpitCraftConfig, cockpitCraftDeck } from './cockpit-craft.js';
import { fitMustangDeck } from './cockpit-craft-mustang.js';
import { fitStratolinerDeck } from './cockpit-craft-stratoliner.js';
import { buildLightCockpit } from './light-cockpits.js';
import { buildTransportCockpit } from './transport-cockpits.js';

// COCKPIT_CRAFT benchmark decks fitted over their base builder (flag off: none).
const craftDecks = { stratoliner: fitStratolinerDeck, mustang: fitMustangDeck };

export function buildFleetInterior(id, scene, compact) {
  const fit = craftDecks[cockpitCraftDeck(id)];
  const {kit, finish} = createCockpitModel(scene, compact, fit ? cockpitCraftConfig() : null);
  if (!buildLightCockpit(id, kit)) buildTransportCockpit(id, kit);
  fit?.(kit);
  return finish();
}
