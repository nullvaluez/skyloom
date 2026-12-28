# Look: what it feels and looks like to stand there

Kept by the integrator, who writes down what JUDGE and the owner find. LOOK, HOUSES, GROUND and WALK build toward it. How it is rendered is in [renderer.md](renderer.md), what a house in Ohio or Alsace consists of in [style-books.md](style-books.md).

## The bar

| | |
|---|---|
| ![](pictures/rejected-today-at-eye-level.webp) | **Rejected by the owner.** Today's game from eye level. "Nowhere close." |
| ![](pictures/target-kerb.webp) | **The floor.** The same kind of street, built at true size by our own scripts and lit by traced light. No photograph and no downloaded surface in it. Gate 1 asks for this or better, drawn live, while the player moves. |
| ![](pictures/target-door.webp) | **The floor at four metres.** The same house from its own front walk. |

The number and the house are invented. The second and the third picture are the floor and not the goal, because a person who knows houses still finds their faults in seconds. The team starts by beating this list:

- the lawn is one even carpet: no clover, no worn place where one turns from the walk, no cut edge, no path to the letter box;
- the drive is too clean: no tyre marks, no oil, no hairline cracks, no patch, no moss in the joints;
- everything was finished yesterday: no board replaced, no dent in the garage door, no rust under a screw;
- the walls are too even below two metres, most of all in the shade;
- the pane beside the door mirrors an empty plain to the horizon, because behind the photographer there is no street;
- the sky is a plain blue sheet, without a cloud, a bird or a trail;
- nobody lives here: pumpkins, but no car, no bin, no newspaper, no toy, no light, no curtain half drawn, no wind.

Five faults of the first version have gone since, and must not come back: crowns like cauliflower, a blank wall at the neighbour's, a black gap under the step, orange specks over the garage door, a number hidden behind a post.

**Incredibly high means, for this project:** somebody who knows such houses looks at a still for five seconds. From the kerb they cannot say what gives it away. From four metres they name one thing at most. Then they walk, and nothing they see while walking breaks it.

## What it feels like

You typed an address. For seven seconds the Earth came toward you. Now it is quiet.

**You know it before you read it.** The roof is right, and the slope of the drive, and the house beside it that has always been a little too tall. The big tree is where it stands. Only then the number by the door.

**You are small.** Your eyes are 1.65 m above the pavement. The gutter is three times as high as you. The garage door is a wall. From the air it was a toy, now it has weight.

**The light is the light outside your window.** The sun stands where it stands, now, over that town. In a December afternoon it comes along the street from the left, every lap of the siding draws its own thin shadow, the branches of the maple lie across the garage door and move. Under the porch it is dim and warm, because the sun hits the boards of the floor and comes back up to the ceiling. On the shaded side the wall is blue, because it only sees the sky.

**It is not a picture, it goes on.** You turn your head and the pane beside the door slides from sky to branches to the house across the street, each pane a little different, because no glass is flat. A leaf comes down. Somewhere behind the houses a car goes by. Your steps change from concrete to grass.

**Closer is better, not worse.** At the door you find what nobody would have built for a flight game: the handle is worn bright where hands touch it, the paint has a rim where two coats end, there is dirt in the corner of the step, a spider has been at the lantern, the mat is not quite straight.

**It stays honest.** What was measured is right. What was guessed is typical, never strange. The game says which is which when asked, and lets you put it right.

### Four hours of the same street

| | What carries the picture |
|---|---|
| Winter sun, 5 to 15° high | long branch shadows on walls, rims of light on grass and gutters, warm walls against blue shade, glare on wet asphalt toward the sun. The owner's hour: judged first |
| Midday | short hard shadows under each lap and sill, dark porches, roofs brighter than walls |
| Covered sky | no shadow edges at all. The hardest hour to get right, the most common one in Ohio in winter. Only the soft darkness under eaves, cars and bushes, and wet surfaces, hold the picture |
| Blue hour | windows and lanterns warm against a blue world, rooms with depth, the lamp over the garage on the drive, a television that flickers in one house of twelve |

The weather is the real one. After rain the asphalt is dark and mirrors, water stands in the gutter pan, drops hang under the rail. Frost lies where the sun has not been yet. Snow lies on roofs, not under trees and not on the drive that was cleared.

## Why the old view fails, and what replaces it

| What one sees | Why | Instead |
|---|---|---|
| Windows like stickers, black panes | drawn in the shader on a flat wall | frame, sash and sill as parts, glass that mirrors the real street, a room behind ([renderer.md](renderer.md), glass) |
| Walls like cardboard | siding as painted lines, no thickness anywhere | laps that stand out 12.5 mm, boards at the corners, sills, soffits, a visible edge on everything |
| Grey, even shade | light from probes 5 m apart | light traced for this very house: blue outside, warm under the porch |
| House floats on the lawn | no contact, blurred ground | foundation wall, bed with mulch, cut lawn edge, leaves in the corner, soft dark line where things meet |
| Lawn and drive are paint | the aerial photo at 0.23 m a texel, drawn from above | blades, slabs with joints and a chamfer, a kerb with height, cracks |
| Columns are boxes, garage a grey square | nobody meant them to be seen at 5 m | base, shaft, cap; a door with 32 raised panels, a row of panes, a rubber lip |
| No sign that this is a real place | no number, no letter box, no names | number where it belongs, letter box at the kerb, street name at the corner |
| Soft, small picture | drawn at two thirds and rebuilt | whoever stands still gets up to 96 samples, as photo mode does today ([renderer.md](renderer.md), 4); at walking speed the near street is drawn at full size when there is room |

