# Design system: De Gladys Memorial Lodge

The short version of how this site is meant to look and move. Business facts live in
`property-config.json`; the scroll story is in `docs/STORYBOARD.md`; client rules are in `docs/BRIEF.md`.

## Concept card

- **Idea:** the visit starts before you arrive. The page is one arrival, from the sky to the gate, through the door and into your room.
- **Metaphor:** a gate, and the lamps lit on either side of it.
- **Signature:** the walk inside (the arch opens and you walk the corridor into each priced room), then the gate itself, modelled, to open and light by hand.
- **Motion verb: it opens.** Things part from their centre line, like two leaves of a gate.
- **Emotion:** expected. Someone left the lamp on for you.
- **Light:** sunshine. The client found the first version too dark (2026-12-14). See "Light" below.
- **Screenshot:** a rose sky, the lamps just lit, "From first light / to the last lamp."

## The verb, role by role

| Role | What opens |
|---|---|
| Preloader, and jumps between distant sections | two full-height leaves close, then part (`Seal`, `GateJump`) |
| Buttons | a gold fill opens from the centre line; the arrow leaves and a new one arrives |
| Nav, text links | the underline opens from its centre, over a quieter resting line; the current section keeps its line |
| Pictures | clip from a smaller frame, a slit or the arch |
| The price list's arch | the next room opens from the centre line; a room with no picture shuts instead |
| Bands of ornament | open from their middle, once |
| The gate itself | the leaf swings on its hinge, with weight; lighting the lamps, if the guest asks, turns the whole section to night |
| The way to the lodge | the route draws itself, the camera comes down to the car, and the afternoon turns gold, then rose, as it drives |
| Utility (stepper, legal) | colour change only |

Timing, for anything answering a hand: 280ms to open and 180ms to close, `--ease-out`, as interruptible
transitions (never keyframes). Presses give to 97% in 160ms. The gate closes in 380ms and opens in 600ms.
From the keyboard nothing is waited for: a jump lands at once, with no gate.

Eases: `expo.out` arrivals, `power4.inOut` masks, `power2.out` small UI. Reduced motion: none of the movement, all of the states.

One exception: the price list does not open. It slides up over the last room, so the tour ends on a picture and not
on an empty screen.

## Light

The page is a bright day that ends at sunset, and never goes to night by itself.

- **No dark screens.** Every ground is ivory, sun or blush. Wine is for words, buttons and the ribbons, not for backgrounds. Measured down the whole page, no screen is darker than 35% and the average is about 76% (it was 47% on a desktop and 41% on a phone).
- **Words over film stand on a wash of light**, never a dark shade.
- **The films are graded, not repainted:** blue back in the sky, white in the clouds, warm walls, sunlight from the top right. The recipes are in `prepare-web-media.sh`, `prepare-interior.mjs` and `drive/grade.mjs`.
- **Evening means a rose sky with the lamps lit.** The films stop there.
- **One exception, by hand only:** "Light the lamps" on the gate turns that section to night. Nothing else does, and it never happens by itself.

## The drive

"Find us" is the one place the page explains rather than shows. It is a film made ahead of time from a model of the
real streets: black tarmac, red earth, the plain houses and trees of the place, one wine SUV and one amber line.
It replaced a toy-like live model on 2026-12-14, when the client asked for a realistic one.

- **The turnings come first.** Each has a number and an arrow, the same over the film, on the flat map and in the list, and the camera slows for it. They are plainly drawn in the page's own colours, never made to look like real road signs.
- **Amber is the way**, and only the way: the line on the road, with arrows along it, up to the lodge's big gate.
- **The title pays off.** "Look for the lamps." is said in daylight; the last thing to happen is the lamps, lit, at the gate, under a sunset and not a night sky.
- **The car is the subject, from the first picture to the last.** It is standing on the road when the film comes up, stays at one size on the same place of the screen, and is never left for a view from the air. (The first film climbed over the town; the client lost sight of the car.) Where the guest is on the whole way is the small map's job, on the card.
- **A straight road looks straight.** The line is smoothed over the kinks of the map data, and the camera turns with the road, so on the long run the car keeps one place, one size and one angle. A guest scrolls through fewer metres a picture there, so the road's markings never seem to run backwards.
- **It ends at home.** The gate opens, the car goes in and parks beside the porch, the gate shuts behind it and its lamps go out.
- **The scroll is the throttle.** Nothing moves by itself. Stop, and the car waits. The film follows the scroll on a spring that never overshoots, so a wheel's clicks come out as one glide.
- **The address never leaves** on a desktop, and comes first on a phone, where a "Directions on Google" button also stays beside the directions. The drive is never in the way of the facts.
- **The four directions are text**, beside or under the film. On a desktop each is a button that drives there.
- **It must match the map.** Streets, turns and distances are real; houses and trees are partly made up, and the credit says so. The lodge's wall is whole, with the big gate for cars and the small one for people.

## The gate

A three.js model (`scripts/gate/model.mjs`), one camera, real materials and two hours of light: afternoon on the
ivory page, lamplight on a wine one when the guest lights the lamps. It is photographed ahead of time and the page shows the photographs, so every
visitor sees the same gate, on any phone and without WebGL.
It shows only what the property photograph shows: two capped posts, amber egg lamps, a dark leaf with gold scrollwork
and gilded points. Do not add parts the photograph does not have, and keep "a 3D model" and "not to scale" beside it.
It replaced an isometric line drawing on 2026-12-14, at the client's request for something realistic.

## The ornament

Only what is on the lodge's own gate: gold scrollwork and the knot it grows from. The shapes
live in `src/lib/gate/ornament.ts` and are drawn into the bands by `scripts/build-ornament.mjs`; the modelled gate has its own casting.

- **The ribbon** of scrollwork runs above the price list, the map and the last screen. One design, three places, no more. (A row of the gate's points was tried above the price list and the last screen; the client preferred the scrollwork, 2026-12-14.) The points stay on the gate itself, where they really are.
- **Paper** (the scrollwork, very faint) is for the last screen and the shut arch only.
- **The arch** is the lobby's white arch, with two fine frames stepping back like the caps on the gateposts. Rooms only.

Taken from four hotel sites the client admires (Hotel du Tasso, The Vineyard, Grand Hotel Vesuvio, Schlosshotel
Kitzbühel): the principle of one house ornament used everywhere, rooms sold in pairs of pictures, gold-ruled cells.
None of their patterns, pictures or words.

## Gladys

One short section between the price list and the gate: one sentence about her, set large, under one lit lamp. All of it sits on one centre line.
The lamp lights first and the words come up in its light. It is the only thing the family has told us about her
(2026-12-14), so it stands alone: no biography, no dates, no portrait and no invented detail.

## At rest

The camera hovers (a drift of under 1%) over the outdoor films, and the gate lamps breathe at sunset.
Both stop off screen and with motion off.

## Colour and type

- Wine `#5a2030`, deep wine `#32131c`, gold `#b99a66`, ivory `#fbf6ec`, sun `#fbe5ba`, blush `#fadcc6`, honey `#85561a`, ink `#262322`.
- Gold is never small text on ivory (2.3:1). Small text on ivory is wine, ink or honey (the gold made dark enough to read).
- Bodoni Moda for display, with a sturdier optical size over film so hairlines and punctuation survive. Manrope for everything else, including all prices.
- No numbered label above every heading: the header marks the current section instead.
