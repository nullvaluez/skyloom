# Fleet fidelity

## Try the aircraft

The new handling and recordings apply to all 13 playable aircraft. Enhanced
Satellite uses the revised exterior models by default. For one session with
the earlier models, use `?flags=-FLEET_FIDELITY`. This leaves handling and
recordings in place. Traffic models are unchanged.

- [Fly the F-35 over Yosemite](http://127.0.0.1:3237/?fly=yosemite&aircraft=f35) on the local review server.
- [Open the title screen with the revised fleet](http://127.0.0.1:3237/) to pick a plane and start a runway departure.
- [Compare models and listen](http://127.0.0.1:3166/?version=5) with `node scripts/review-aircraft-realism.cjs`. Drag either model to orbit both, switch the detail level, and choose an audio state. The player isolates the engine or sailplane recording. Use the game to hear airflow, wheel contact and braking together.

## Aircraft and recordings

Skyloom uses assisted, game-tuned flight. The spool times below are the
seconds for delivered power to travel about 63% of the way toward a new
command. They are game settings. Real-world performance and engine RPM
cannot be inferred from them.

| Aircraft | Response and exterior details | Spool up / down (s) | Recording used | Builder input |
| --- | --- | --- | --- | --- |
| Vector | Quick response, inlet shoulders, twin exhaust rings | 0.86 / 1.36 | F-15, DVIDS 460230 | `vector.aac` |
| Talon | Smoother roll, paired nacelle fairings | 1.10 / 1.65 | F-16, DVIDS 484383 | `talon.aac` |
| Dart | Fast banking, higher turn drag, open tailpipe and wing fences | 1.50 / 2.05 | T-38, DVIDS 997699 | `dart.aac` |
| Mustang | Fast piston response, spinner, cam covers and working flaps | 0.38 / 0.68 | John Veit, P-51s at Paine Field | `ponies.ogv` |
| Skylark | Immediate light prop response, high-wing braces and cockpit glass | 0.26 / 0.47 | JLWSound, Cessna, Freesound 322321 | `skylark.mp3` |
| Whisper | Glide trim, bank-dependent sink, spoiler covers and wing bands | Unpowered | Grotelue, sailplane, Freesound 204736 | `whisper.mp3` |
| Meridian | Light business jet, swept wings and twin rear fans | 1.30 / 2.10 | C-21A Learjet, DVIDS 987371 | `lear.aac` |
| Stratoliner | Gentle roll, long coast, revised nose, intake lips and pylons | 2.10 / 3.20 | KC-46, DVIDS 758121 | `wide.aac` |
| Leviathan | Slowest response, four fans, raised deck and cargo hatch | 2.60 / 3.80 | E-4B, DVIDS 751630 | `leviathan.aac` |
| Umbra | Smooth turns, low drag, fitted heat shields and glare panel | 1.80 / 2.60 | B-2, DVIDS 936030 | `umbra.aac` |
| F-35A | Reference spool, body-axis rolls, wing paint and nozzle finish | 1.15 / 1.85 | Existing F-35A bank, DVIDS 952678 and 1024068 | Existing FLAC |
| C-17 | Responsive transport, four fans and aft loading details | 1.90 / 2.90 | C-17, DVIDS 537723 | `c17.aac` |
| Concorde | High-speed turn penalty, double-delta paint and four exhaust collars | 1.60 / 2.40 | Kauko Helavuo, Helsinki visit | `concorde.webm` |

The fictional aircraft use recordings from comparable aircraft. Concorde's
high-power layer is reconstructed from its Helsinki landing recording. The
cockpit sound is filtered from the exterior mix. See [credits and source
links](CREDITS.md) for authors, licences and processing.

## How the systems connect

- `lib/fly/flight-character.js` supplies the flight response curves. Free flight, taxi, takeoff, approach and go-around share commanded power and delivered spool. The audio follows that output through liftoff. Rolling resistance and braking act on the ground. Sustained tight turns and climbs cost speed. Guided flight retains its continuous speed command.
- Whisper trades height for faster trim. It sinks at neutral pitch and can catch a capped, simulated updraft with a gentle pull at cruise. Tight banking increases sink. It has no powered runway departure or exhaust. Airspeed controls its three recorded airflow layers.
- `lib/fly/engine-recording.js` loops three parts of the selected FLAC. Fan, core and high-load layers crossfade continuously. Reheat follows the full-power command and closes on release, even while coasting fast. Other powered aircraft blend high load progressively. A plane change aborts a pending request and fades the old voice. Missing audio retries after 30 seconds.
- The 12 additional banks total 13,588,005 bytes. The game fetches the selected aircraft's recording when sound is running. The 26 v5 GLBs total 7,797,784 bytes. The renderer selects one size per aircraft. Five models have separate inboard flap hinges. Four transports use a single instanced fan draw apiece. The original livery slots and control names remain available.

## Rebuild and verify

Run from the repository root with installed project dependencies. The model
builder uses the eight procedural lofts and the five existing bespoke GLBs.
It only writes version 5. Skylark and Stratoliner also get baked sky visibility.

```powershell
node scripts/build-fleet-fidelity.mjs
node scripts/verify-aircraft-realism.mjs --fidelity
node scripts/verify-liveries.mjs --fidelity
node scripts/verify-living-airframe.mjs --fidelity
node scripts/verify-fleet-fidelity.mjs
node scripts/verify-player-expansion.mjs
node scripts/verify-ops-golden.mjs
node scripts/beta-checks.mjs gameplay
```

The checked-in audio can be used directly. To regenerate, place the credited
original media in one local source directory using the input names above.
For DVIDS MP4s, extract the AAC stream with `ffmpeg -i original.mp4 -vn -c:a copy vector.aac`
and use the matching filename for each row. The two Freesound inputs use
the [Cessna HQ preview](https://cdn.freesound.org/previews/322/322321_2489703-hq.mp3)
and [sailplane HQ preview](https://cdn.freesound.org/previews/204/204736_782688-hq.mp3).
The two Commons inputs use the original media linked in the credits.

```powershell
python scripts/build-fleet-audio.py .graphics-review/flightbank
node scripts/gen-credits.mjs
node scripts/verify-attribution.mjs
```

The builder requires NumPy and FFmpeg. The 32 kHz stereo loops split at
5.25 s and 11.75 s. F-35A keeps its original boundaries. The browser tests
use Chrome, Playwright and a running build.

```powershell
$env:FLY_URL='http://127.0.0.1:3237/'
node scripts/verify-fleet-audio.cjs
node scripts/verify-f35-audio.cjs
node scripts/verify-f35-flight.cjs
```

The fleet browser check switches all 13 live rigs, then renders their
recordings through Web Audio to compare power, cabin attenuation, stereo
balance and output peaks. The runway check exercises all 12 powered profiles
at 30, 60 and 144 Hz using the fixed-step airport simulation. Actual phone
playback, device performance, and final visual sign-off remain hardware checks.
