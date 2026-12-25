/**
 * What is paved says so when it rains (wet.js mirrors the town in it): at the end of a ground's shader, paved a GLSL
 * expression. Seven values of the scene's alpha between the largest share of indirect light and 1 hold that share in sixths.
 */
export const wetFlag = (paved) => `
#ifdef FLY_IMAGE
if (flyF.wet.y > .02 && (${paved})) gl_FragColor.a = (2041. + floor(clamp(gl_FragColor.a, 0., 1.) * 6. + .5)) / 2048.;
#endif`;