## What makes the difference, in this order

Found by adding one thing after the other to the same house ([pictures/what-light-does.webp](pictures/what-light-does.webp)).

1. **True size and thickness of everything.** A door is 2.03 m, a brick 57 mm, a lap 102 mm. A casing that is 20 mm too narrow makes a house look like a doll's house, and nobody can say why.
2. **Traced light.** With white surfaces only, the house already reads as real. No texture has ever saved flat light.
3. **A fine sun shadow.** Sharp where the thing is near the wall, soft where it is far.
4. **Glass.** Real reflection, slightly crooked panes, a room.
5. **Ground cover.** Blades, leaves, mulch, edges. The lower half of every picture on foot is ground.
6. **Variation.** No two bricks, slabs, boards, panes, shrubs or houses the same. Not random: old boards beside one that was replaced.
7. **Wear in the right places.** Water runs, hands touch, tyres roll, sun bleaches, mud splashes to 40 cm. Dirt everywhere is as false as none.
8. **Signs of life.** Things that people put down.
9. **Scanned surfaces.** They decide below two metres, and hardly matter beyond ten.

An hour spent on number 9 before number 2 is right is an hour lost.

## Light and colour, in numbers

Taken from the target scene: late October, sun 21° high in the south west, clear sky. For checks, not to be copied into other hours.

| | Sun on it | Shade: sky + bounced | Sun to shade |
|---|---|---|---|
| Wall toward the street | 2.35, 1.87, 1.27 | 0.25, 0.28, 0.32 | 8 to 1, three stops |
| Drive | 1.70, 1.35, 0.92 | 0.28, 0.37, 0.57 | 5 to 1 |
| Side wall in shade | none | 0.27, 0.30, 0.33 | |

- **Shade has a colour.** On the ground it is twice as blue as red. Under a porch, where the floor lights the ceiling, it is warm. One grey shade everywhere is the surest sign of a game.
- **Bounced light is half of all shade light on walls**, and more under roofs. Without it porches go black.
- White paint in the sun lands at about 190 of 255 in the finished picture, pale concrete at 200, a blue-grey wall in shade at 37, 53, 66. If white is at 250, nothing brighter is left for the window that catches the sun.
- Surfaces are darker than one thinks: the blue-grey siding of the target reflects 0.17 to 0.26, a butter-coloured one 0.34 to 0.62, concrete 0.36 to 0.43, asphalt mostly 0.085, a blade of grass 0.03 to 0.17, white trim 0.74, nothing 0.9.
- The target was developed with AgX, medium high contrast. The game has its own last step (`image/display.js`). Match a grey card first, then white paint, brick and lawn, one by one.
- The owner's rule stands: own colours, deep shadows, glow in the distance. Never grey, washed out, brown or one cream.

**The lens.** A house photographed too wide becomes a toy. On the 5120x1440 screen the walking camera uses 42° from top to bottom, which is 108° across; on a 16:9 screen 50°. The eye is at 1.65 m. Pictures for judging are taken at the walking lens, plus one with 25°, a normal photograph.

## Surfaces: how they behave

Colours are linear, for one middle example. Every surface varies in all four ways: from piece to piece, over a metre, by place (dirt, damp, wear), and in roughness.

| Surface | Colour | Roughness | What makes it itself |
|---|---|---|---|
| Vinyl siding | any muted colour ± 6 % a board | 0.36 to 0.52 | very fine wood grain along the board, a seam every 3.7 m with overlap, slight waves, green film low on the north side |
| Brick | 0.20, 0.06, 0.04 with 30 % spread | 0.88 | each its own tone, some darker headers, salt bloom low down, edges chipped by 1 to 3 mm |
| Mortar | 0.40, 0.37, 0.33 | 0.9 | set back 3 to 8 mm, sandy, darker where water runs |
| Asphalt shingle | 0.10, 0.09, 0.075 mixed with lighter granules | 0.9 | three layers of tabs, blends from tab to tab, dark streaks under vents, lost granules in the gutter |
| White trim | 0.74, 0.73, 0.70 | 0.31 to 0.47 | thickness of paint at edges, streaks under joints, nail heads one can just find |
| Broom-finished concrete | 0.40, 0.385, 0.355 | 0.78 to 0.92 | fine lines across the walk, darker joints, pop-outs, rust under a screw, leaf stains |
| Asphalt road | stones from 0.045 to 0.24, mostly 0.085 | 0.82, less in the wheel tracks | stones that show, tar lines over cracks, patches, darker middle, dirt toward the gutter |
| Painted steel door | even, no pattern | 0.24 | soft waves in the reflection, dust along the lower panels |
| Glass | see [renderer.md](renderer.md) | 0.02 | dust at the lower edge, drops after rain, a finger mark near the handle |
| Lawn | 0.095, 0.165, 0.030 blade, light through it warmer | 0.5 | sheen against the sun, five shades, 13 % dry, brown foot |
| Leaves on the ground | 0.36, 0.13, 0.025 | 0.6 | curled, wet ones flat and dark, more in corners and along the kerb |

