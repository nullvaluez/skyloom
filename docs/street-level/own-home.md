# Own home: from "a house like mine" to "my house"

Owner: OWN HOME (starts after Gate 3, needs HOUSES and SURVEY). Nothing in this document has been tried; numbers are targets or estimates.

## Verdict

1. No free source knows the colour of a front door. The player does. **Ten answers, two minutes, turn a typical house into theirs.** This is the cheapest step in the whole plan and the one people will talk about.
2. The editor is not a form. One stands before the house, points at a part, chooses, and it changes there.
3. What is kept are **facts, not geometry**: "the door is dark red, has a side light on the left". The builder of the houses does the rest, today's and any better one.
4. A photo of one's own house is **measured, never glued on**. A photo as a wall brings its own sun, its own car and its own blur, and at the next hour it is wrong.
5. A phone scan of the real house can be shown beside the built one. It is an extra for one hour of one day: it cannot be relit.
6. Everything stays on this computer. No photo, no answer and no address leaves it.

## The order of truth

`player` > `measured` > `mapped` > `style`, field by field. The measured file is never changed: `street.square()` lays `mine.json` over `street.json` when it is read, and every field says where it comes from. "Back to what was measured" is always one press.

```json
{
  "v": 1,
  "square": "17/<x>/<y>",
  "houses": {
    "<overture id>": {
      "home": true,
      "said": {
        "front": { "wall": 3 },
        "walls": { "lower": { "kind": "brick", "rgb": "#7a3d2e" }, "upper": { "kind": "siding", "rgb": "#73828c" } },
        "door": { "kind": "six-panel", "rgb": "#7c2422", "light": "right" },
        "garage": { "doors": [{ "width": 4.88, "panes": true, "rgb": "#dfdeda" }] },
        "windows": [{ "wall": 3, "floor": 1, "at": 2.4, "width": 0.91, "height": 1.52, "bars": "3x2" }],
        "number": { "text": "1126", "at": "door", "make": "plate" }
      }
    }
  },
  "trees": { "gone": ["<tree id>"], "new": [{ "at": [4.1, -9.8], "kind": "maple", "height": 9 }] },
  "things": [{ "kind": "car", "at": [9.4, -8.0], "turn": 178, "rgb": "#2b3a4d" }],
  "hidden": []
}
```

Units and axes are those of `street.json` ([data.md](data.md)); the example is invented. A field the builder does not know is kept and ignored. If Overture gives the house a new id, it is found again by the middle of its outline (within 4 m) and its area (within 20 %); the id it was first seen under stays as its seed, so that nothing guessed changes.

## The ten questions

Offered once, at the first visit to a saved home, as a quiet line: **"Not quite right? E."** Each question lights up its part of the house, shows three to eight choices as small real pieces, and takes the most likely one as given. Skipping is always possible, the order is by what changes the picture most.

| | Question | Choices | First guess from |
|---|---|---|---|
| 1 | Is this the front? | yes, or point at the right wall | the data, 41 of 41 in Ohio |
| 2 | What are the walls made of, below and above? | brick, stone, siding, plaster, timber | style book |
| 3 | Which colour? | eight from the style book, then a free one | style book |
| 4 | The roof? | six | the photograph from above |
| 5 | The front door? | eight kinds, colour, side light left, right, both, above | style book |
| 6 | The garage? | none, one wide, two, three; panes or not | the scan and the drive |
| 7 | A porch? | none, small roof, with posts, along the whole front | the scan |
| 8 | The windows? | how many above and below; bars or none; shutters or none | the front search |
| 9 | The trees? | press on one: gone, taller, smaller, other kind; press on the lawn: new | the scan, some years old |
| 10 | What is always there? | car, flag, hoop, bench, trampoline, lamp left on, dog | nothing |

After that everything can be pointed at. A window can be dragged along the wall and pulled larger; it snaps to its neighbours' heads and sills, because on real houses they line up.

**How it feels.** The camera steps back by itself to where the part is seen best. A change stands there in under half a second, the light on it follows within a few seconds, by a fade. One line of words at a time. No property panel, no numbers unless asked for. Undo with the usual keys.

