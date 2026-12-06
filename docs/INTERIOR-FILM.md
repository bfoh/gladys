# Interior film: door → corridor → rooms

One continuous Blender camera flight, rendered as frames and scrubbed with the scroll (same frame player as the exterior chapters). It replaces chapter 07's three text-only room concepts. three.js is only for overlays and transitions; no GLB ships.

Decided 2026-12-06: rendered film; scope from the front door to the rooms; faithful to the client's photos, cleaned up; lineup **Standard, Executive, Family Twin**.

## References — `media-src/blender-ref/`

Made with GPT Image 2.6 on Higgsfield from the photos in `pics/`. They guide modelling and texturing; none of them ship on the site as photographs.

| File | From | Use |
|---|---|---|
| `plate-corridor.png` | `corridor.jpeg` | Layout, LED cove colours, sconce and window placement |
| `plate-standard.png` | `standard-room.jpeg` | Room proportions. **Not faithful in detail:** the print reads "Travel…" and a wall sconce was added; the real headboard is horizontal blocks, not vertical slats. Model those from the photo. |
| `plate-executive.png` | `executive-room.jpeg` | Full layout: king bed, ottoman, curtains, AC, red chairs, table, mini fridge |
| `plate-family-twin.png` | `family-twin-room.jpeg` | Two beds, gold trim, two curtained windows |
| `tex-bedspread-tile.png` | standard / executive | Blue-and-white tile bedspread |
| `tex-duvet-palm.png` | family twin | Palm-leaf duvet |
| `tex-curtain-stripe.png` | executive | Striped curtains (real fabric is a deeper gold; grade down) |
| `tex-ceiling-pine.png` | rooms | Pine slat ceiling |
| `tex-floor-slate.png` | corridor | Slate checker floor |
| `ref-door-elevation.png` | corridor | Room door with curved glass inlays |

Framed word-art prints keep their real text from the photos.

## Shot plan (draft, ~40s at 24fps ≈ 960 frames)

| # | Beat | Camera | Frames |
|---|---|---|---|
| A | Threshold | Through the white arch at eye height (1.6 m), turning to look down the corridor | 0–120 |
| B | Corridor | Slow dolly down the corridor, one-point perspective, LED cove overhead | 120–300 |
| C | Standard | Turn left, door swings open, glide to the foot of the bed, settle | 300–480 |
| D | Back out | Pull back into the corridor (or a match cut on the door) | 480–540 |
| E | Executive | Enter, arc past the ottoman toward the window and red chairs | 540–720 |
| F | Family Twin | Enter, track across both beds toward the sunlit curtains; hold | 720–960 |

Each room ends on a held frame for the copy (name, beds, "Enquire about this room"). Exports: desktop 1280w, phone 960w, same pipeline as `scripts/prepare-web-media.sh`.

## Answers from the user (2026-12-06)

- `executive-room1.jpeg` is a **second Executive room** (deer-print bedspread, white ceiling, clothes rail). The film shows the first one (`executive-room.jpeg`); the second can be a still in the room panel.
- `standard-room.jpeg` (tilted, TV wall) is **the Standard room from the bed**; `standard-room1.jpeg` is the bed view: it also has a wall TV, a white mini fridge, a red chair with a round table, a pale wardrobe and the striped curtains. Model all of it; the camera sees that wall when it turns in shot C.
- Order along the corridor: **Standard, then Executive, then Family Twin.**
- Guests enter **through the white arch** (right side of the corridor photo, near the camera).

Working assumption, to check against a plan or photo: entering through the arch, the camera turns left into the corridor and passes the doors on the left-hand wall in order, Standard nearest, Family Twin last (possibly the dark door at the far end).

## As built (2026-12-06)

- Scene: `blender/build_interior.py` (re-runnable; textures in `blender/tex/`). Built and rendered in Blender Studio on Higgsfield (Blender 5.2.4, one L40S). The scene and frames are also kept in that box's `/project` storage.
- Film: `media-src/film/interior-walkthrough.mp4`, 1920×1080, 24 fps, 1,101 frames, 45.9 s, Eevee 64 samples. Preview sheet: `blender/previews/final/contact-sheet.jpg`.
- Beats (frames): lobby → arch 0–130, corridor 130–250, Standard 250–575 (bed hold 380–420, TV wall 480–525), Executive 675–850 (hold 810–850), Family Twin 950–1100 (hold 1060–1100).
- Cost: 25.25 Higgsfield credits of box time (4.37 + 20.88). Render speed in the live Blender: about 0.55 s per frame; headless `blender -b` on the box fell back to ~23 s per frame, so render through `blenderctl` instead.
- Known gaps: Family Twin curtains are brighter yellow than the real deep gold; furniture is simplified (box-modelled chairs, fridge, wardrobe); the second Executive room isn't in the film.

