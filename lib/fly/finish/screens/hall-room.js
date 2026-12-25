/**
 * The hall as a shape a shader can ask questions: where a ray leaves it, and whether it leaves through a door or a
 * pane. One answer serves the sun on the floor, the windows in every polished surface and the light on the aircraft.
 *
 * Stage frame: metres, x right, y up, the nose toward -z, the floor at 0. Numbers from art/finish/screens/build-hangar.py.
 */
export function roomShape({ size = 'S', doorRear = 1, doorFront = 1 } = {}) {
  const S = size === 'S';
  const w = S ? 22 : 48;
  const eave = S ? 9 : 20;
  const strips = (S ? 12 : 18) * 2;
  const first = Math.floor(strips * 0.27);
  const doorH = S ? 8.8 : 19.5;
  const half = S ? 18 : 42;
  return {
    uRoom: { value: [w, eave, S ? 15.5 : 32, S ? 20 : 48] }, // half width, eave, crown, rear end (z)
    uRoomEnds: { value: [S ? -22 : -52, eave * 0.6, eave * 0.9, S ? 1 : 10 / 6] }, // front end (z), clerestory from and to, structure scale
    uRoofLight: { value: [w * (1 - (2 * (first + 2)) / strips), w * (1 - (2 * first) / strips)] }, // the glazed strips, |x| from and to
    uDoor: { value: [half, doorH, doorH * 0.5 + 0.08, doorRear] }, // half width, height, foot of the glazing, rear open 0..1
    uDoorFront: { value: doorFront },
  };
}

/** GLSL: roomLeave(P, d, spread) -> transmission 0..1, and the point `q` where the ray leaves. */
export const ROOM_GLSL = /* glsl */ `
uniform vec4 uRoom, uRoomEnds, uDoor;
uniform vec2 uRoofLight;
uniform float uDoorFront;
float span(float x, float a, float b, float w) { return clamp((x - a) / w + .5, 0., 1.) * clamp((b - x) / w + .5, 0., 1.); }
// The light a row of bars lets through, seen with a blur of w metres.
float bars(float x, float pitch, float bar, float w) {
  float f = abs(fract(x / pitch + .5) - .5) * pitch;
  return mix(clamp((f - bar * .5) / w + .5, 0., 1.), 1. - bar / pitch, clamp(1.6 * w / pitch - .4, 0., 1.));
}
float roomArch(float x) { float s = x / uRoom.x; return uRoom.z - (uRoom.z - uRoom.y) * s * s; }
float endWall(vec2 q, float open, float w) {
  float x = abs(q.x), leaf = uDoor.x * .25, clear = open * uDoor.x * .59;
  float inDoor = span(q.y, -1., uDoor.y - .1, w);
  float pane = .86 * span(x, clear, uDoor.x, w) * span(q.y, uDoor.z, uDoor.y - .2, w) * bars(q.x + leaf * .5, leaf, .3, w) * bars(q.x, leaf / 5., .045, w) * bars(q.y - uDoor.z, (uDoor.y * .5 - .28) * .25, .04, w);
  float foot = uDoor.y + .86;
  float gable = .86 * span(q.y, foot, roomArch(q.x), w) * bars(q.x, uRoom.x / 30., .05, w) * bars(q.y - foot, 1.02 * uRoomEnds.w, .04, w);
  return inDoor * max(span(x, -1., clear, w), pane) + gable;
}
float roomLeave(vec3 P, vec3 d, float spread, out vec3 q, out float t) {
  float k = (uRoom.z - uRoom.y) / (uRoom.x * uRoom.x);
  float a = k * d.x * d.x, b = 2. * k * P.x * d.x + d.y, c = P.y - uRoom.z + k * P.x * P.x;
  float tr = a < 1e-6 ? (b > 1e-5 ? -c / b : 1e5) : (-b + sqrt(max(b * b - 4. * a * c, 0.))) / (2. * a);
  float ts = abs(d.x) < 1e-5 ? 1e5 : (sign(d.x) * uRoom.x - P.x) / d.x;
  float te = abs(d.z) < 1e-5 ? 1e5 : ((d.z > 0. ? uRoom.w : uRoomEnds.x) - P.z) / d.z;
  float tf = d.y < -1e-5 ? -P.y / d.y : 1e5;
  t = max(0., min(min(tr, ts), min(te, tf)));
  q = P + d * t;
  float w = max(t * spread, .012);
  if (tf <= t) return 0.;
  if (te <= t) return endWall(q.xy, d.z > 0. ? uDoor.w : uDoorFront, w);
  if (ts <= t) return .86 * span(q.y, uRoomEnds.y, uRoomEnds.z, w) * bars(q.z, 1., .04, w) * bars(q.y - uRoomEnds.y, (uRoomEnds.z - uRoomEnds.y) / 3., .035, w);
  return .8 * span(abs(q.x), uRoofLight.x, uRoofLight.y, w) * bars(q.z, 1.5, .04, w);
}
`;
