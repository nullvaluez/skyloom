# Desktop: the same game as a program of its own

Owner: DESKTOP. **First in the order**: the owner assumes that the game becomes a program before the street begins (27 December 2026; an assumption, not yet a decision). What it has to fulfil, number by number: [requirements.md](requirements.md#desktop-the-program).

**State: the skeleton has been tried, nothing is built.** On 27 December the production build of the game, unchanged, started in Electron from the three small files in [reference/desktop](reference/desktop). It opened a link, streamed the land, flew over Ohio at blue hour and kept what it had loaded. That was in a cloud container: Linux, no graphics card, everything drawn by software. Not tried: Windows, a graphics card, sound, an installer, an update.

![](pictures/program-first-flight.webp)

## Verdict

1. **Electron**, around the game as it is. It brings its own Chromium, so the picture is the one the team has judged, on every computer the same version, with WebGPU for the light. Tauri and other thin shells use whatever browser the system has: not for us.
2. **The program does not make a picture faster by itself.** It is the same renderer on the same one main thread. Expect the frame rate of Chrome, no more. Speed is won in the game; the program must not lose any of it.
3. What it does bring: a disk of its own, no waiting for what was seen before, one known browser instead of many, WebGPU for certain, the fast graphics card, the whole screen, every key, and server work that takes no memory from the page.
4. The street's data and light need **no change** for it, if one rule is kept from the first day: nobody but the store touches files ([data.md](data.md)).
5. The work before a sale is not code. It is contracts: the aerial photograph, the weather and the live traffic are free to use now and not free to sell.
6. The page on the web stays. Both come from one tree and one build.

## What was tried, 27 December 2026

| | Result |
|---|---|
| Versions | Electron 45.8.2, Chromium 156.0.8078.159, Node 24.24.0; the game as built from `f45cee6` |
| Start, disk already warm, four processor threads | Next's server answers after 0.2 to 0.6 s, the page is loaded after 0.6 to 1.1 s |
| One address at every start, `skyloom://game` | yes: settings, Cache API and IndexedDB were still there at the next start |
| The page | a secure context, no Node in it; module workers run and reach `/api/…` |
| The server inside | answers only who knows the word of this start, everybody else gets 404 |
| Data from outside | weather and live traffic came through our own routes, the map tiles answer the new origin |
| The whole game | `?at=` opened the Ohio square and it flew: photograph, terrain, street lamps, trails of live traffic, instruments. 1,844 pictures of the land and 189 map tiles lay in the program's own cache afterwards |
| WebGPU | there, in the page and in a worker. No graphics card, so nothing was computed |
| The demo of the test house | opens in the program's window as it does in a browser |
| Playwright | drives it like the page: open, link, words, picture, close ([`drive.cjs`](reference/desktop/drive.cjs)) |
| Electron itself, unpacked | 275 MB (Linux) |

None of this says anything about speed.

### Traps, each of them met

| Trap | Way out |
|---|---|
| `await app.whenReady()` at the top level of `main.mjs`: the program waits for ever, without a word | `app.whenReady().then(start)`. Electron waits until the module has run through, the module for Electron |
| Fourteen requests lost at the first start, the title in the wrong typeface: with the page's `origin` header `net.fetch` refuses fonts and whatever else is asked for as "cors" | the handler takes that header away |
| The Cache API refuses addresses of a scheme of our own: *Request scheme 'skyloom' is unsupported* | every kept tile has a real `https` address and is not touched by it. Only the player's own title photographs have a short one (`lib/fly/finish/screens/own-still.js:71`, read again by `first-paint.js:41`): give them an invented `https` address, as `lib/fly/toy-world/worker/bundle-cache.js:48` does |
| A copied link would begin with `skyloom://game` | `NEXT_PUBLIC_SITE_URL` when the program is built (`shareBase`, `lib/fly/deep-link.mjs:164`) |
| Links with `target="_blank"` (11 files) lead nowhere, because the program opens no foreign windows | `https` links go to the player's browser through `shell.openExternal`, nothing else does |

## How it is put together

```
 window (Chromium)  ──  skyloom://game/…  ──►  main process  ──►  Next's own server, a utility process
                                                    │
                                                    └──►  user data folder: street store, kept tiles, saves, photos
```

**One fixed address.** The page comes from a scheme of our own, registered as standard, secure, with fetch and streams (`protocol.registerSchemesAsPrivileged`, before the program is ready) and answered by `protocol.handle`. This matters more than it looks: settings, saves and caches belong to an address. If the page came from `http://127.0.0.1:<any free port>`, the player would lose everything at each start.

**Next's server stays.** In the trial it ran from the checkout with its `node_modules`. For an installer `output: 'standalone'` gives a small folder with `server.js` (`node_modules/next/dist/docs/app/api-reference/config/next-config-js/output.md`); `public` and `.next/static` are copied beside it. `next.config.mjs` does not ask for it today, and it must be asked for only in the program's build. The server runs as a `utilityProcess`, which has Node, listens on 127.0.0.1 on any free port, and answers nobody without a word that the main process made up at this start.

**What the server does today**, all of it keeps working unchanged:

| Route | For |
|---|---|
| `aircraft`, `aircraft/[hex]` with `info`, `photo`, `route`, `aircraft/military`, `aircraft/search` | live traffic |
| `weather`, `weather/places` | weather |
| `city-height`, `land-cover` | heights and ground cover, read by byte range |
| `street` | new, with the street pass: the store. Folder from `FLY_STREET_DIR` |
| `entitlements`, `dev/device-report`, `og/flight/[id]` | not needed in the program |

**Safety.** `contextIsolation`, `sandbox`, no Node in the page, no new windows, no foreign pages; the page may reach only the hosts of the data sources. A small `preload` gives it five functions at most: the store's folder, choose a photo, whole screen, version, quit.

**One tree.** The game learns that it is a program from one module (`lib/fly/shell.js`, which reads `window.skyloom`) and from nowhere else. On the web that module says no, and not a byte of the program is in the page.

## What must change in the game

| Where | What | Why |
|---|---|---|
| `lib/fly/finish/screens/own-still.js:71`, `first-paint.js:41` | an `https` address for the player's own title photographs; old entries are let go | trap above |
| `lib/fly/server-disk.mjs:11` | the folder from the environment, else the temporary one as today | what took seconds to fetch lies in a folder that the system empties. Used today by `city-height` and `land-cover` |
| `lib/fly/offline-shell.js` | off in the program | the program is its own offline shell; a second one in between only keeps old files |
| `.env` of the program's build | `NEXT_PUBLIC_SITE_URL` | trap above |
| Settings | whole screen, at start or by F11; the browser did that until now | the game never asks for the whole screen itself |
| Saves | nothing. **Export backup** in the browser, **Import backup** in the program (`components/fly/hud/GuestSaveControls.jsx`, a file under 4 MB) takes the progress over; the program offers it once, at its first start | the program has another address, so it begins empty |
| Statistics | as today, the player's choice (`lib/fly/analytics.js`); no free text, no places | |
| Links | `skyloom://at/40.14745,-83.0772` opens the program there. Never an address in words | later |

For the street, later: `FLY_STREET_LOCAL` and `FLY_STREET_DIR` are set by the program; measuring streets in JavaScript and WebAssembly instead of Python (`copc` 0.0.9, MIT; `laz-perf` 0.0.7, Apache 2.0; see [data.md](data.md#later)); light traced on the player's card instead of by Blender, which is never shipped.

## Speed: what to try, in this order

Each on the owner's PC, both arms, the same flight, Chrome beside it.

1. **Nothing changed**: the same flight in Chrome and in the program. If the program is slower, find out why before anything else.
2. **The way to the card.** The game's shaders are translated to Direct3D 11 on Windows. A program may choose another way (`--use-angle=`, a switch of Chromium, not in Electron's documentation). Look at the frame time and at the pause when programs are linked: the notes in `lib/fly/finish/light/sun-glsl.js` say that Direct3D writes every loop out.
3. **The disk.** First picture and "ground stands" at a place seen before, with the kept tiles of the program against the browser's.
4. **Work outside the page**: what the workers do for buildings and streets could move into a utility process with memory of its own. Only if memory turns out to be the limit: on 26 December a page with ten city workers was gone on a PC short of memory.
5. `force_high_performance_gpu` on computers with two cards, `backgroundThrottling: false`.

**Offline.** A street that has been visited is there without a network: `street.json`, light, materials, the photograph and the terrain round it. "Take this place along" fetches the tiles for a circle of 5 km. Whether the photograph may be kept is a question for the contract with Esri, not for the code.

## Versions (read on 26 December 2026)

| | | |
|---|---|---|
| Electron | 45.8.2, 18 December 2026, MIT | Chromium 156, Node 24 |
| electron-builder | 26.18.0, MIT | installers for Windows, macOS, Linux; not tried |
| electron-updater | 6.8.11, MIT | updates; not tried |

Electron supports only its latest major versions: plan an update every two to three months, and film one flight before and after.

## Size

`public/` weighs 508 MB today, Electron adds roughly 100 MB to the download. Materials for the street come on top. Expect an installer of 0.8 to 1.2 GB. *Estimate.* Bring styles one does not need at once in later, a region at a time.

## Before it is given to anybody

| Subject | State | Who |
|---|---|---|
| Aerial photograph and terrain (Esri) | "A reachable keyless URL is not a production agreement" (`EXPLORER_PROVIDERS.md`). Needs an agreement on use in a game, keeping files, and pictures players share | owner |
| Weather (Open-Meteo) | free only without commerce, 10,000 calls a day | owner |
| Live traffic (adsb.lol, adsb.fi, airplanes.live) | intended use and volume to be agreed with each | owner |
| Map (OpenFreeMap), Overture, scans, registers | open; credits; the derived street tables must be offered under ODbL to those who get them | team |
| Megascans, if used | may be inside the packed program, never as loose files a player can take out: pack them, do not lay them in a folder | team |
| Fonts, sounds, models | licence for each in [CREDITS.md](../../CREDITS.md) | team |
| Signature | Windows warns of unsigned programs; a certificate or a signing service, price not checked. macOS needs a developer account and a notarised program | owner |
| Privacy | one page: what is asked from whom, what stays here; the address for "hide my house" | both |
| Updates | electron-updater, from a place the owner decides | both |

## Milestones

1. **The window.** `npm run desktop` opens the production build in Electron on the owner's PC, from the skeleton in `reference/desktop`. Written down: frame times beside Chrome, WebGPU and its adapter, the time to the first picture, the demo of the test house in both.
2. **The game at home in it.** The changes of the table above, saves taken over, whole screen, one instance, start again after a crash, an unsigned installer for the owner alone, the captures and the tour of the Finish Line run against it → **Gate 0**.
3. Measuring and light without Python and Blender → any address on a computer that has nothing but the program. Belongs to phase 4 of the [work plan](work-plan.md).
4. Signature, updates, contracts → Gate 5.

## How we will know

- `verify-street-desktop.mjs`: the packed program starts without network, opens, closes, opens again with all settings; the address of the page is the same; no port answers without the word; no request goes to a host that is not on the list; the page finds no Node.
- The tour, the captures and the soak of the Finish Line run against the program as they do against the server. Each of these tools starts Chrome by itself today (`scripts/finish/tour.cjs:30`, `soak.cjs:28`, `shoot.cjs:55`, `cpu-profile.cjs:8`, `gpu-passes.cjs:12`). They learn `--app=desktop`: one small helper starts either Chrome or the program, and nothing else differs. `drive.cjs` in the skeleton shows how Playwright starts and steers it.
- **A fair comparison of the two**: both with a window, because the program always has one and the tools run Chrome without (`--headed` in the first three; the last two have to learn it), the same size, and the same way to the card: the tools start Chrome with `--use-angle=d3d11`. Another way is a trial of its own, not a part of the comparison.
- The web page's build is the same to the byte before and after the desktop folder came.

## Files

`desktop/` at the root: `main.mjs`, `preload.cjs`, `server.mjs`, `hosts.mjs` (whom the page may ask), `builder.yml`. Nothing of it is imported by the game; `electron` and `electron-builder` are development dependencies.

## Risks

| Risk | Answer |
|---|---|
| The program is the same as the page, why bother | true for the picture. The gain is the start, the disk, one known browser and the feeling of a game; milestone 1 shows early whether that is enough |
| Next and Electron disagree on packing | [reports](https://github.com/vercel/next.js/issues/88844) exist of packages missing from the standalone folder: the check starts the packed program, not the folder |
| Two versions of the game drift apart | one tree, one module that knows the difference, every check of the game runs on both |
| A contract is refused | the photograph sits behind `lib/fly/tile-sources.js`: ask before phase 5, not after |
| Gate 1 fails and the owner chooses another engine | the program stays right for the flight; only its street part is void |

## The brief

Ready to paste behind the rules in the [work plan](work-plan.md#rules-for-every-lead).

> Your document: `docs/street-level/desktop.md`; what you must fulfil: the group DESK in `docs/street-level/requirements.md`. A skeleton that ran once is in `docs/street-level/reference/desktop/`. You make the game a program without changing what it is.
> **First:** `npm run desktop` on the owner's PC, from the skeleton. Then measure before you build anything else: the same flight in Chrome and in the program, 5120x1440, production build, both arms, and the demo of the test house in both. Write the numbers down even if they are bad.
> **Then** milestone 2, one row of the table "What must change in the game" after the other, each with its check red first.
> **Done when** the owner flies for ten minutes, closes the program, opens it, and everything is as they left it, no picture slower than in Chrome by more than three in a hundred.
> **Do not** open a port without the word, give the page Node, fork the game's code for the desktop, or publish anything: an installer for others is Gate 5.

Sources, read on 26 December 2026: [Electron 45](https://www.electronjs.org/blog/electron-45-0), [its protocol](https://www.electronjs.org/docs/latest/api/protocol), [its switches](https://www.electronjs.org/docs/latest/api/command-line-switches), [utility process](https://www.electronjs.org/docs/latest/api/utility-process), [a report on Next 16 and standalone](https://github.com/vercel/next.js/issues/88844).
