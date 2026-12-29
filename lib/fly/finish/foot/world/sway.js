import { Vector4 } from 'three';

/** For what sways in a shader (nature/tree-material.js): where the wind goes to, how far a crown gives, and how much of this there is: 0 in the air, where every tree has the sway it always had. */
export const SWAY = { value: new Vector4(1, 0, 1, 0) };
/** Metres round whoever stands on the ground within which a car is one that can be looked at (cars.js); 0 in the air. */
export const FOOT_CARS = { value: 0 };
/** 0..1: somebody is out of his seat. From the air a tractor stands inside its trailer (traffic-lanes.js, put()); for whoever comes down it drives before it (traffic-shaders.js). */
export const FOOT_OUT = { value: 0 };
