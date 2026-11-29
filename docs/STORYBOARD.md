# De Gladys Memorial Lodge — Scroll Storyboard v2

Visual version with real frames: [storyboard/index.html](storyboard/index.html).

**Concept: "The Art of Arrival", told as one continuous flight.**
The visitor arrives from the sky, crosses the wall, circles the house, rises above it, studies the gold details, chooses a room, and stays until the lamps are lit. Scroll is the camera: every chapter is one camera move, scrubbed frame by frame.

Brand rules carried over: wine `#5A2030`, deep wine `#32131C`, warm gold `#B99A66`, ivory `#F5EFE6`, charcoal `#262322`. Bodoni Moda for display, Manrope for text. The logo PNGs are used as supplied. GLADYS stays the loudest word on the page.

All footage was generated with **MAGI-2 (Sand AI) on Higgsfield**, 1080p, silent. Exterior clips start from the client's one photograph (`reference/property-original.jpeg`) or from a frame of an earlier clip. Room clips are text-only concepts.

---

## Chapters

Scroll lengths are the extra scroll while a chapter is pinned on desktop. Total ≈ 1,620vh.

| # | Chapter | Scroll | Footage | Camera | Page |
|---|---|---|---|---|---|
| 00 | **The Seal** (preloader) | 2.4s, time-based | none | — | Ivory. The gold G is revealed by a mask following its curl; counter 000→100; GLADYS rises letter by letter. Exit: the ivory splits down the centre and opens like a gate onto 01. |
| 01 | **Descent** (hero) | 340vh | `drone-ascent`, reversed | From a high three-quarter aerial over the palms, sinks over the roof and lands on the client photo's framing at 86%. | GLADYS at ~22vw in ivory Bodoni across the sky; the lockup rises and grows over the camera while the letters part outward, then dissolve as the roof rises. A gold rail fills with the descent and lights From the sky, Over the roof, At the gate. At rest (66–88%, then held): a gold rule, "A gracious arrival." and Enquire. |
| 02 | **Over the Wall** | 200vh | `over-the-wall` | Rises over the boundary wall, between the two amber egg lamps, toward the veranda. | "02 · The approach", two lines through a line mask. Last 20%: a gold hairline frame closes in to an 82% inset. |
| 03 | **Every Angle** | 300vh | `drone-orbit` | Rises to roof height and arcs from the gate view round to the full front elevation. | A thin gold ring in Three.js turns with the orbit; degree ticker 000°→090°; "Seen from every side." At 30 / 60 / 90% a still slides out. |
| 04 | **Above It All** | 250vh | `aerial-orbit` then `top-down` | High orbit over the compound, then tilts to look straight down on the roof. | A gold line traces the compound wall like an architect's plan. The stills from 03–04 sit on a curved 3D strip that drifts with scroll and can be dragged. |
| 05 | **Crafted in Gold** | 120vh (gate pinned) | `lamp-macro` (loop), `gate-opens` (scrub) | Macro on the amber egg lamp; then the narrow gate swings open onto the forecourt. | "Crafted in gold." beside the lamp loop. The gap in the opening gate is the mask that reveals 06. |
| 06 | **First Light to Last Lamp** | 250vh | `day-to-night` | Locked off: day → golden hour → pink dusk → blue hour; the lamps come on. | Background moves ivory → wine → deep wine with the light; type flips to ivory. "From first light" / "to the last lamp." |
| 07 | **Three Ways to Stay** | 200vh, sideways | `room-standard`, `room-double`, `room-deluxe` | A 5s dolly per room: toward the bed, across both beds, toward the veranda doors. | Three full-height panels on a sideways track. Name in Bodoni, nightly rate on a gold rule, counter 01 / 03, "Enquire about this room" pre-selects the room in the form. Rates come from `rooms` in `property-config.json`. |
| 08 | **Your Stay Begins Here** | free | night still from `day-to-night` | — | Darkened night frame. Ivory enquiry panel with the gold 3D ribbon. |
| 09 | **Closing** | free | — | — | Deep wine. "We look forward to welcoming you." Standalone gold G. |

### Room categories

