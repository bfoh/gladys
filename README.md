# De Gladys Memorial Lodge — "The Art of Arrival"

A one-page site for De Gladys Memorial Lodge, Ghana, told as one continuous flight: the visitor descends from the sky, crosses the wall, circles the house, rises above it, studies the gold details, watches the evening come in, chooses a room and plans a stay. Scroll is the camera. Each chapter is one camera move, scrubbed frame by frame.

The storyboard is in [docs/STORYBOARD.md](docs/STORYBOARD.md), with a visual version in [docs/storyboard/index.html](docs/storyboard/index.html).

**Status: preview.**
- No contact details are configured, so the form validates and shows a summary but sends nothing.
- The site asks search engines not to index it.
- Room rates are the owner's (received 2026-12-13): per night, tax included. Bed descriptions and guest numbers are still to come.
- All aerial and evening footage is AI-generated, and the walk through the rooms is a 3D rendering modelled on the lodge's own photos. Both need the owner's sign-off.

`npm run check:launch` lists what is still missing, and [LAUNCH-FACTS.md](LAUNCH-FACTS.md) covers what the owner needs to supply.

## Run it

On a Mac you can double-click `Start site.command` instead of typing the commands below.

Requires Node.js 20.9 or newer.

```bash
npm install
npm run dev          # http://localhost:3000
```

```bash
npm run build && npm start   # production build
npm run typecheck            # TypeScript only
npm run check:launch         # publish-readiness report (exits 1 until ready)
```

Dependencies are pinned to exact versions in `package.json` and `package-lock.json`: Next.js 16.4.6, React 19.3.1, GSAP 3.15.1, Three.js 0.187.0, TypeScript 7.0.2.

## The page

| # | Chapter | Component | Desktop scroll (pinned) |
| --- | --- | --- | --- |
| 00 | The Seal (preloader) | `Seal.tsx` | time-based, about 1.7 s |
| 01 | Descent (hero) | `chapters/Descent.tsx` | 290vh |
| 02 | Through the gate, first light to last lamp | `chapters/Evening.tsx` | 250vh |
| 03 | Step inside: the walk through the rooms | `chapters/Interior.tsx` | 649vh; one film with a scroll curve |
| 03b | Rooms and rates (price list) | `Rates.tsx` | — |
| 03c | Gladys: one sentence about her | `Gladys.tsx` | — |
| 04 | Crafted in gold (the gate, in 3D) | `chapters/TheGate.tsx` + `src/lib/gate/` | — |
| 05 | Find us: the drive to the lodge (film), directions, phone numbers | `FindUs.tsx` + `src/lib/drive/` | 800vh; phones 600svh after the address |
| 06 | Your stay | `PlanYourStay.tsx` + `EnquiryForm.tsx` | — |
| 07 | Closing | `Closing.tsx` | — |

The numbers are for these documents only; the page shows none. Five earlier sections were removed on 2026-12-13 with the client's agreement: "Over the Wall", "Every Angle", "Above It All" and the curved strip showed the outside again after the rooms, and "Crafted in Gold" was a lamp clip, replaced by the drawn gate. Their source clips are still in `media-src/film/`. The header marks the section you are in. `GateJump.tsx` handles in-page links: near ones scroll, distant ones close two wine leaves, move the page behind them and open on the section. An unknown address gets `not-found.tsx`. The look and the motion rules are in `DESIGN.md`.

## How the chapters behave

Each chapter reads one **scene mode** from `useSceneMode()` in `src/lib/scene.ts`.

| Mode | When | What happens |
| --- | --- | --- |
| `still` | Motion off (system setting or the on-page switch), data saver or 2G, before hydration, or no JavaScript | Posters and copy in normal flow. Nothing pins, scrubs or loads frames. |
| `pass` | Phones and touch tablets with motion on | Each chapter holds on screen (hero 165vh, 02 170vh, 03 389vh) and runs its own scrubbed phone timeline (`buildPass`): the frame opens as it arrives, the picture settles from a push-in, the copy rises, and the lighter phone frames play. Upright phones get the vertical hero clip. The walk through the rooms holds for 389vh in a 4:3 window with each room's card beneath it. |
| `cinema` | Desktop with a fine pointer and motion on | Each stage sticks with CSS `position: sticky`. One scrubbed GSAP timeline per chapter drives both the frames and the chapter's choreography, so scrolling back plays it backwards. |

