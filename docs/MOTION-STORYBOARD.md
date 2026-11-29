# Motion storyboard

Creative direction: The Art of Arrival. Deliberate movement, warm materials, strong typography. The property photograph is the documentary anchor; the ribbon is abstract brand art.

| Scene | Media | Motion and composition | Exit / fallback |
| --- | --- | --- | --- |
| Opening | hero-desktop.mp4 / hero-mobile.mp4 | 8-second very gentle in-and-out camera loop. Headline in quiet sky with a localized scrim. Logo on an ivory header. | Poster on reduced motion, save-data, playback failure or before ready. Pause control. |
| 01 The approach | arrival-frames 001–015 | Facade enters a single desktop pinned stage. Copy remains outside the architecture. | Ordinary static image on mobile. |
| 02 The architecture | arrival-frames 016–044 | Scroll approaches the facade with a modest digital zoom. No invented orbit or depth warp. | Closest ready frame, then poster on failure. |
| 03 The details | arrival-frames 045–060 + abstract 3D ribbon | Image composition settles into a frame; a real lightly folded gold mesh turns beside it. Photo stays flat. | Approved gold G. Unpin cleanly. |
| Editorial pause | veranda-detail.mp4 | 8-second gentle detail loop, text on an adjacent ivory surface. No second pinned chapter. | veranda-detail.jpg. |
| Enquiry | HTML form and approved symbol | Minimal line/opacity reveal; form always usable. Deep wine closing section. | Fully static content. |

## Temporal rules

- Desktop scene progress is 0–1 over approximately 180vh of additional scroll. Adjust pacing after visual review; this is a brief, not a forced exact scroll length.
- At most one major motion system is active in the viewport. Stop the hero before the arrival scene animates.
- Avoid extra entrance animation on content inside an already moving stage.
- Static mode removes pinning, autoplay, parallax and 3D; it is a complete composition, not a broken animation state.
- For the hero and veranda loops, the camera path returns near its initial position with near-zero speed at the boundary. These are subtle still-photo motion studies, not living footage.

## Media provenance

All four clips come from the supplied photo, cropped and animated with FFmpeg, 24fps H.264 / yuv420p / fast-start MP4, no audio. A mild brightness/contrast/saturation adjustment is baked into the footage. Architecture, sky and railings have not been synthesized. Close crops reveal the limits of the source resolution; use the detail clip around 640 CSS px wide rather than pretending it is 4K film.

The 60 WebP frames are extracted at 10fps from the arrival clip at 960×540. They permit deterministic frame selection but are optional: a static-image transform can be smoother and cheaper on many devices. Frame 001 corresponds to the start, frame 060 to approximately 5.9 seconds.

## Optional future generative-video briefs — not included finished videos

A video-generation model is not available in this session. If later commissioning image-to-video work, use the original photograph as the image reference and review each output before publication. These prompts are model-neutral; they do not assume a specific product feature.

**Exterior, 8 seconds, 16:9:** “Use the attached photograph as the exact architectural reference. A restrained, stable hospitality establishing shot of this same lodge in Ghana. Maintain the existing grey facade, roof geometry, number and position of columns and windows, boundary wall, gold ornaments, railings and gate. Extremely slow optical-feeling push-in, no orbit, no reveal beyond the available facade. Gentle natural cloud motion only if architecture stays perfectly locked. Consistent daylight, realistic material texture, editorial architectural photography, no people, no signs, no invented landscape, no pool, no new wings, no replacement roof, no interior, no text, no watermarks. Keep motion physically coherent and camera travel minimal.”

**Veranda detail, 6 seconds, 16:9:** “A minimal, tripod-stable push towards the visible veranda columns and gold details from the supplied photo. Preserve all architecture and straight railings. Same daylight and materials. Do not open the gate or doors, fabricate interiors, add guests or invent amenities. No morphing or wobbling.”

**Portrait, 8 seconds, 9:16:** “Reframe the reference around the central veranda and roof for a vertical composition. Preserve the building's proportions and identity. A very slow stable forward camera move, no orbit, no new surfaces, no invented objects. Leave clean sky above the roof for live website text; do not generate lettering.”

Reject outputs with warping railings, changing windows, altered floors, missing columns or fictional views. Label unverified imagery as concept material during client review. Replace approved clips using the manifest paths; retain posters and static fallbacks.
