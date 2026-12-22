# Skyloom contributor guide

Skyloom is a browser flight game with satellite terrain, live air traffic, free flight, takeoff and landing activities, aircraft selection, and exploration. The old SkyTracker map, AR and 2D dashboard plans are retired. See [PRODUCT.md](PRODUCT.md) for the visual direction and device targets.

## Before editing

- Verify the checkout, current branch, working tree and relevant diffs. Work in the selected checkout and preserve ongoing changes, including untracked assets, captures and handoffs. Keep existing Skyloom work on its current branch unless the owner requests a change. Do not create worktrees, commit, push, deploy or enable a release on the strength of a past handoff.
- Read the nearest applicable instructions and current source before extending a subsystem. Consult the newest relevant section of [TRUE_EARTH_PASS.md](TRUE_EARTH_PASS.md) and the relevant feature record. The records describe particular builds. Check actual defaults in code and account for local edits. Old preview URLs, launch ports and approval notes are historical.
- Use the existing Next.js App Router, React, React Three Fiber, Three.js and Drei stack. Check package.json and package-lock.json for versions. Read the installed Next.js guide for the affected API before editing. Keep the current rendering engine, streaming pipeline and visual identity.

## Where to start

| Concern | Source and context |
| --- | --- |
| Startup | `app/page.js` installs URL flags before the dynamic FlyMode import and prepares scenery workers and GPU information. Preserve the `window.__flyBoot` contract in `components/fly/hud/BootScreen.jsx`. |
| Flight and activities | Start with `components/fly/FlyMode.jsx`, `stores/fly-store.js`, `lib/fly/flight-model.js`, `lib/fly/flight-operations.js` and `lib/fly/ops/touchdown.js`. See [runway flight](FLY_RUNWAY_FLIGHT.md) for takeoff, approach and touch controls. Preserve saved flights, replay and input behavior. |
| World and buildings | Trace `lib/fly/toy-world/sat-building-engine.js` and `lib/fly/toy-world/worker/sat-buildings/` alongside `lib/fly/earth-surface-material.js`. Reuse mapped footprints, existing terrain, tile caches and LODs. Check transitions at ground level and in moving flight. |
| Lighting and rendering | Read `components/fly/FlyEffectComposer.jsx`, `lib/fly/photo-flags.js`, `lib/fly/city-night.js` and the current shader and prewarm code. See the [photo review](docs/reviews/photo-fidelity/REVIEW.md) for comparison methods. |
| Aircraft, lounge and HUD | See [fleet fidelity](FLY_FLEET_FIDELITY.md), [lounge gallery](FLY_LOUNGE_GALLERY.md), `components/fly/PlayerPlane.jsx` and `components/fly/hud/`. Check both cockpit and outside views, pointer, keyboard and touch. |

## Visual and performance constraints

- Enhanced Satellite is the player baseline. Check `lib/fly/fly-constants.js` and `lib/fly/fly-pins.js` for the current switches. Compare an unmodified URL with an explicit one-load override such as `?flags=-CITY_NIGHT`. Verify feature dependencies and device gates before assuming an override took effect. Keep experimental rendering paths opt-in until the owner approves the default.
- Aim for cinematic realism at believable scale. Keep ground imagery readable, buildings anchored, lighting consistent and distant silhouettes stable. Modify shared systems instead of layering a second terrain renderer over the first. Preserve device tiers, graphics governor, worker budgets and recovery behavior. Evaluate new APIs against the installed versions and real browser support. Keep a working fallback.
- Target 60 fps. Match build, scene, route, camera, sun, weather, device tier and warm-up between comparisons. Record frame-time percentiles and worst stalls alongside throughput. Check loading, motion, tile churn, GPU memory and draw calls where relevant. Distinguish local hardware, fixtures, software rendering, emulation and physical iPhone Safari. Leave real-device acceptance pending until measured.
- Use original or authorized assets. Record provenance, redistribution rights and attribution in [CREDITS.md](CREDITS.md). Preserve provider attribution, caching limits and fallback behavior. Keep credentials and private data out of code, logs and captures.

## Orca Game Development mode

When explicitly selected, use the installed `orca-skyloom` skill. Astra 6.3 Max owns the main implementation, shared interfaces, integration and **all Blender work**. For each new substantive task, Astra supervises exactly four Opus 5.6 Extra High workers covering physics and gameplay, visual direction, art references and QA. Workers stay within their assignment, never delegate or operate Blender, and report their evidence. Respect explicit solo and read-only requests. Ordinary questions and launch greetings do not start a team.

The Opus 5.6 Extra High gameplay worker leads physics direction. Before implementation, propose the handling model, priorities and measurable targets for controls, aerodynamics, energy, recovery and ground transitions. Challenge assumptions against the current simulation. Astra Max and this lead agree on physics changes and check the result against those targets.

The Opus 5.6 Extra High graphics worker leads Skyloom's overall visual direction, including world scale, city and terrain detail, atmosphere, lighting, aircraft, camera motion and UI. Propose the look and review criteria first. Astra Max and this single graphics lead decide every graphics and design change together, including how flight feels on screen. The graphics lead must push back on each proposal with a concrete risk, counterexample or alternative. Judge moving scenes as well as stills, with matched frame times and device budgets.

Use the same two leads for follow-ups within the task. For changes spanning both areas, have the physics lead define the aircraft response and the graphics lead define how the player sees it. Resolve objections with evidence before implementing the affected decision. Report any disagreement that remains open. Keep these assignments lightweight and read-only unless explicitly authorized otherwise. Astra retains primary implementation, integration and all Blender work.

Astra checks the local `skyloom-blender` MCP connection with `inspect_scene` on the first task. For modeling, stage editable sources and exports separately, check units, axes, origins, UVs, materials, animation and triangle budgets, then re-import and inspect the result in-game. Never replace source art by default. Report missing tools and avoid claiming modeling when only a health check ran.

## Verification

CI uses Node 24 and npm. Use `npm run dev` for local development. Keep active preview servers and their outputs separate. Check `scripts/beta-checks.mjs` for the current test grouping.

- Run `npm run verify:source` for import integrity, flags, attribution and defaults. Choose `npm run test:gameplay`, `npm run test:world` or `npm run test:shaders` for affected systems. Add a focused regression check when changing behavior.
- For a release pass, follow [Explorer beta CI](.github/workflows/explorer-beta.yml). Run `npm run verify:beta`, `npm run build:beta`, `npm run smoke:beta` and `npm run smoke:ultra` in order with Chromium available. Keep evidence under `.graphics-review/beta/` and avoid concurrent writes to the same outputs.
- Report changed files, tests actually run, baseline failures, visual or performance evidence and remaining device checks. For Orca Game Development, include the verified worker count and settings plus Astra's Blender result.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
