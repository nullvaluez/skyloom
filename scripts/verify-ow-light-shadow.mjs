/**
 * ONE WORLD LIGHT: node gate for the shadow atlas's geometry and the caster
 * registry (lib/fly/light/shadow-atlas.js). No browser, no GL.
 *
 *   node scripts/verify-ow-light-shadow.mjs
 */
import { register } from 'node:module';
register('./_node-resolve.mjs', import.meta.url);

const THREE = await import('three');
const { Vector3, Matrix4, OrthographicCamera, Mesh, InstancedMesh, BoxGeometry, MeshStandardMaterial, Group, Scene } = THREE;
const A = await import('../lib/fly/light/shadow-atlas.js');

let failed = 0;
function check(name, ok, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
  if (!ok) failed++;
}

// 1. the light basis is orthonormal and right-handed for any sun.
let worst = 0;
for (const el of [2, 10, 35, 60, 89.9]) {
  for (const az of [0, 1, 2.5, 4]) {
    const c = Math.cos((el * Math.PI) / 180);
    const L = new Vector3(Math.sin(az) * c, Math.sin((el * Math.PI) / 180), Math.cos(az) * c);
    const b = A.lightBasis(L);
    worst = Math.max(worst, Math.abs(b.F.dot(b.R)), Math.abs(b.F.dot(b.U)), Math.abs(b.R.dot(b.U)), Math.abs(b.R.y));
    worst = Math.max(worst, new Vector3().crossVectors(b.R, b.U).distanceTo(b.F.clone().negate()));
  }
}
check('1 light basis orthonormal, R horizontal, R x U = -F', worst < 1e-9, worst.toExponential(1));

// 2. snapping: the centre moves only in whole texels across the light; small moves do not crawl.
{
  const L = new Vector3(0.3, 0.8, 0.2).normalize();
  const b = A.lightBasis(L);
  const texel = 0.25, half = 260;
  const fwd = new Vector3(0, 0, -1);
  let maxFrac = 0;
  for (let i = 0; i < 200; i++) {
    const cam = new Vector3(1234.567 + i * 0.037, 400, -987.1 + i * 0.011);
    const c = A.snappedCentre(cam, fwd, half, texel, b, 0.55);
    const r = c.dot(b.R) / texel, u = c.dot(b.U) / texel;
    maxFrac = Math.max(maxFrac, Math.abs(r - Math.round(r)), Math.abs(u - Math.round(u)));
  }
  check('2 snapped centre sits on whole texels', maxFrac < 1e-6, maxFrac.toExponential(1));
}

// 3. the cascade matrix maps its own box onto tile [0,1]^3, in both depth orientations.
for (const reversed of [false, true]) {
  const L = new Vector3(-0.4, 0.6, 0.5).normalize();
  const b = A.lightBasis(L);
  const centre = new Vector3(100, 50, -300);
  const cam = new OrthographicCamera();
  const m = A.fitCascade(cam, new Matrix4(), b, centre, 260, 12000, reversed);
  const at = (r, u, f) => centre.clone().addScaledVector(b.R, r).addScaledVector(b.U, u).addScaledVector(b.F, f).applyMatrix4(m);
  const lo = at(-260, -260, 0), hi = at(260, 260, 0), mid = at(0, 0, 0);
  const near = at(0, 0, -6000), far = at(0, 0, 6000);
  const okXY = Math.abs(lo.x) < 1e-6 && Math.abs(lo.y) < 1e-6 && Math.abs(hi.x - 1) < 1e-6 && Math.abs(hi.y - 1) < 1e-6 && Math.abs(mid.x - 0.5) < 1e-6;
  const okZ = Math.abs(mid.z - 0.5) < 1e-6 && (reversed ? near.z > far.z : near.z < far.z);
  check(`3 cascade box -> tile [0,1]^3 (${reversed ? 'reversed' : 'standard'} depth)`, okXY && okZ, `mid z ${mid.z.toFixed(4)} near ${near.z.toFixed(3)} far ${far.z.toFixed(3)}`);
}

// 4. the schedule: near every frame, mid and far alternate, each at least every other frame.
{
  const seq = Array.from({ length: 8 }, (_, n) => A.cascadesDue(n));
  const ok = seq.every((d) => d[0]) && seq.every((d) => d[1] !== d[2]) && seq.every((d, n) => n === 0 || (d[1] || seq[n - 1][1]) && (d[2] || seq[n - 1][2]));
  check('4 cascade schedule: 0 every frame, 1 and 2 alternate', ok);
}

// 5. the registry: proxies share geometry and instance buffers, follow cascade policy, and go on dispose.
{
  const scene = new Scene();
  const geo = new BoxGeometry(1, 1, 1);
  const mat = new MeshStandardMaterial();
  const a = new Mesh(geo, mat);
  const inst = new InstancedMesh(geo, mat, 10);
  const grp = new Group();
  const b = new Mesh(geo, mat);
  grp.add(b);
  scene.add(a, inst, grp);
  const h1 = A.registerCasters('test/near', [a, inst], { maxCascade: 0 });
  const h2 = A.registerCasters('test/group', [grp], { minCascade: 2, maxCascade: 2 });
  let c = A.casterCensus();
  check('5 every registered mesh (groups walked once, at registration) has a proxy', c.proxies === 3, JSON.stringify(c));
  h2.update([]);
  c = A.casterCensus();
  check('6 update replaces the owner list', c.proxies === 2, JSON.stringify(c));
  h1.dispose();
  h2.dispose();
  c = A.casterCensus();
  check('7 dispose removes the owner and its proxies', c.proxies === 0 && c.owners === 0, JSON.stringify(c));
}

console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
