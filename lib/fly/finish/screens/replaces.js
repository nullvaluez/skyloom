import { FINISH_SCREENS_CFG } from '../../finish-line.js';

/** Names from LEGACY (../replaced.js) that FINISH_SCREENS takes over. Not mounted while the switch is on. */
export default [
  'LabelCanvas', 'FlyHUD', 'Minimap', 'InfoCard', 'JuiceHud', 'PauseMenu', 'BootScreen', 'ExitZone', 'ExplorerGuide', 'AttributionBar', 'Atlas', 'ArrivalBanner', 'PhotoModeBar', 'Logbook', 'InspectModal', 'EncounterExperience',
  ...(FINISH_SCREENS_CFG.hall ? ['HangarPanel'] : []),
];