**The frame player.** `src/lib/framePlayer.ts` draws WebP frames onto a canvas.
- Frames load only while a chapter is within about one screen of the viewport. They are released when it leaves, and the canvas keeps its last picture.
- Around the scroll position it loads up to 10 frames ahead and 4 behind, with 4 requests in flight and a cache of 28 frames.
- Until the wanted frame arrives, it draws the nearest loaded one. Scrubbing never shows a blank canvas once the first frame is in.
- Backing resolution is capped at 1.5× device pixels and 1920px wide.
- Chromium decodes frames to `ImageBitmap`; Safari and Firefox keep `<img>` (Safari's engine measured slower with bitmaps).
- A frame that fails to load is asked for again, waiting longer each time, so a dropped connection leaves no gap.
- With `adaptive` (the drive, 630 frames), a device whose screen updates run slow loads every second or fourth frame while the scroll is fast, and every frame again when it slows.

**The seal.**
- Shown on every arrival, and only when motion is on. Not when coming from another page of this site (the 404): there the page opens from its centre with a view transition.
- The logo draws itself, in CSS from first paint (inline SVG, `src/lib/logoMark.ts`):
  - a pen stroke uncovers the gold G along its curl, then its bar;
  - DE rises;
  - GLADYS rises letter by letter through a mask;
  - MEMORIAL LODGE wipes in.
- The drawing is complete about 1.65 s in.
- The gate opens once the drawing has finished and the hero's first 12 frames have loaded, or after 4.6 s at most. A thin counter appears only if the frames are still loading after the drawing. It reports frames as they load; it is not a timer.
- "Skip intro" opens the gate at once.
- A 6-second CSS failsafe removes the seal if scripts never run.

**The hero (01).** One scrubbed timeline, and everything lands before the hold ends.
- *Desktop, 290vh:*
  - 0–30%: GLADYS lifts away over the camera. The lockup rises and grows while the letters part outward from the centre.
  - 4–60%: a gold rail on the right fills with the descent and lights its stops in turn: From the sky, Over the roof, At the gate.
  - 66–88%: the camera has landed (86%). A gold rule wipes in, the two tagline lines rise, then the intro and the buttons follow.
  - The last 12% is held still before 02 begins.
- *Upright phones, 165vh held from the top:* the same story.
  - The vertical clip rises from the gate, so it plays backwards here (`portraitReverse`); its poster is its last frame.
  - The picture pushes in slowly as it sinks.
  - The invitation lands at the foot with its scrim by 82%, then the hold.

**Boot script.**
- `src/lib/boot.ts` runs inline in `<head>` before first paint. It sets `data-motion` (from the remembered toggle or the system setting) and `data-seal`.
- It lives in a plain module because a server layout cannot import strings from a `'use client'` file. An earlier version imported them from one, so the script never reached the HTML. That is now fixed.

**3D.**
- **The ornament** (`Band.tsx`, `src/app/ornament.css`) is `public/media/ornament/*.svg`, drawn by `node scripts/build-ornament.mjs` from the gate's own scrollwork in `src/lib/gate/ornament.ts`.
- **The room pictures in the price list** are `public/media/rooms/`, cut from the interior renderings by `node scripts/prepare-rooms.mjs`. A room needs an entry there and a `still` in `property-config.json`; without one its arch stays shut.
- **The drive to the lodge** (`FindUs.tsx`, `src/app/find.css`, `src/lib/drive/shot.ts`): the scroll drives an SUV from the Kumasi–Ejura Road to the lodge's gate, over the real streets, and the afternoon turns to evening on the way. It is a film made ahead of time in Blender (`public/media/seq/drive/`: `d` wide, 630 frames; `m` upright, 340), so every visitor sees the same picture and no WebGL is needed. The three turnings are numbered, with the same number and arrow over the film, on the flat map and in the directions; a card counts down to the next one, with a small map of the whole way and the car's place on it (drawn from the same line the car drives).
  - `shot.ts` is the one description of the drive: for any point of the scroll, where the car is, where the camera flies and how late it is. Blender is handed it frame by frame, and the page uses it to hang the numbers and names over the same frames. **Change it, or the route, and the film must be rendered again**, or the signs will stand in the wrong place.
  - The two films differ down the long run of Dumanafo Road. The wide one turns its camera with the road, so the car keeps one angle on the screen, and moves under 4 m a picture past road marks 18 m apart (at 7 m a picture and 9 m marks, the road seemed to run backwards). Keep any new pace under half the spacing of the marks.
  - The town is planted from the first camera's lines of sight (`sight` in `track.json`), not the present one, so a part of the film can be made again and still match the rest.
  - To make the film again: `python3 scripts/drive/fetch.py media-src/drive` (CC0 textures and plants from Poly Haven), `node scripts/drive/town.mjs <overpass.json>` (streets, buildings and route from OpenStreetMap, into `src/lib/drive/route.json` and `media-src/drive/world.json`), `node scripts/drive/parts.mjs` (the car and the walk-in gate), `node scripts/drive/track.mjs` (the camera), then `scripts/drive/world.py` in Blender 3.6 (`render.sh` is how it ran on a rented L40S: about 3 seconds a frame, two renders side by side). Put the pictures in `media-src/drive/master/{d,m}`, run `node scripts/drive/grade.mjs` (the sunshine, and a sunset in place of the render's night) and then `node scripts/count-frames.mjs`. `media-src/drive/` is not in git.
  - `scripts/drive/lodge.py` is the house, the wall and both gates. The front is judged by eye from the property photograph; **the sides and back of the wall, and the working of the big gate, are not in any photograph** and were made to match.
  - Streets, route and distances are real. Where the map has streets but no houses `town.mjs` adds plain ones; trees, stalls and fences are made up too. The credit on the page says so and must stay. If the route changes, change `DIRECTIONS` and `AHEAD` in `FindUs.tsx` with it.
  - Motion off, data saver and no JavaScript get the flat map with the numbered turnings on it and the directions written out.
- **The flat map** is `public/media/map.svg`, drawn by `node scripts/build-map.mjs` from OpenStreetMap around the `coordinates` in `property-config.json`. No Google code runs on the page: "Get directions" and "View on Google Maps" open the lodge's own Google listing. The OpenStreetMap credit must stay. It reads the route from `src/lib/drive/route.json`, so run `scripts/drive/town.mjs` first.
- WebGL is used once: the light layer over the walk inside (`src/lib/interiorFx.ts`, desktop only).
- **The gate** (`chapters/TheGate.tsx`, `src/lib/gate/`, `src/app/gate.css`) is a three.js model that is photographed ahead of time, not run in the browser: a live scene would show nothing where WebGL is off, and could not be lit this well on a phone. `scripts/gate/model.mjs` holds the shapes, in centimetres judged from the property photograph (the page says "not to scale"); `light.glsl.mjs` the materials and light; `stage.mjs` the camera. `src/lib/gate/view.ts` is the one description of the view that both the renderer and the page read.
  - To change it: `node scripts/gate/render.mjs` (needs Playwright with Chrome, and esbuild; several hours on a processor, it can be stopped and started, and a name prefix redoes one picture), then `node scripts/gate/encode.mjs`, which writes `public/media/gate/`. If the camera or the close-ups change, every picture has to be made again.
  - On the page: an `<img>` of the gate standing open, by day and by night; when the leaf first moves, a canvas takes over and changes only the part around the leaf (34 pictures, one every two degrees, fetched as the section comes near). Close-ups have their own sharper pictures, fetched when asked for.
  - The gate swings on its hinge (drag it, or use the button), the lamps light the whole section, and four buttons move in on a part. It opens by itself once, when it reaches the middle of the screen, and stays in daylight: only the "Light the lamps" button (or a tap on a lamp) turns it to night. With motion off, or if the pictures of the swing have not arrived, it stands open in daylight; every control still works.
- **The price list covers the last room** on desktop: `ScrollFilm`'s `covered` prop holds the last frame for one more screen while the next section slides up over it.

**Motion vocabulary.** Three eases are used throughout: `expo.out` for arrivals, `power4.inOut` for masks and wipes, and `power2.out` for UI. Headlines rise through line masks, and chapter seams are clip-path insets and slits rather than fades. Hidden states are only ever set by script, so the server HTML is complete.

**Choreography.** Groups arrive as a wave, not a metronome: `wave()` in `src/lib/gsap.ts` gives start offsets whose gaps shrink by a quarter each time. It sets the seal and hero letters, and each chapter's copy (`copyIn` in `ScrollFilm.tsx`): the eyebrow fades in place, the display lines rise, the text follows. The hero's name rises as the seal opens; its tagline, intro and buttons land with the scroll, at the end of the descent. Exits go together, never in reverse order. **One section at a time:** every scroll animation finishes before the next section's begins. Phone chapters end their timeline when their hold ends (`bottom bottom`). Interface motion uses the CSS tokens in `globals.css` (`--ease-out`, `--duration-ui`, `--duration-press`, `--duration-sheet-in/out`): buttons press to 0.97, the header compacts with transforms only, the phone menu is a sheet that slides down (a fade with motion off), and the form's summary and result views fade up as they appear. Hover effects apply only to a mouse or trackpad.

## Where things are

| Path | What it is |
| --- | --- |
| `property-config.json` | **The single source of business data**, rooms and rates included. Edit this, nothing else. |
| `src/app/page.tsx`, `layout.tsx` | Page assembly, metadata, structured data, fonts, hero preload links |
| `src/app/globals.css` | Tokens, header, form and plan styles (the price list and closing are in `ornament.css`); extends `implementation/brand-tokens.css` |
| `src/app/gate.css` | Loaded last: the gate section, by day and by lamplight |
| `scripts/gate/` | The three.js model of the gate, its light, and the scripts that photograph it and make the page's files |
| `src/app/awards.css` | The gate between sections, the hovering camera, the lamps, type over film, hovers, the 404 |
| `src/app/chapters.css` | Seal, chapters, evening, rooms, and the phone and still layouts |
| `src/components/ScrollFilm.tsx` | One chapter: poster, frame layers, sticky stage, scrubbed timeline, mode handling |
| `src/components/chapters/` | The chapters, each a set of film segments plus a `build()` choreography |
| `src/components/Seal.tsx` | The preloader exit |
| `src/components/EnquiryForm.tsx`, `src/lib/enquiry.ts` | Form, validation, summary, WhatsApp/email links |
| `src/lib/framePlayer.ts` | Canvas frame player, lazy wake/sleep |
| `src/lib/scene.ts` | Scene mode, hero-progress bus, seal hand-off, room-select event |
| `src/lib/sequences.ts`, `sequences.json` | Frame counts per clip and set, and each film's version, which goes into its pictures' addresses so a browser never mixes an old film with a new one (written by `scripts/count-frames.mjs`) |
| `src/lib/boot.ts`, `src/lib/motion.tsx` | Pre-paint boot script; motion preference (system setting plus the on-page toggle) |
| `scripts/prepare-web-media.sh` | Grades the source clips to sunshine and builds frames and stills from them |
| `scripts/drive/grade.mjs` | Grades the rendered drive, hour by hour, into the frames the site serves |
| `scripts/launch-check.mjs` | Publish-readiness check |
| `media-src/` | Source clips and full-size stills (not served) |
| `media-manifest.json` | Provenance and sizes of every generated asset |

## Rooms and rates

The four rooms (Standard, Executive, Twin/Family Room, Deluxe) live in `rooms` in `property-config.json`:

```json
{ "id": "standard", "name": "Standard", "bed": null, "summary": null, "guests": null,
  "rates": [
    { "id": "no-ac", "label": "Without A.C.", "ghs": 200 },
    { "id": "ac", "label": "With A.C.", "ghs": 250 }
  ],
  "still": "interior-standard", "concept": true }
```

- **`bed`** and **`summary`**: text shows on the room's card and in the form's room list. `null` leaves it out. Both are `null` for every room until the lodge confirms them.
- **`rates`**: one entry per price, shown on the room's card, in the price list after the tour (`Rates.tsx`, `#rates`) and in the form. `label` says what sets it apart, and is `null` for a room with one plain rate. An empty list shows "Rate on request".
- **`guests`**: a number adds a "Sleeps" row. `null` hides it.
- **`still`**: the picture used where the film does not play (reduced motion, data saver). `null` means the film does not visit the room (Deluxe): it is left out of the tour and appears only in the price list and the form.
- **`photo: true`** means the price list's pictures of the room are cut from a photograph by `scripts/prepare-rooms.mjs`, and its caption says "Photograph" instead of "3D rendering". The Deluxe's came on 2026-12-14; the original is in `pics/` on the owner's side and not in the repository.
- **`concept: true`** means the owner has not yet approved the room's rendering as a fair picture of it, and blocks the launch check. The pictures are labelled "3D rendering" either way.

A room's `id` ties it to the film: the walk rests in `standard`, `executive` and `family-twin` (see `src/lib/interiorBeats.json`). A room with another id still gets a card in the still layout, but the film has no stop for it.

"Enquire about this room" scrolls to the form and pre-selects the room.

### Design review and polish pass (2026-12-06)

One hour, with independent judges (Opus, extra-high effort) scoring stills of every section on desktop (1440×900) and phone (390 wide) before and after. Each round used fresh judges who had not seen earlier notes. Target was 9/10; nothing reached it.

| Section | Before (desktop / phone) | After, round 3 |
|---|---|---|
| 01 Hero | 7 / 7 | 7 / 6 |
| 02 Evening | 6 / 7 | 7 / 8 |
| 03 Rooms | 5 / 5 | 7 / 5 |
| 04 The approach | 7 / 6 | 7 / 6 |
| 05 The lodge | 6 / 5 | 7 / 6 |
| 06 Above it all | 5 / 5 | 7 / 6 |
| 06b Strip | 3 / 8 | 7 / 7 |
| 07 The details | 7 / 6 | 6 / 6 |
| 08 Your stay | 6 / 6 | 7 / 6 |
| 09 Closing | 7 / 7 | 7 / 7 |
| Header | 7 / 7 | 7 / 7 |

Reading the table: the judges disagree with each other by about a point from round to round (the hero scored 8 / 7 in round two with the same picture), and the strip's first 3 was a test-browser artefact, not the site (the headless WebKit screenshot flattens CSS 3D; real Chrome draws the curve). A few tweaks were made after the round-three captures and were not re-scored. What the judges keep marking down is the imagery itself: the AI exterior footage is soft and inconsistent between angles, and the 3D rooms read as computer-made. Layout and type changes cannot fix that.

What changed:
- **Hero film:** regenerated with Kling 4.0 (`media-src/film/hero-descent.mp4`, 10 s, 1080p). It starts on the same high aerial view as before and ends exactly on the lodge's photograph. One clip now serves every screen; phones play a 3:4 crop. `drone-ascent` and `hero-vertical` are retired.
- **Enquiry background:** then a blue-hour picture of the lodge; since 2026-12-14 the lodge in the sun (`sunny`).
- **Hero:** the landing copy sits in ivory on a wash, the rail's stops are readable, the button is cream.
- **Evening:** the chapter label shows from the first frame; "From first light" stays so the sentence completes; the stage-direction paragraph is gone.
- **Rooms:** "Step inside." stays through the corridor; "Along the corridor / To the Executive" between rooms; the tour's stops are one quiet panel; "Rate on request" has no label over it; a taller picture window on phones.
- **04–06:** washes keep to the text (styles in `src/app/polish.css`); 04's framed ending clears the header; 05's dial is smaller and low, plates land in step with the orbit; 06 hands over with a wipe, not a double exposure, and its wall trace is a visible 2px line.
- **Form, footer, header:** steppers for guests, clearer empty dates, check-out at least a day after check-in, the orphaned G removed, a real "Plan your stay" button, footer links in two columns, sentence-case nav without the duplicate link.

**Later the same day, the other exterior clips were regenerated with Kling the same way** (first and last frames pinned, the last frames sharpened first so each clip ends crisp): the approach (`over-the-wall`), the orbit (`drone-orbit`), the top-down view (`top-down`) and the lamp loop. The stills taken from them (`veranda`, `overhead`, `orbit-34`, `orbit-front`, `orbit-front-high`) were refreshed from the new clips, and the orbit's plates now appear in the order the orbit reaches them. Not regenerated: the high aerial orbit and the evening pair (`gate-opens`, `day-to-night`); these were not re-scored.

Still open, from the judges: regenerate the exterior clips at higher fidelity and consistent geometry (04, 05, 06 and the lamp loop); re-render the rooms with more neutral light; show the gate's gold ornament in 07; mark the current section in the header; make the header transparent over the films.

### Phones: how the films stay smooth

Measured in the Safari engine as an iPhone (2026-12-06), the films stepped: a new picture only every 23–35px of scroll, stretched to almost twice its size. Three causes, three fixes:

- **The player drew a frame late.** `FramePlayer.setProgress` asked for an animation frame from inside one, so every second request was swallowed and the film changed picture on every other frame at best, on desktop too. It now draws at once.
- **Too few, too large frames.** The phone sets were 960×540 at 6fps, of which an upright phone shows the middle third. They are now cropped and sized for the screen, so each frame is about half the bytes and the sets carry two to three times as many frames: about 16 MB for the whole page (was about 20 MB), 936 frames (was 565).
- **Loading.** Every frame is fetched once and kept as bytes (`FrameBytes`), so decoding it again never touches the network. While the page rests, awake chapters fetch the rest of their clip in the background; while it moves, only the frames about to be shown are loaded. Phones keep 24 decoded frames per film and draw on a canvas no finer than the frames.

Which set plays: upright phones (`max-width: 767px`, portrait) play `m`; everything else plays `d`. `ScrollFilm` rebuilds when the device is turned.

Tested with Playwright's WebKit (`~/.npm/_npx/.../playwright`, browser in `~/Library/Caches/ms-playwright`) as iPhone 14, iPhone SE, iPhone 14 landscape, iPad Mini both ways and desktop Safari. That is Safari's engine on a Mac: a real phone's memory limits and touch momentum are not covered.

### The walk through the rooms (chapter 07)

One rendered film of 1,101 frames (lobby, corridor, each room), scrubbed by the scroll. See `docs/INTERIOR-FILM.md` for how it was made.

- **Pacing** is in `src/lib/interiorBeats.json`: each beat's source frames and how much scroll it gets. Holds ship no frames of their own; the film rests on the frame before. After changing only `vh` values run `node scripts/prepare-interior.mjs --timing`.
- **Frames**: `node scripts/prepare-interior.mjs` builds `public/media/seq/interior/{d,m}`, the stills and `src/lib/interior.json`; then `node scripts/count-frames.mjs`. The phone set is a 4:3 crop that pans per beat (`mx`).
- **Scroll curve**: `ScrollFilm` segments take an optional `map(progress, set)`; `src/lib/interior.ts` builds it from the knots in `interior.json`.
- **three.js** (`src/lib/interiorFx.ts`, mounted by `InteriorLight` in `chapters/Interior.tsx`): a transparent shader layer over the film on desktop, for the doorway blooms, vignette, grain and the arch's rim. The film never depends on it; without WebGL the layer is simply absent.

## Business data and the enquiry form

Everything factual comes from `property-config.json`. Unknown values stay `null` and the matching UI stays hidden. The code never infers a city, number, price, room or amenity. Malformed values, such as a phone number not in `+233…` form or a non-http URL, are treated as missing.

What the form does depends on the config:

| Config | Button | After a valid submit |
| --- | --- | --- |
| `mode: "preview"`, or no destination (current) | Review enquiry | "Preview — no enquiry has been sent", the summary, and Copy summary. No network request. |
| `mode: "live"` + `whatsAppE164` and/or `email` | Review enquiry | "Not sent yet", with links that open WhatsApp or an email with the summary pre-filled. Opening a draft is never reported as sent. |
| `mode: "live"` + `enquiryEndpoint` | Send enquiry | POSTs JSON. "Enquiry sent" only on a 2xx response. Anything else (non-2xx, 429, a timeout after 15 s, a network error) shows "Your enquiry was not sent" with retry and the fallbacks. |

Validation rules:
- Check-out is after check-in, and check-in is not before today in `Africa/Accra`.
- 1–30 adults, and 0–20 children (optional).
- A room from the list, or no preference.
- A name, and a valid email or a phone number with country code.
- A message of up to 1,000 characters.

Errors appear in a focused summary and beside each field.

**If you add an endpoint,** it receives `{ checkIn, checkOut, nights, adults, children, room, name, contact, contactKind, message, property, timezone }`, where `room` is the room, option and rate as text ("Standard, with A.C. (GH₵ 250 per night)") or `null`. No server is included. The server must:
- re-validate everything;
- rate-limit, answering 429;
- return 2xx only once the enquiry is stored or delivered;
- allow the site's origin, if hosted elsewhere.

The site collects no payment details and sends nothing to analytics (none is installed).

Other config effects:
- `canonicalOrigin` turns on the canonical URL, the absolute social image, the sitemap and a crawlable robots.txt (together with `mode: "live"`). It is `https://www.degladyslodge.com` (owner, 2026-12-14); the bare domain redirects to `www`, so keep the two the same if that ever changes in Vercel.
- Address, phone, email and map link appear in the closing section when set.
- `privacyCopyApproved` appears under the form. The owner approved the wording on 2026-12-14. It says the message goes only by WhatsApp, the site keeps no copy, details are never used for advertising, and 9099 is the number to call. Get new wording approved before changing any of that: an `enquiryEndpoint`, an email address, analytics or the main phone number.
- `amenities`, `testimonials` and `policiesApproved` have no display module yet, so nothing is shown for them.
- `history` is the one sentence shown about Gladys (`Gladys.tsx`), from her family, received 2026-12-14, with only the spelling tidied. The client had the rest of their words taken off the page the same day: do not bring them back, and add nothing. `null` leaves the section out. `historyApproved` records who agreed to the wording, and when.
- `renderingsApproved` records who confirmed the AI views; until it is set, the launch check blocks.

## Media

**Every moving image on the site is AI-generated.** The source clips were made with MAGI-2 on Higgsfield.
- Exterior clips start from the client's one photograph (`reference/property-original.jpeg`) or from a frame of another clip.
- The walk through the rooms is not AI video: it is a 3D scene built in Blender from the lodge's own photos of the corridor and rooms, and rendered. It is labelled "3D rendering" on the page.

The page says so in the footer, and on the rooms themselves.

The media pipeline:

1. Source clips sit in `media-src/film/`; full-size stills in `media-src/stills/`.
2. `scripts/prepare-web-media.sh [clip …]` writes what the site serves (needs ffmpeg with libwebp and libx264):
   - `public/media/seq/<clip>/d/` — desktop frames, 1280 wide at 12fps. Both sets are graded to sunshine on the way, and the evening clip stops at its rose sky (6.2 s), before its night.
   - `public/media/seq/<clip>/m/` — upright-phone frames: cropped to what an upright screen shows (3:4, or 4:3 for windowed films), sized for it (540×720, 608×456, 560×420), and two to three times as many frames as a 6fps set. Tablets and phones on their side play the `d` sets.
   - `public/media/stills/` — 640, 1280 and, where needed, 1920 WebP stills.
3. `node scripts/count-frames.mjs` updates `src/lib/sequences.json`.

`scripts/process-footage.sh` is the older pipeline and has been superseded. `media-src/legacy/` holds the unused v1 media.

**Payload:**
- **First load:**
  - The hero poster (preloaded).
  - The first 12 hero frames:
    - Desktop: about 1.4 MB.
    - Upright phone: about 0.4 MB.
    - Phone held sideways: about 0.8 MB.
  - Fonts and scripts.
- **Sequence frames:**
  - Load only near the scroll position.
  - Scrolling the whole page fetches at most about 88 MB of frames on desktop (54 of them the drive) or 21 MB on a phone.
  - `media-manifest.json` has the size of every set.
- **Still mode:** no frames load.

The logo artwork is used as supplied in the header, footer and closing section: never recoloured, inverted or stretched. The seal is the exception. It draws a vector trace of the supplied logo (`src/lib/logoMark.ts`, made with potrace) so the parts can animate separately. It is a stand-in: replace those paths with the client's master vector when it arrives.

**Fonts.** Bodoni Moda (headings) and Manrope (text), self-hosted as latin-subset variable WOFF2 in `src/fonts/`. They are taken from the `@fontsource-variable` npm packages (v5.3.0), which repackage the Google Fonts releases. Both are under the SIL Open Font License 1.1, and the licence texts are alongside them.

## What was tested

**Latest checks (2026-12-13): see [docs/SCORECARD.md](docs/SCORECARD.md).** The list below is from the earlier version of the page and is kept as history.

These checks ran on the production build (`next build` + `next start`) in the Claude desktop app's built-in Chromium browser, by screenshot review and in-page script checks. This is not the scripted 76-check suite or the Lighthouse runs of the first version; those results no longer apply and were not repeated.

- **Build:** type-check and production build are clean, with no console errors during a full scroll.
- **Desktop 1440×900, cinema mode:**
  - The seal draws the logo (pen stroke on the G, DE, GLADYS, MEMORIAL LODGE) and opens.
  - Hero descent: the name lifts away, the rail fills and lights its stops, the invitation lands by 88%, and the end is held. Scrolling back restores the opening.
  - The curved strip holds and turns from view 02 to view 07, with the first and last views at the edges; the progress line fills.
  - The approach with the closing gold frame.
  - The ring turning with the orbit, with its three plates.
  - The aerial-to-plan cross-over, with the wall trace aligned to the compound.
  - The gate slit into the evening, with the page darkening.
  - The walk through the rooms (checked 2026-12-06 at 1440×778): the arch mask lines up with the film's arch and opens; each room's card rises on its hold with "Rate on request"; the index jumps to a room; the picture closes to a slit at the end.
  - "Enquire about this room" pre-selecting the room in the form.
  - Not checked: the three.js light layer. The test browser had WebGL switched off, so only its absence (the film playing without it) was seen.
- **Phone 375×812, pass mode:**
  - No horizontal overflow.
  - Hero: the vertical clip plays backwards from the sky to the gate, the name lifts away, the rail fills, and the invitation lands at the foot.
  - Every chapter and the strip still hold, and nothing overflows sideways.
  - Films play as each chapter passes.
  - The walk through the rooms (checked 2026-12-06 in a 386×758 frame): the 4:3 window, each room's card beneath it, both twin beds in view.
- **Motion off** (same date): the rooms chapter shows the lobby and three stacked room stills, and requests no interior frames.
- **Motion off:** the still layout, with all copy visible and no frames requested.

## Not verified

- **Load performance:** LCP and CLS were measured in a lab browser (docs/SCORECARD.md). No Lighthouse or INP run.
- **Frame-scrub smoothness** on low-end phones and on slow networks. The frame cache and look-ahead are tuned by eye, not by measurement.
- **Real devices:** Safari's engine was tested through Playwright, as desktop and iPhone; a real iPhone, Android phone and Firefox were not. Check sticky stages, canvas drawing, the CSS 3D strip and the date pickers there first.
- **Dragging the curved strip** while it is held: a quick synthetic drag turned it and it eased back, but a slow, real drag was not tried.
- **The seal on a phone:** the logo drawing was checked frame by frame on desktop only.
- **Screen readers** (VoiceOver, TalkBack, NVDA) were not run. Each chapter has a real heading and alt text, but the reading order through pinned chapters was not checked with assistive technology.
- **Contrast** of copy over moving footage was judged by eye at several frames, not measured per pixel.
- **WhatsApp, email and endpoint delivery** were tested with placeholder values in the first version only; the new `room` field has not been sent to a real endpoint.