## Realism pass (2026-12-06, v2 of the film)

- Renderer: Cycles (path traced) with OpenImageDenoise, 64 samples, persistent data, white balance 4300 K, exposure −0.9. ~1.2 s per frame at 1280×720 on one L40S, rendered through `blenderctl` in the live Blender. OptiX denoising is not available on the Blender Studio box.
- Pillows: two-sided puffy mesh with a seam, drawn-in sides and faint creases, leaning against the headboard (palm print on the Family Twin pillows).
- Bedding: bedspreads and the blue throw are draped meshes that roll over the mattress edges with rounded corners and a wavy fall.
- Chairs: padded red seat and back on a continuous chrome cantilever tube (Bezier curves).
- Prints: sharp re-creations of the three real word-art prints and the corridor portrait (`media-src/blender-ref/print-*-hd.png`, `portrait-hd.png`, made with GPT Image 2.6 from crops of the client's photos) in thin brass frames with a glossy coat.
- Also: turned red vases with rose heads, stems and leaves; tapered fan blades with a light kit; procedural wood grain on pine/walnut/birch; eyelet curtains with irregular folds and a wavy hem; fridge doors, handles and energy label; wardrobe doors and knobs; AC outlet and louvre; fine bump on paint and fabrics.
- Previews: `blender/previews/v7-cycles/`. Final: `media-src/film/interior-walkthrough.mp4` (1280×720, 24 fps, 1,101 frames, 45.9 s, Cycles); contact sheet `blender/previews/final-v2/contact-sheet.jpg`. The first Eevee version is kept as `interior-walkthrough-v1-eevee.mp4`.
- Cost of this pass: 35.22 credits of box time + 7 credits for the four print images.

## Realism round 3 (2026-12-06, v3 of the film)

How it was made:
- **Free test bench:** a hosted Higgsfield 3D Jutsu project ("Gladys test bench", Blender 5.2, CPU only, no image files) ran the cloth simulations and untextured test builds at no credit cost. `blender/simlib.py` holds the simulation code; its output, `blender/sims.blend`, is a library of `SIM_*` objects that `build_interior.py --sims` appends.
- **Simulated soft goods:** bedspreads and blankets dropped onto each bed (cloth with self-collision), duvets inside the twin frames, three pressure-inflated pillows reused as rigid copies, and eyelet curtains that start gathered on the rod and relax under gravity.
- **Scanned surfaces:** Poly Haven CC0 maps in `blender/tex/ph/` (ash, walnut, cherry and bamboo veneer; marble; painted wall; poplin, fleece, linen and satin height/roughness maps).
- **Built pieces:** plank ceilings with real V joints, visitor chairs with arms on a cantilever tube, bed frames per room, striped curtain fabric as a material (two variants), quilted blue blanket, slate floor with per-tile tones, window bars behind the Executive curtain, sockets, AC units.
- **Lighting:** light now comes from the fittings (ceiling spot bars with visible lenses, a bare wall bulb in the Standard, the corridor's downlights, cove LEDs and wall lights, daylight behind curtains). Rounds 1 and 2 had every "down" light pointing up by mistake.
- **Review:** two fresh agents per round compared test frames with the client's photos (`blender/previews/v3-b1`, `v3-b2`). They scored 3-4/10 both times; their notes that agreed across rounds were applied.
- **Paid box use:** short bursts (start, build, 10 stills, stop) of about one credit each, then one final render. `blender/finish.sh` adds the camera finish (glow, contrast, vignette, grain) and encodes.
- **Per-space trims:** `tune.json` beside `tex/` on the box scales light groups (COR, LOB, STD, EXE, TWN), emitters, exposure and white balance without editing the script.

### Round 3 result

- Film: `media-src/film/interior-walkthrough.mp4` (1,101 frames, 45.9 s, 24 fps, 1280x720, Cycles 64 samples + denoise, camera finish applied). Earlier versions kept beside it: `interior-walkthrough-v2-cycles.mp4`, `interior-walkthrough-v1-eevee.mp4`.
- Unfinished frames (no glow, grain or vignette), for the website's frame player: `blender/renders/interior-v3-frames.tar` (158 MB; also on the Higgsfield project disk under `/project/gladys/frames`).
- Check frames: `blender/previews/v3-b1`, `v3-b2`, `v3-b3` (three test rounds) and `blender/previews/final-v3` (sheets cut from the finished film).
- Render: about 1.43 s per frame on one L40S; 26.3 minutes for 1,063 frames.
- Credits this round: test bursts 1.33 + 1.07 + 1.94, a box that crashed two minutes into the final render 2.16, final render 32.8. Total 39.3. One box failed to start and cost nothing.
- Reviewer scores were 3-4 out of 10 against the phone photos in both test rounds; the last set of fixes was not re-judged.
- Known gaps: the Standard room's curtain is narrow and unlit where one reviewer read the photo as wide and glowing gold; the cove LED lines read pale rather than vivid orange; corridor wall paint is flat with no unevenness or darker band at the ceiling; the Family Twin room is dim near the floor; bed linen still has few fine creases.

## On the website (2026-12-06)

The walkthrough is chapter 07 (`#rooms`, `src/components/chapters/Interior.tsx`), in place of the three concept rooms.

- **Frames, not video:** `scripts/prepare-interior.mjs` turns the clean rendered frames into `public/media/seq/interior/d` (1280x720, every 2nd frame, 469 frames, 19 MB) and `m` (960x720, a 4:3 crop that pans per beat, every 4th frame, 237 frames, 7.7 MB), with the soft glow and contrast baked in. Holds ship one frame each.
- **Pacing:** `src/lib/interiorBeats.json` gives each beat its source frames and its share of 800vh of scroll (480vh on phones). The scroll-to-film curve is flat on the holds, where the room cards rise.
- **Desktop:** the stage pins; the picture opens out of an arch matched to the film's first frame, and closes to a slit after the last room. An index jumps between stops.
- **three.js:** `src/lib/interiorFx.ts` is a transparent shader layer over the film (doorway blooms keyed on the frame's highlights, vignette, scroll-seeded grain, a gold rim on the arch). It loads on idle, draws on demand and removes itself if WebGL is missing.
- **Phones:** a 4:3 window with the cards beneath. **Reduced motion or data saver:** the lobby and three room stills, no frames.
- **Checked in a browser:** desktop, phone-width and motion-off layouts, the index, and the enquiry pre-selection. **Not checked:** the three.js layer itself, because the test browser had WebGL switched off; only the film playing without it was seen.
- **Still open:** the scroll length was set from the plan (800vh) and has not been tuned by feel on a real trackpad or phone.

### iPhone freeze, found and fixed (2026-12-06)

The first release froze on iPhones as soon as the film started. Cause: the chapter asked the frame player to load 24 frames ahead with a 40-frame cache, and the player dropped frames by distance alone, so a frame far ahead was dropped in favour of a nearer one already passed, then requested again at once. Chrome fetches each reload asynchronously and survived; Safari answers from memory immediately, so the loop never yielded and the page locked.

- `src/lib/framePlayer.ts`: frames inside the window being loaded are never dropped, and the cache is never smaller than that window.
- Phones get their own, smaller loading settings (`loadingPass`: 12 ahead, 20 cached, about 55 MB decoded).
- Upright phones and tablets: the picture window has a set height (`min(75vw, 42svh)`), "Skip the tour" sits on the picture, each room's card comes up as the camera turns to its door and the last one stays, and "Along the corridor / To the Executive" fills the gap between rooms.
- A phone on its side: the stage is exactly the screen (it was 540px tall on a 340px screen) and the card and index are sized to fit.

Tested in Playwright's WebKit (Safari's engine) as iPhone 14, iPhone SE, iPhone 14 landscape, iPad Mini upright and on its side, and desktop Safari: scrolled down and up through the chapter at several speeds with no stall, every frame fetched once. This is the Safari engine on a Mac, not a real iPhone: memory limits and touch momentum on the device itself are not covered.
