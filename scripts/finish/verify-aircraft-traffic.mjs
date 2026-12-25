/** FINISH_AIRCRAFT: live traffic fetches a type when the first of its kind comes near, never all of them, and says what is still missing. No GPU. */
import { register } from 'node:module';
import { readFileSync } from 'node:fs';
register('../_node-resolve.mjs', import.meta.url);

const asked = [];
globalThis.location = { href: 'http://here/' }; // no Worker in node: the page unpacks the files itself
globalThis.window = { __flyTrafficShadowsOverride: { enabled: false } };
globalThis.fetch = async (url) => {
  asked.push(String(url).match(/traffic\/(.*)\.bin/)?.[1] ?? url);
  const file = readFileSync(new URL(`../../public${new URL(url).pathname}`, import.meta.url));
  return { ok: true, status: 200, arrayBuffer: async () => file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) };
};
const { PerspectiveCamera } = await import('three');
const { DetailedTraffic } = await import('../../lib/fly/detailed-traffic.js');

let bad = 0;
const check = (name, ok, detail = '') => { if (!ok) bad++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : `: ${detail}`}`); };
const fleet = new DetailedTraffic();
fleet.atlas.slot = () => 3; // no canvas in node
const camera = new PerspectiveCamera(58, 16 / 9, 1, 500000);
camera.updateProjectionMatrix();
const track = (t, distM, i) => ({ hex: `e0000${i}`, meta: { t, flight: `SKY${i}`, r: `N${i}SK` }, archetype: 0, opacity: 1, distM, flags: 0, rx: distM, rz: 0, ry: 2500, ryd: 2500, scaleK: 1, yaw: 0, bank: 0, fix1: { vE: 170, vN: 0, vUp: 0, latRad: 0.7 } });
const frame = (items) => fleet.update(items, { pos: { x: 0, y: 100, z: 0 } }, { anchor: { x: 0, z: 0 } }, 'high', null, true, 10, { camera, heightPx: 1440, modelRangeM: 25000, dt: 1 / 60, now: 10 });
const settle = async () => { for (let i = 0; i < 200; i++) { fleet.prepare(); await new Promise((r) => setTimeout(r, 1)); } };

await settle();
check('one type is loaded before any contact', asked.join() === 'a320', asked.join());
check('and the fleet is ready to be linked with it', fleet.prepare(), fleet.built);
const near = [track('A388', 900, 1), track('AT76', 700, 2), track('B77W', 60000, 3)];
frame(near);
check('a contact in range asks for its type, one far away does not', fleet.stats.waiting === 2, fleet.stats.waiting);
await settle();
frame(near);
check('both stand once their files are here', fleet.stats.waiting === 0 && fleet.stats.mid + fleet.stats.near === 2, JSON.stringify(fleet.stats));
// What an upload costs is main-thread time: from frame to frame only places change.
const drawn = fleet.families.flatMap((x) => [x.mid, x.hero]).filter((m) => m?.count), rows = () => drawn.map((m) => [m.instanceColor, m.userData.fleetA, m.userData.fleetB, m.userData.fleetLivery].map((x) => x?.version ?? 0).join('/')).join(' ');
const before = rows(), places = drawn[0].instanceMatrix.version;
near[0].rx += 5; frame(near);
check('a frame later only the places are uploaded again', rows() === before && drawn[0].instanceMatrix.version === places + 1, `${before} -> ${rows()}`);
near[0].flags = 1; frame(near);
check('and what an aircraft does when it does it', rows() !== before, rows());
check('nothing else was fetched', asked.sort().join() === 'a320,a380,atr', asked.join());
console.log(bad ? `${bad} FAILED` : 'live traffic: all checks pass');
process.exit(bad ? 1 : 0);