The complete recipes of the target scene stand in `reference/look/mats.py`.

## Things that make it lived in

A lot gets eight to fifteen of these, chosen by style, season, weather and hour, from a seed that never changes for that house. Placed where a person would put them, never in a row, never twice the same next to each other.

Letter box with a flag · bins, on the kerb on one morning a week · a car in the drive in two houses of three · basketball hoop · hose on its reel · watering can · newspaper in its bag · parcel at the door · wet umbrella · doormat · boots · pumpkins, wreath, lights or flags by the calendar · bird feeder · garden gnome in one of eighty · rake against the wall · child's bike on its side · chalk on the drive · trampoline behind the house · satellite dish · solar panels where the photo shows them · air conditioner with its hum · electricity and gas meter · vents and pipes through the roof · chimney with a cap · gutter with leaves · splash block · house flag · "slow" sign · fire hydrant, inlet, manhole · street tree with a slab lifted by its root · street lamp · power line · curtain, blind, plant, cat or lamp in a window.

In Alsace instead: enamel number and street plate, shutters held open by a small iron figure, geraniums in summer, a bench by the door, a bicycle, a stork's nest on one roof in the town, sandstone trough, cellar door, wrought-iron sign, café chairs, a gutter in the middle of the lane.

**No people within 30 m** until somebody makes people the owner accepts. An empty street with signs of life is believed, a bad face is not. Far figures, a passing car, a cat that leaves: yes.

## In motion

- Nothing pops, flickers or swaps. New detail comes in below the size of two pixels or fades for at least 0.4 s.
- Lines that repeat (laps, blinds, shingles, railings) are quiet from every distance.
- Grass tips move by one to two centimetres with the real wind, leaves flutter, a branch shadow moves on the wall by the same wind. The house does not move.
- Turning the head smears nothing: judge film at 1.4 m/s and at 90° a second.
- Exposure adapts in about a second when one steps under the porch, by one stop at most.

## How it is judged

**JUDGE is not the one who built it.** The first eye-level picture of this project was called "convincing" by its maker, and rejected at first sight by the owner. Whoever has looked at a picture for an hour finds it good. So JUDGE is a fresh agent each time, gets the pictures without a word about how they were made, and writes down what gives them away.

**The views**, for each square, taken by script with a fixed clock, weather and seed:

| Key | Where | What it tests |
|---|---|---|
| `kerb` | 15 m from the front, eye 1.65 m | the whole house, first impression |
| `door` | 4 m | parts, shade under the porch, number |
| `touch` | 0.7 m from the wall, beside the door | surfaces |
| `feet` | straight down, edge of lawn and walk | ground |
| `street` | along the pavement | rhythm, variation, distance |
| `back` | from the door to the street | what is behind the player |
| `rear` | from the garden, 10 m behind the house | the back wall, vents, meter, tap, small windows |
| `eave` | up along the wall | roof edge, gutter, soffit |
| `window` | 1.5 m, blue hour, lamp on | glass and room |
| `drone` | 9.5 m high, 26 m away | roof, lot, neighbours |

Each at winter sun (7°), midday, covered sky and blue hour, at 5120x1440 and as a crop of 1:1 pixels; `kerb`, `door` and `street` also as film of eight seconds, walking.

**The mark.** Ten questions, 0 to 3 points each: 0 plainly a game, 1 good game, 2 one has to look for it, 3 photograph.

1 proportion · 2 light and shade · 3 edges and thickness · 4 glass · 5 walls · 6 ground · 7 plants · 8 variation and wear · 9 life · 10 calm in motion

A gate needs no 0 and no 1 in any view, and 25 of 30 on average. JUDGE names the three worst things in each view, in words that can be acted on ("the lap shadows are equally dark over the whole wall; near the downspout they should fade"). The three worst of all views are the next round. Two rounds without gain: stop, tell the integrator, think again.

**The blind test before every gate.** Six of our crops among six photographs of ordinary houses under a free licence, same size, same tone, two seconds each. A fresh agent sorts them. The owner is only asked when at least two of our six pass for photographs, and gets the pictures large, on their own screen, still and walking.

**Compare numbers, not impressions.** Lay the pixel values of ten named points beside those of the target. In the proof a wall that looked much too dark was right to within ten steps of 255.

## Never

- Darkening everything at the edges, film grain, colour fringes, dirt on the lens, or blur, to hide what is not good yet.
- Pictures of real houses from Google or from sale pages, not even for a look by agents: Google's terms forbid it, and it is other people's homes. Photographs under a free licence (Wikimedia Commons, Panoramax) may be looked at and counted when the owner has agreed, and are never used as a surface.
- A house that is strange. If nothing is known, take the plainest typical one.
- The same car, tree, pumpkin or curtain twice in one view.
- Text that cannot be read or spells nonsense.
