/**
 * What lies on the ground goes with it. The land under one becomes finer while one stands there, and sinks or rises by a metre and more: on a street in Manhattan it was at 16.56 m as his feet touched it and
 * at 15.25 m ten seconds later, and the parachute hung at the height of his chest, through a bus. -> (y, land): how high it lies now; land: m, that of the land there now, null as long as it moves by itself.
 */
export function onTheLand() { let was = null; return (y, land) => { const now = land === null || was === null ? y : y + land - was; was = land; return now; }; }