| Room | Bed | Guests | Rate per night | Film |
|---|---|---|---|---|
| Standard | One double bed | to confirm | **Rate on request** | `room-standard` (concept) |
| Double | Two double beds | to confirm | **Rate on request** | `room-double` (concept) |
| Deluxe | One king bed, opens to the veranda | to confirm | **Rate on request** | `room-deluxe` (concept) |

The bed details are a working interpretation; confirm them with the lodge along with guest numbers and rates. On the site, a room with `rateGHS: null` shows "Rate on request" and one with `guests: null` shows no "Sleeps" row.

### Seams

- 00 → 01: gate-split reveal; 01's first frame is decoded behind the preloader.
- 01 → 02: 01 ends on the photo's framing, 02 starts on it. No cut.
- 02 → 03: gold hairline frame closes in; 03 opens framed and expands back.
- 03 → 04: the held stills fly to the 3D strip.
- 04 → 05: plates drift off; ivory page.
- 05 → 06: the opening gate is the mask.
- 06 → 07: deep wine carries into the room track.
- 07 → 08: Deluxe's open veranda doors hand over to the night frame.

### Phones (< 1024px or touch)

- Upright phones use `hero-vertical` (9:16) for the hero, held for 170vh. It was filmed rising from the gate, so it plays backwards: like desktop, the camera comes down from the sky and lands at the gate. The name lifts away, the gold rail fills (From the sky, Over the roof, At the gate) and the invitation lands at the foot by 82%.
- 02, 03, 04 and 06 hold on screen (140, 160, 160 and 220vh) and run a phone timeline from the moment they enter: the frame opens from a clip (02 and 04), from 02's gold frame (03) or as a widening slit (06); the picture settles from a 1.24× push-in; the copy rises; the lighter phone frames (960 wide, 6fps) play and finish as the hold ends. 02 clears its copy and draws into the gold frame; 03 counts the orbit in a gold readout (000° to 090°); 06 arrives in wine, deepens with the dusk and lands "to the last lamp." at nightfall. Nothing moves after the hold, so the next chapter never starts while one is still playing. The gate clip is skipped, so 06 runs day to night only.
- 05: the lamp film's frame opens and settles as the section rises, finishing as 06 starts.
- 07: the rooms pile up as a deck. Each sticks under the header; the next slides over it while it steps back to 0.92 and dims, and each room's dolly plays from its arrival until the next card covers it.
- The ring, the degree readout, the side plates and the wall trace are desktop only. The curved strip holds for 220vh (280vh on desktop, where it turns as a cylinder) while the scroll carries the row sideways and settles on the next view; each plate swings away as it leaves the centre. The ribbon becomes the static gold G.
- The lamp loop in 05 plays muted and inline while on screen, unless data saver or 2G is on.
- Reduced motion, data saver or the Motion switch off: posters and copy in normal flow. No scrub, no autoplay, no WebGL, no frames loaded.

## As built

Where the site differs from the plan above:

| # | Plan | Built |
|---|---|---|
| 00 | Counter 000→100 over 2.4s | The counter reports the hero's first 12 frames as they actually load. The gate opens when they are in and the drawing has finished (at least 2.35s, at most 4.6s). "Skip intro" opens it at once. The seal is now the logo drawing itself (a vector trace of the supplied logo, a stand-in for the master vector) on every load, only with motion on. |
| 02 | Frame closes to an 82% inset | Closes to a 9% inset on each side, with a gold hairline. |
| 03 | Gold ring in Three.js | An SVG dial inside a CSS 3D tilt, turning −90° with the orbit. Plates at 30, 58 and 86%. |
| 04 | Stills fly onto a curved 3D strip inside the chapter | The strip is its own section after 04: eight plates on a CSS 3D cylinder, held for 280vh while the scroll turns it through every view, and it can be dragged. Under it, a note says the aerial views are digital renderings. |
| 05 | Lamp loop, then the gate opening pinned for 120vh | 05 is the lamp loop only and is not pinned. The gate opening moved into 06. |
| 06 | 250vh of day to night | 330vh. The gate opens (0–30%) and its gap widens as a slit mask onto the forecourt; then day to night (26–96%) while the page goes ivory → wine → deep wine and the copy changes from "Through the gate." to "From first light" to "to the last lamp." |
| 07 | 200vh sideways | 220vh sideways. Each room's film plays around the point where its panel is centred. Counter 01 / 03; "Artist's impression" on each film. |
| 08 | Darkened night frame, ivory panel, ribbon | A band of the night still, with the ivory enquiry panel overlapping it. The ribbon is desktop only. |

