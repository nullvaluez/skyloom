# Skyloom flight and cockpit review

Built on `a574ea8`. Both switches default on. Use `?flags=-FLIGHT_FEEL,-COCKPIT_REBUILD` to restore the earlier behaviour for one page load. The links use Enhanced Satellite, the same summer light and the shipped forest. Press **4** to compare the cockpit with chase view. The regular seat preference still works.

[Fly the new cockpit and handling](http://127.0.0.1:3886/?fly=yosemite&aircraft=f35&sunUtc=2026-07-26T00:00:00Z&weather=clear) · [Compare with the original](http://127.0.0.1:3886/?fly=yosemite&aircraft=f35&flags=-COCKPIT_REBUILD,-FLIGHT_FEEL&sunUtc=2026-07-26T00:00:00Z&weather=clear) · [Cockpit only](http://127.0.0.1:3886/?fly=yosemite&aircraft=f35&flags=-FLIGHT_FEEL&sunUtc=2026-07-26T00:00:00Z&weather=clear) · [Handling only](http://127.0.0.1:3886/?fly=yosemite&aircraft=f35&flags=-COCKPIT_REBUILD&sunUtc=2026-07-26T00:00:00Z&weather=clear)

## A five-minute flight

1. Start at cruise in Yosemite. Check that the valley is visible over the glare shield, read the speed and height against both rock and sky, and move your head with the existing look controls. A glance down should reveal the same bank and heading on the main display. The map stays north up. Local shaded relief is available over the Yosemite elevation pack. Elsewhere it shows the grid, nearby places and live tracks as available.
2. Use **A** or **D** for a sustained turn. Try adding a little pull. The turn should tighten and the speed should bleed off. Ease out and check how much correction it takes to fly straight.
3. At the starting height, hold **E** or **Q** without pulling. Release near wings level. The horizon should turn all the way around the canopy, with only a small heading change. Repeat with **S** held. Watch the path bend toward the raised side of the cockpit, then downward through inverted flight. The controls fly an arc. A true barrel roll needs a timed combination of pitch and roll. There is no automatic completion.
4. Descend toward a clear stretch of the valley. Turn gently in both directions, then release. Check whether you can judge the sink from the velocity circle, the low-height readout and the passing ground. Collision stakes still apply. Use Forgiving for a relaxed comparison. Try **Roll stick** on touch and compare the diagonal with a horizontal roll.
5. In a separate approach, select Slow while lined up with Columbus (KCMH). Check for a surge when the gear extends, read the vertical speed, flare and roll out. Selecting Idle after capture should still cut power.

## What the switches cover

- `FLIGHT_FEEL` changes F-35A manual Free Flight. The simulation advances at 120 Hz with at most eight steps per render. The camera and airframe share an interpolated pose. The collision sweep uses the actual simulated hull. Autopilot and the airport model keep their existing ownership. The approach handoff carries the current sink and honours the Slow command.
- `COCKPIT_REBUILD` replaces the F-35A forward interior, panel and visor. Other aircraft retain their own layouts with a revised instrument finish, lighting and control motion. The panel is an instrument display. Its physical keys and switches are decorative. The gear lever, stick and throttle follow game state. Reduced motion suppresses the added seat movement.

## Repeatable checks

Run `node scripts/verify-flight-feel.mjs` for the same input sequences at 20, 30, 60, 120 and 144 Hz. The low pass starts at 37.722° N, 119.646° W, 1,300 m MSL, heading 088°, 200 m/s, using the packaged 2048 elevation field. The regular launch link starts higher. The check arms the existing collision system, starts each roll at two seconds and releases after one measured revolution. It also checks a deliberate cliff contact, recovery, loaded turns, climbs, dives, a short approach and rollout from seven kilometres out.

The owner review should compare comfort, readability, input latency and frame pacing on desktop and iPhone. Headless browser runs exercise the game and measure that session only.
