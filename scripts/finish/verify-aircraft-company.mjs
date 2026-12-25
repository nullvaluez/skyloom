/** An aircraft beside us (lib/fly/finish/aircraft/near/company.js): it answers whoever holds station or rocks his wings, once, and nobody else; and it rides in our air. */
import { imp } from './fixtures/flight-stage.mjs';

const { Company, blinks, lasts, rocking } = await imp('finish/aircraft/near/company.js');
const D = 180 / Math.PI;
let bad = 0;
const check = (name, ok, detail = '') => { if (!ok) bad++; process.exitCode = bad ? 1 : 0; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail && `: ${detail}`}`); };
/** We fly north at 220 m/s; an A320 flies beside us, `right` metres to our right and `ahead` before us, `faster` m/s faster. */
function meet({ right = 70, ahead = 5, faster = 0, sec = 40, bank = () => 0, lively = 0.8, hex = 'abc123', length = 38 } = {}) {
  const c = new Company();
  const s = { pos: { x: 0, y: 9000, z: 0 }, k: 1.3, vel: { x: 0, y: 0, z: -220 }, bank: 0, ride: { lively } };
  const it = { hex, flags: 0, distM: 0, fix1: { vE: 0, vN: 220 + faster, vUp: 0 }, yaw: 0, rx: 0, rz: 0, fleetType: { spec: { length } } };
  const log = [];
  for (let i = 0; i < sec * 60; i++) {
    const t = i / 60;
    const z = ahead + faster * t;
    Object.assign(it, { rx: right * s.k, rz: -z * s.k, distM: Math.hypot(right, z) });
    s.bank = bank(t);
    c.frame([it], { flightState: s }, 1 / 60);
    const state = { landing: false };
    c.lamps(it, state);
    const way = c.sway(it, {});
    log.push({ t, told: !!c.told, lamp: state.landing, roll: way.roll * D, y: way.y, left: c.crew.left * D, right: c.crew.right * D, wave: c.crew.wave });
  }
  return log;
}
const told = (log) => log.filter((r) => r.told).map((r) => r.t);
{
  const log = meet();
  const at = told(log)[0];
  const after = log.filter((r) => r.t > at && r.t < at + lasts(38));
  let on = 0;
  after.forEach((r, i) => { if (r.lamp && !after[i - 1]?.lamp) on++; });
  check('who holds station for four seconds is answered, once', told(log).length === 1 && at > 3.9 && at < 4.5, `after ${at?.toFixed(1)} s`);
  check('the landing lamps blink twice, the wings rock to both sides by some nine degrees, a hand waves', on === 2 && Math.max(...after.map((r) => r.roll)) > 7 && Math.min(...after.map((r) => r.roll)) < -7 && Math.max(...after.map((r) => r.wave)) > 0.9, `${on} blinks, ${Math.min(...after.map((r) => r.roll)).toFixed(1)} to ${Math.max(...after.map((r) => r.roll)).toFixed(1)} deg`);
  const late = log.find((r) => r.t > 2.6);
  check('his head turns to us, on our side first', Math.abs(late.left) > 60 && Math.abs(late.right) < 20, `we are to his left: ${late.left.toFixed(0)} deg to the left, the other one ${late.right.toFixed(0)}`);
}
{
  const log = meet({ right: -70 });
  const late = log.find((r) => r.t > 2.6);
  check('to the other side when we are there', late.right < -60 && Math.abs(late.left) < 20, `${late.right.toFixed(0)} deg`);
}
check('nobody answers who overtakes at forty metres a second', told(meet({ faster: 40, ahead: -300, sec: 12 })).length === 0);
check('nor one from behind whom we stand, where nobody can see us', told(meet({ right: 8, ahead: 120 })).length === 0);
check('nor one four hundred metres off', told(meet({ right: 400 })).length === 0);
{
  const rock = (t) => (t > 1.5 && t < 2.5 ? 0.35 : t > 2.7 && t < 3.6 ? -0.35 : 0);
  const quick = told(meet({ bank: rock }))[0];
  check('rock your wings and he rocks his at once', quick > 3.5 && quick < 3.9, `${quick?.toFixed(1)} s`);
  const again = told(meet({ sec: 40, bank: (t) => rock(t - 18) }));
  check('and once more when you do it again', again.length === 2, again.map((t) => t.toFixed(1)).join(', '));
}
{
  const small = Math.max(...Array.from({ length: 600 }, (_, i) => rocking(i / 60, 37))) * D;
  const big = Math.max(...Array.from({ length: 600 }, (_, i) => rocking(i / 60, 73))) * D;
  check('a heavy one rocks less and slower', big < 0.7 * small && lasts(73) > lasts(37) + 2, `${small.toFixed(1)} and ${big.toFixed(1)} deg`);
  check('two blinks', [0.2, 0.6, 1, 1.5].map(blinks).join() === 'true,false,true,false');
}
{
  const spread = (lively) => { const ys = meet({ lively, sec: 60 }).map((r) => r.y); return Math.max(...ys) - Math.min(...ys); };
  const rough = spread(1);
  const calm = spread(0);
  check('it floats where we float, and hardly at all above the clouds', rough > 0.6 && rough < 2.6 && calm < 0.2, `${rough.toFixed(2)} m, ${calm.toFixed(2)} m`);
}
