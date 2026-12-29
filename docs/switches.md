# Switches by pass: which file reads them, and where their record stands

Read this when you add, read or compare a switch. Moved out of CLAUDE.md on 26 December 2026, unchanged.

## The table

This prints the main switch of every block (parts inside one, like `FINISH_NEWYEAR.sound`, do not show):

```
node --no-warnings --input-type=module -e "import * as m from './lib/fly/fly-constants.js'; for (const [k, v] of Object.entries(m)) if (typeof v?.enabled === 'boolean') console.log(v.enabled ? 'on ' : 'off', k)"
```

| Switches | Read only through `lib/fly/` | Record |
|---|---|---|
| `FINISH_*` | `finish-line.js` | [Finish Line](../FLY_FINISH_LINE.md) |
| of these, since 28 December: `FINISH_FOOT` (out of the aircraft), `FINISH_NUMBERS` (true houses and their numbers), `FINISH_DOORSTEP` (a house one stands before), `FINISH_ADDRESS` (type an address, go there), `FINISH_US` (67 paints, towers, eight landmarks), all on; `FINISH_STEADY` (every picture takes the same time), `FINISH_WAY` (a change of place as one movement), `FINISH_ROCKET` (a launch at Cape Canaveral), `FINISH_SPOTTERS` (photographers who hand one a print), on since that evening; since 29 December `FINISH_WHOLE` (whoever gets the new game gets the ground under it), `FINISH_ENCOUNTERS` (what one meets, below), `FINISH_FLIGHT_DETAIL` (ten sounds over the game's own, below) and `FINISH_XMAS` (Christmas in the suburbs from above), on; only `FINISH_WING` (the wingman) is off | the same | sections 10 and 11 there; the way down is planned in [Street Level](../FLY_STREET_LEVEL.md) |
| `FINISH_ENCOUNTERS`, on: `twilight` (the second stage over Cape Canaveral, needs `FINISH_ROCKET`), `salute` and `parade` (the fire boat Station 09), `lights` (999 lights over a water), each for itself | the same; nothing of it is loaded before one is within 13 km of a water of `finish/encounters/sites.js`; days and hours in `events.js`; `?graphicsReview=1&meet=lights:run` (`salute`, `parade`, or a second instead of `run`) shows one there at any hour | `scripts/finish/verify-encounters*.mjs` hold it; `scripts/finish/encounter-stand.cjs` draws it without a build |
| `FINISH_FLIGHT_DETAIL`, on: `jet` (exhaust and cockpit air of the five fighters), `landing` (tyres, each wheel at the touch), `foot` (fall, lines, opening, cloth; with it the wind of the aircraft one has left is silent), each for itself | the same; loaded only by `finish/flight/audio/flight-audio.js`, every level in `finish/encounters/sound.js` | `scripts/finish/verify-encounters-sound.mjs` holds it; `art/finish/encounters/build-sound.py` makes the files |
| `WILD_*` (land between the cities, air, mist) | `wild-earth.js` | [Wild Earth](../FLY_WILD_EARTH.md); tools `scripts/wild-{lab,review,cost}.cjs` |
| `FAST_START` `CLOUD_ARRIVAL` `FIRST_FLIGHT` `AVIATION_MOTION` `LOW_SUN_BALANCE`; `SCENIC_FLIGHTS` `DISTANT_CITY` | `launch-pass.js`; `scenic-flags.js` | [Launch Pass](../FLY_LAUNCH_PASS.md), [scenic flights](../FLY_SCENIC_FLIGHTS.md) |
| `HORIZON_FILL` `ONE_REVEAL` `FRAME_LEAN` `STREAM_PACE` | `horizon-fill.js` `one-reveal.js` `frame-lean.js` `stream-pace.js` | [Horizon Fill](../FLY_HORIZON_FILL.md) |
| `WORLD_*` (how the satellite city is generated) | `world-pass.js` | [World Pass](../FLY_WORLD_PASS.md) |
| `LOOK_*` (air, shadows, facades, clouds, grade) | `look-<name>.js` (grade: `look-grade-flag.js`); every look term asks `lookTierAllowed` in `look-tier.js` | [Look Pass](../FLY_LOOK_PASS.md) |
| Ship Pass (frame, sky, city, light, release) | `ship-pass.js`, `player-surface.js` | [Ship Pass](../FLY_SHIP_PASS.md) |
| `CALM_HUD` `ENCOUNTER_FEEL` `CITY_FACADES` `LOUNGE_DIRECTOR` `APRON_DETAIL` | `play-pass.js` | [Play Pass](../FLY_PLAY_PASS.md) |
| Living World (`CIRRUS`, `LIGHT_SHAFTS`, `LENS_FLARE`, `FILM_GRADE` off) | `living-world.js` | [Living World](../FLY_LIVING_WORLD.md) |
| `OPS_*` `GATE_TO_GATE` `REPLAY` `FLIGHT_DECK` `CAMERA_DIRECTOR` `PLAYER_GLOW_LIGHTS` `LOUNGE_BRIDGE` (off), `LOUNGE_WALK` `LOUNGE_PIER` `LOUNGE_INSTRUMENTS` (on) | `ops-flags.js` | [Gate to Gate](../FLY_GATE_TO_GATE.md), [lounge](../FLY_OBSERVATION_LOUNGE.md), [its upper floor](../FLY_LOUNGE_SECOND_LEVEL.md) |
| `LOUNGE_MOBILE` | `lounge-mobile.js` | [Lounge on phones](../FLY_LOUNGE_MOBILE.md) |
| Lounge, cockpit and cadence of 29 November | see the record | [Lounge, cockpits, 60 FPS](../FLY_LOUNGE_COCKPITS_60FPS.md) |
| `SEA_STATE` (on), `WATER_DYNAMICS` (off) | see the records | [Ultra and the sea](../FLY_ULTRA_SEA_BUILDINGS.md), [water](../FLY_WATER_DYNAMICS.md) |
| True Earth, R25, Round 24 (streaming, light, pacing) | see the records | [True Earth](../TRUE_EARTH_PASS.md), [front door](../FLY_FRONT_DOOR_AND_VISUALS.md), [Round 24](../FLY_ROUND24.md) |
