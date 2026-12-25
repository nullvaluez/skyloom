import assert from 'node:assert/strict';
import { register } from 'node:module';
register('./_node-resolve.mjs', import.meta.url);

const pad = { index: 0, mapping: 'standard', axes: [0, 0], connected: true, buttons: Array.from({length: 8}, () => ({value: 0, pressed: false})) };
const host = new EventTarget();
globalThis.window = Object.assign(host, { location: { search: '?flags=SCENIC_FLIGHTS' }, __flyFinishFlightOverride: { enabled: false } }); // the controller of the game before the finish-line pass
globalThis.document = { hasFocus: () => true };
Object.defineProperty(navigator, 'getGamepads', {value: () => [pad]});
const { installUrlFlags } = await import('../lib/fly/fly-pins.js');
installUrlFlags();
const { InputController } = await import('../lib/fly/input-controller.js');
const { speedResponse } = await import('../lib/fly/scenic-motion.js');
const { departureCatalog } = await import('../lib/fly/scenic-places.js');
const { FEATURED_DESTINATIONS, searchDestinations } = await import('../lib/fly/flight-plan.js');

const input = new InputController();
input.attach(new EventTarget());
const send = type => host.dispatchEvent(Object.assign(new Event(type), {gamepad: pad}));
send('gamepadconnected');
const tick = () => { input.sampleGamepad(true); return input.read(); };
assert.equal(tick().turn, 0);
pad.axes[0] = .04;
assert.equal(tick().turn, 0);
pad.axes[0] = .72;
pad.axes[1] = .4;
const bank = tick();
assert.ok(bank.turn > 0 && bank.turn < 1 && bank.pitch > 0 && bank.pitchIntent);
input.keys.add('a');
assert.ok(tick().turn < 0);
input.keys.clear();
pad.buttons[0].pressed = true;
pad.buttons[7].value = 1;
assert.equal(tick().boost, true);
assert.ok(input.consumePress('4'));
tick();
assert.equal(input.consumePress('4'), false);
input.neutralize();
assert.equal(tick().turn, 0);
assert.equal(tick().boost, false);
pad.buttons[0].pressed = false;
pad.buttons[7].value = 0;
pad.axes.fill(0);
tick();
pad.buttons[6].value = 1;
assert.equal(tick().speedPreset, 'slow');
send('gamepaddisconnected');
assert.equal(tick().speedPreset, 'cruise');
assert.equal(tick().roll, 0);
input.detach();
console.log('PASS standard gamepad neutral rearm, dead zone, steering, camera edge, keyboard priority, slow, boost and disconnect');

const heading = [];
for (const hz of [30,60,120]) {
  const f = { cfg: { accel: 20 }, speed: 60 }, rig = {};
  const read = (on=true) => speedResponse(rig,f,1/hz,on);
  assert.equal(read(),0);
  for (let i=0; i<hz; i++) { f.speed += 10/hz; read(); }
  heading.push(rig.surge);
  assert.ok(Math.abs(rig.surge-.5) < .003);
  for (let i=0; i<hz; i++) { f.speed -= 10/hz; read(); }
  assert.ok(Math.abs(rig.surge+.5) < .003);
  f.speed += 100;
  assert.equal(read(),0);
  f.speed -= .1;
  assert.equal(read(false),0);
}
assert.ok(Math.max(...heading)-Math.min(...heading) < 1e-10);
console.log('PASS acceleration, braking, warp and reduced-motion response at 30/60/120 Hz');

const catalog = departureCatalog();
const all = [...FEATURED_DESTINATIONS, ...searchDestinations('JFK')];
for (const d of all) {
  const e = catalog.entry(d);
  assert.ok(e,d.id);
  const resolved = catalog.destination(e.key);
  assert.equal(resolved.id, d.id);
  assert.equal(resolved.headingDeg, d.headingDeg);
  assert.equal(resolved.altM, d.altM);
}
assert.equal(catalog.destination('city:Missing'),null);
console.log('PASS favorite and recent Atlas keys resolve to the same featured and searched approaches');