**What makes a change quick.** Only this house is built again (at most 60 ms in a worker, [houses.md](houses.md)). Its new points take the light of the nearest old ones until the light of the lot has been traced again.

## Photos of one's own house

For players who want it exact. Milestone 3.

1. Choose a picture from this computer, taken from the street, any phone. The place and the time in the file are thrown away at once.
2. Press on the four corners of the front wall, or of the garage door. The wall's width is known from the outline, its eave from the scan, so the picture is laid straight and true to size.
3. Now the front lies on the built wall as a faint drawing. Windows, door and lantern are pulled into place over it, or found by their edges.
4. Colours: press on the wall **in the shade** and on something white in the same light, a window frame for instance. The two together give the colour without that day's sun.
5. The picture is put away in `.street-data/mine/`. What was read from it stands in `mine.json`.

Several pictures (sides, back, garden) are better than one. Neighbours' houses in them are not used.

**A machine that reads the picture** could answer all ten questions at once. It would mean sending a photograph of somebody's home to a service, and a key. Not in the prototype. If it is wanted later: the owner decides, the player is asked each time, and a model that runs on the player's own card is looked for first.

## A scan of the real house

Milestone 4, only if the owner wants it, and only for one's own house. A walk round the house with a phone camera, three to five minutes, covered sky, becomes a cloud of a few million soft points (Gaussian splats) that looks like the film.

| Step | Tool | State on 26 December 2026 |
|---|---|---|
| Film to camera positions | COLMAP | licence BSD as far as known, check |
| Positions to splats | [Brush](https://github.com/ArthurBrussee/brush), Apache 2.0, runs on the player's own card | read, not tried |
| Another trainer | LichtFeld Studio 0.5.5 | licence not checked |
| Drawing them in three.js, WebGL2 | [Spark](https://github.com/sparkjsdev/spark) 2.5.0, MIT, needs three r180 or later | read, not tried |

How it stands in the street: the player presses on three corners of the roof in the scan, whose true places are known; the cloud is cut at the lot line; the built house steps back and stays as an invisible body that throws shadows and stops one's steps. What it cannot do: another hour, another season, lit windows, a clean look below one metre, anything nobody filmed. So it is a switch on the street, **Built · As filmed**, the hour goes to that of the film, and the words say so.

Judge it honestly against the built house once that stands. It may turn out that nobody needs it.

## Hide a house

In the list of what is known, for every house: **Hide this house**. It becomes a plain closed house without number, colour or things, and stays so on this computer. Before the game is given to others there must be an address where anybody can ask for it without playing, and the list travels with the game ([data.md](data.md), privacy).

## Files

`lib/fly/finish/street/mine/`: `merge.js` (pure: measured and said to one), `questions.js` (which one next), `straight.js` (four corners to a flat wall, pure), `again.js` (finding a house again after a new release). `components/fly/finish/street/Editor.jsx`. Seams: the store of SURVEY, the builder of HOUSES, the camera of WALK.

## Milestones

1. `mine.json`, merging, the first five questions, on the bench → HOUSES sees early which fields its builder must take.
2. All ten, dragging, trees and things, in the game → Gate 4.
3. Photos.
4. The scan lane, if wanted.

## How we will know

- `verify-street-mine.mjs`: merging changes nothing that was not said; a new measurement keeps every answer; a file from the previous version still opens; a broken file is set aside, never overwritten; no request leaves the computer while editing.
- The owner makes their own home. Time until they say "that is it", and the list of what they could not say.

## Risks

| Risk | Answer |
|---|---|
| Too many choices, nobody finishes | the most likely one is always given; after three answers the house is already better |
| Answers and measurement contradict each other, a window in a chimney | the builder moves the smaller thing and shows it |
| Answers are lost with the browser's memory | they lie in the store on disk, not in the browser; one press writes them to a file |
| A photo ends up in the repository | `.street-data/` is ignored by git (phase 0 adds the line), and `verify-street-private.mjs` looks for pictures and numbers in what is about to be committed |