Total pinned scroll on desktop: 1,600vh.

---

## Files

### Footage — `media-src/film/`

Source clips are kept out of `public/`, so they are not served.

| Clip | Start from | Ratio · length | Credits | Used in |
|---|---|---|---|---|
| `drone-ascent.mp4` | client photo | 16:9 · 8s | 20 | 01, aerial stills |
| `over-the-wall.mp4` | client photo | 16:9 · 6s | 15 | 02 |
| `drone-orbit.mp4` | client photo | 16:9 · 10s | 25 | 03 |
| `aerial-orbit.mp4` | last frame of ascent | 16:9 · 10s | 25 | 04 |
| `top-down.mp4` | last frame of ascent | 16:9 · 6s | 15 | 04 |
| `lamp-macro.mp4` | photo as reference | 16:9 · 5s | 12.5 | 05 |
| `gate-opens.mp4` | crop of client photo | 16:9 · 5s | 12.5 | 05 → 06 |
| `day-to-night.mp4` | client photo | 16:9 · 10s | 25 | 06, 08 |
| `hero-vertical.mp4` | vertical crop of photo | 9:16 · 6s | 15 | phones |
| `room-standard.mp4` | text only (concept) | 16:9 · 5s | 12.5 | 07 |
| `room-double.mp4` | text only (concept) | 16:9 · 5s | 12.5 | 07 |
| `room-deluxe.mp4` | text only (concept) | 16:9 · 5s | 12.5 | 07 |

A first take of the gate (12.5 credits) was rejected: it showed a wide double gate and a different single-storey building behind it. The re-take starts from a crop of the photo and opens onto the lodge's own ground floor.

Each clip also has `<id>-first.jpg` and `<id>-last.jpg` posters.

### Scroll sequences — `public/media/seq/<clip>/d|m/####.webp`

Made by `scripts/prepare-web-media.sh`, which supersedes `scripts/process-footage.sh`. Frame counts are recorded in `src/lib/sequences.json` by `scripts/count-frames.mjs`.

- `d`: desktop, 1280 wide, 12fps.
- `m`: phones, 960 wide, 6fps. `hero-vertical` exists only as `m`, at 720 wide and 12fps.
- `drone-ascent` is stored reversed, so frame 0001 is the high aerial.

All sets together are about 48 MB for desktop and 17 MB for phones. The site loads frames only near the scroll position and keeps a bounded cache. `media-manifest.json` lists the size of every set.

### Loop — `public/media/loops/`

`lamp-macro.mp4`, a ping-pong loop for chapter 05, with its WebP poster.

### Stills — `public/media/stills/`

`aerial-low`, `aerial-mid`, `aerial-high`, `aerial-side`, `aerial-rear`, `overhead`, `orbit-34`, `orbit-front`, `orbit-front-high`, `egg-lamps`, `veranda`, `lamp`, `gate-open`, `golden-hour`, `dusk`, `night`, and one per room. They are served as WebP at 640 and 1280 wide (the night still also at 1920). Full-size JPEG frames pulled from the clips are in `media-src/stills/`.

---

## What the footage is, and is not

The model invents whatever the photograph does not show: the sides and back of the house, the compound behind the wall, the neighbourhood and the evening lighting. These are a convincing interpretation, not a survey. Before launch the client should confirm the views match the real property, or supply real drone footage. Any shot showing something the lodge does not have gets cut.

The room films are concepts written from a description, not the lodge's rooms. They carry a Concept label on the storyboard and should be replaced with real room photos before the site goes live. Nightly rates show as "Rate on request" until the lodge confirms them. Until the owner confirms the aerial and evening views (`renderingsApproved` in `property-config.json`), `npm run check:launch` keeps blocking.
