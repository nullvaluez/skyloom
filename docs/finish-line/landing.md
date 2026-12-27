# LANDING: one key lands, one key leaves again

Switch `FINISH_LANDING` (needs `FINISH_PHYSICS`, `FINISH_FLIGHT`, `FINISH_SCREENS`). Code `lib/fly/finish/landing/`, `components/fly/finish/landing/`, the flying itself in `lib/fly/finish/physics/crew.js`, the camera in `lib/fly/finish/flight/camera/landing-rig.js`. Written 27 December. The contract is the head of `landing/service.js`: `runtime.landing` says everything one landing is, and lamps, words, camera and sound only read it.

**What was wrong.** Space alone never slowed a fighter under 185 knots, and it lands at 126. The helper that flies the path, puts the wheels out and flares woke with key 1 only, and nothing said so. No speed to reach, no word whether it can work, no answer when it had.

## The ten moments
| Moment | What one sees and feels |
|---|---|
| Offer | The runway ahead says its name and "You can land"; its lamps answer once |
| Taken | Space for .2 s: a wave of light wakes the runway, the engines go back |
| Slowing | One long brake that ends at landing speed about a kilometre before the runway; flaps and wheels on the way |
| In the slot | The speed and the lit box turn green, once |
| Short final | 100, 50, 40, 30, 20, 10; the eye closes in |
| Flare | Idle, the nose rises, wind only |
| Touch | Smoke, a thump, how well it was in a word and a number |
| Roll | Space is a pedal: the bar where one will stand comes closer as one presses. Spoilers, reversers, a parachute behind fighters |
| Stand | Where one is and how it was; the eye walks round to the front quarter |
| Off again | Shift at any time: from the stand with a bar where the wheels will leave, or round again from anywhere on the approach |

## The lock of the wheels
Above the speed the legs stand (`gearMax`, equivalent airspeed) and above 20,000 ft the lever does not move them, neither out nor in. One is told at once: a padlock with "gear locked" beside the speed, "Too fast for the wheels / Below 255 knots" on the picture, a knock, a buzz in the pad. Wheels that are out while one gets faster warn from 92 % of the limit and go in by themselves before it. The helper keeps to the same rule.

## Who does what
| File | Job |
|---|---|
| `service.js`, `sense.js`, `plan.js`, `ahead.js` | What a landing is, how it is recognised, the one law of the long brake, the strip ahead |
| `marks.js`, `marks-shader.js`, `Marks.jsx` | The lamps that lie still in the runway: box, bar, waves; only the light moves |
| `words.js`, `book.js` | Speed to have, runway left, the sentences; the softest landing of every aircraft on every runway |
| `sound.js`, `pad.js`, `public/finish/landing/sound/` | Joints, brakes, machinery, tones; the pad |
| `chute.js`, `chute-cloth.js`, `Chute.jsx`, `art/finish/landing/` | The brake parachute, baked cloth |
| `brakes.js`, `reversers.js` | What discs and reversers show |

## Checks and tools
`scripts/finish/verify-landing*.mjs`; `node scripts/finish/verify-landing-fleet.mjs table` prints touch, roll, take-off and climb of all 27 types.

## Traps
- `landing.after` runs in `physics/service.js` before the early return for an unknown ground, or every field stands still higher than 260 m.
- A landing just taken sets `next = 0` in `sense.js`, or the core pulls its own airbrake for a quarter second.
- Whatever changes `c.approach` in `crew.js` must leave `aim` alone: the limit of the path reads it, and it dived with 9 degrees.
- A bar that lights up somewhere new is put there while it is dark, or it slides over the runway.
- The eye goes from one framing to the next by distance and by the wheels, never by seconds.
- `rollSpeed()` is the spin of the wheels, not the speed over the ground.
- What an aircraft tears off the ground asks `runtime.airfields.toPaving`: no sand off a runway in the desert.
