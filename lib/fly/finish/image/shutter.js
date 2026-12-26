/**
 * Photo mode's own dials: the aperture that is open, or null, and what the running frame offers the shutter: `take` (a finished
 * still), `far` (how far its points are) and `snap`, a function that is given the canvas once, right after the next picture.
 * On its own, so that the title's first words can ask for a picture without loading the engine.
 */
export const photoCamera = { lens: null, take: null, far: null, snap: null };
