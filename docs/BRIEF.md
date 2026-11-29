# Build De Gladys Memorial Lodge — “The Art of Arrival”

You are the creative director, senior frontend engineer, motion designer and accessibility lead for a bespoke hospitality website. Build the actual working site from this pack. The goal is an elegant, memorable, cinematic experience with the craft associated with excellent Awwwards submissions, and a direct route to enquiries. Awards and conversion results are goals, not claims or guarantees.

Read this entire brief, `media-manifest.json`, `docs/MOTION-STORYBOARD.md`, `docs/CONTENT-AND-LAUNCH.md` and `implementation/brand-tokens.css` before coding. Inspect the provided logo and property photograph. Start implementation after a short plan; do not stop at a mood board or a written proposal. Use the real included assets immediately.

## 1. The business and the non-negotiable identity

Business: **De Gladys Memorial Lodge**, a hotel/lodge in **Ghana**. Those are the only supplied business facts. The brand must feel personal, composed, warm and distinctive. The client specifically wants **GLADYS** to dominate the identity. Preserve the approved logo artwork, spelling, typography and gold G. The logo is a provided PNG, not an editable typeface or an SVG. Do not reconstruct its letters using a web font or replace the G with an invented monogram.

Palette: wine `#5A2030`, deep wine `#32131C`, warm gold `#B99A66`, ivory `#F5EFE6`, charcoal `#262322`. Use ivory for most reading surfaces, wine for typography and decisive sections, gold for small decorative details. Gold on ivory is not suitable for small text. Wine buttons with ivory text form the main conversion action.

Use Bodoni Moda for large editorial headings and Manrope for body/interface text, subject to verifying and obtaining the official font files and their licenses. These complement the artwork; they are not asserted to be the exact logo font. Self-host WOFF2 when available, subset sensibly, use `font-display: swap`, include licenses. If font retrieval is unavailable, use the supplied CSS fallbacks and document it; do not block the build. Keep hairline serif text large enough to survive mobile rendering. Use at most two font families.

## 2. Design references — learn their principles, create our own design

- https://www.pulsohotel.com/en — full-screen hospitality imagery, quiet navigation, a prominent reservation route and clearly separated editorial subjects. Translate this into immersive arrival imagery and an always-reachable enquiry action.
- https://jagerhof.net/ — large expressive type over imagery, a personal tone and a compact availability control. Translate this into typographic confidence and welcoming copy. Do not copy its seasonal control, handwriting, landscape or alpine identity.
- https://palazzogiustilecce.com/ — a strong property identity, architecture-led presentation, generous imagery and visible book/WhatsApp actions. Translate this into a carefully framed architectural story and concise contact paths, without its Italian setting, suites or heritage claims.

These references were reviewed for content and visible composition, not reverse-engineered. No claim is made that they use a particular 3D stack. Do not copy their photographs, video, code, branding, prose or layouts. The 3D choreography below is our original direction.

## 3. The creative idea: “The Art of Arrival”

The visual story moves from open sky, to the recognizable facade, to the small gold details, to an invitation to stay. The approved G introduces a ribbon-like movement that becomes a subtle spatial design motif. The experience should have three memorable moments: the opening typography, a carefully paced arrival scroll, and a gold ribbon resolving beside the enquiry invitation.

The entire site must look intentionally art-directed at first paint. Avoid a generic hotel template: no repeating three-card feature grids, stock rooms, gradients behind every section, inflated review counters, stock icons, all-caps paragraphs or repetitive scroll animations. Use asymmetry, strong hierarchy, disciplined margins and changes in scale. Prefer rectangular photography and fine rules. Cards should exist only when they help compare real information.

Aim for a 12-column desktop grid, a content maximum around 1440px, side margins around 5vw, and section spacing 100–160px desktop / 64–88px mobile. Heading sizes should use `clamp()`: approximately 80–150px desktop and 44–64px mobile. Body text 17–19px with comfortable line height. Small navigation text should remain legible, never tiny ornamental text. Do not apply wide tracking to body copy.

## 4. Asset truth and placement

The only real property source is `reference/property-original.jpeg` (2016×1512). The four MP4s and their JPEG posters are rendered from that still with digital pan/zoom and a mild grade. They are not filmed footage, generative scene motion or a reconstructed 3D building. The cloud and building do not move independently. Do not describe them as a drone film or a virtual property tour.

Use `public/brand/logo-horizontal.png` in an ivory navigation surface, around 210–245 CSS px wide desktop. On mobile use an appropriately sized version that remains readable; the G plus an accessible brand name is acceptable in the compact header. Use `logo-stacked.png` for a larger brand moment. Use `logo-symbol.png` for the signature motif or icon. Wine text needs a light background. Never invert the complete logo with a filter or stretch its proportions.

Use `hero-desktop.mp4` for an 8-second opening loop at desktop, `hero-mobile.mp4` as the optional 8-second portrait counterpart, `arrival-scroll.mp4` as a 6-second linear camera move and `veranda-detail.mp4` as an 8-second architectural detail loop. Exact metadata is in the manifest. `arrival-frames/frame-001.webp` through `frame-060.webp` provide an optional scroll-driven sequence. Posters remain useful when no video plays. Never load the desktop and mobile video together.

The source has abundant sky and a foreground boundary wall. Preserve the roof silhouette and facade identity. Do not stretch the photo, cut off the roof accidentally, or magnify it until obviously soft. Avoid showing the same wide facade in every section: alternate a full view, a detail and typography-only breathing space. No synthetic bedrooms, restaurants, pools, gardens, beaches or fictional drone views. Do not add actual services or facilities based on the references.

## 5. Page structure and copy direction

Build one complete responsive homepage first, with meaningful anchor navigation. No invented child pages or dead links.

**Header:** small approved horizontal logo on an ivory surface; links The Lodge, Details, Plan Your Stay; primary CTA “Enquire about a stay”. Keep it accessible and immediately actionable. On scroll, gently reduce the header height. A mobile menu needs focus management, Escape-to-close, inert background and proper focus return. Avoid glass effects over busy imagery.

**Opening / Arrival:** framed full-bleed property film or poster beneath the light header. DOM text over a localized dark scrim, never text baked into the video. Suggested hierarchy: small “DE GLADYS MEMORIAL LODGE · GHANA”; large two-line heading “A gracious arrival. / A memorable stay.”; a short invitation “Discover De Gladys Memorial Lodge and plan your stay in Ghana.”; primary enquiry button; secondary “Explore the lodge” anchor. GLADYS must remain prominent in the brand treatment. Do not overload the hero with a second competing giant logo and a giant headline. Put the headline within the quiet sky area after checking the actual crop.

**The Lodge:** ivory editorial spread, large wine heading “A place to arrive.”, a concise introduction that says no more than the supplied facts, and an architectural image with generous whitespace. Never invent the story behind “Memorial” or imply a date of establishment. Use this as the beginning of the signature scroll sequence described below.

**Details / Arrival sequence:** one cinematic, desktop-only pinned scene with three short beats, “The approach”, “The architecture”, “The details”. Pair the real image sequence with sparse text and an original 3D decorative gold ribbon. Keep all text and controls in semantic HTML. This is a visual essay about visible architecture, not a room gallery. Below it, use the veranda-detail clip once in a restrained editorial split layout. It is enough to show the facade and explain how to enquire; avoid filler claims.

**Plan Your Stay:** large wine-on-ivory section with a straightforward request form. Headline “Your stay begins here.” Supporting sentence “Tell us your preferred dates and guest numbers.” Fields: check-in, check-out, adults, optional children, name, email or phone, optional message. Use labels, accessible errors and an honest submission state. Dates and occupancy are an enquiry, not live inventory. See configuration rules below.

**Closing:** deep wine background, oversized ivory heading “We look forward to welcoming you.” Use the standalone gold G with separate accessible text; do not place the wine wordmark on wine. Display verified contact/location details only when supplied. End with concise navigation, the full business name, country and copyright. Include no fake awards, testimonials, reviews, star rating, countdown, scarcity or “best rate” promise.

## 6. Cinematic motion: implement this, not animation everywhere

Use React + TypeScript and a project structure suited to the environment. Prefer Next.js if starting a new app with routing/server rendering, but preserve an existing sensible stack. Use GSAP + ScrollTrigger for timelines and Three.js (directly or via React Three Fiber) for one decorative spatial scene. Confirm compatible stable package versions in your environment, pin them in the lockfile and avoid overlapping animation libraries controlling the same properties.

Opening reveal: content is visible by default. After successful initialization, reveal heading lines with a 20–32px vertical movement, 0.75–0.95s duration, 0.08–0.12s stagger and restrained ease-out. Navigation and the CTA must never wait for a fake loader. No forced intro, cursor replacement or background audio.

Signature desktop section: approximately 180 viewport heights of additional scroll, one sticky/pinned viewport, with a skip-to-next-section link. Native scroll stays intact. At progress 0–0.25 introduce the facade; 0.25–0.65 slowly approach using the provided sequence; 0.65–0.85 move the composition into an editorial frame while introducing a decorative gold ribbon; 0.85–1 settle the ribbon and reveal the next section. Reverse scrolling must behave predictably. Avoid sudden perspective changes, camera roll or a fake fly-through.

Actual 3D requirement: implement an original narrow, gently folded gold band as a lightweight mesh, with subtle bevels, restrained metal roughness, soft analytic lights and no heavy downloaded model/environment. It is a decorative brand motif, not a substitute logo and not a claim of a physical object at the hotel. Give it real perspective, depth, shading and a limited scroll-driven rotation of roughly 10–20 degrees. Keep it beside the content, never across the face of the property or a button. The provided G can remain a flat, correctly proportioned texture/image in front of this scene. Do not claim a textured plane is an extruded logo. Do not trace and alter the approved G without approval.

An image plane may move a few pixels in perspective to create a stage-like composition, but do not warp the building with a fabricated depth map. Use the single photo as a flat plane; use the abstract ribbon for genuine 3D. Never orbit around the building or reveal unseen surfaces. Use one WebGL canvas; render only when visible/needed and dispose resources on teardown. Do not combine a playing hero, a playing detail clip, a large image sequence and continuous WebGL rendering at the same time.

Desktop hover: buttons can translate an arrow 4px and change contrast over 160–220ms; image scale at most 1.025. Use consistent easing. Body copy can appear once on entry with a very small offset. Never animate every word on every scroll.

Mobile: remove pinned storytelling, replace with normal stacked editorial sections, keep text sizes strong and tap areas at least 44px. Use the portrait poster initially. Optional video plays only when the user permits motion and device/network conditions allow it. The 3D scene is not required on small/coarse-pointer devices; show the static gold G. Desktop aesthetic quality must not depend on punishing mobile users.

## 7. Media and technical behavior

Serve public assets from their exact paths. Set intrinsic dimensions/aspect ratios so layout does not jump. Load the poster before video; use muted, playsInline and a visible pause/play control for looping motion. Respect reduced motion and a user-controlled motion toggle. If autoplay fails, keep the poster and show a play option. Defer setting the video source until playback is appropriate; `preload="none"` alone does not guarantee an autoplay video stays unfetched. Pause media offscreen and when the tab is hidden.

For the optional scroll sequence, use a single canvas at 960×540 intrinsic resolution with aspect-fit/cover handling, map progress to frames 1–60 and retain only a bounded decoded-frame cache (around 12–18 frames). Fetch near the target in a cancellable queue with limited concurrency. Draw the closest loaded frame until the requested frame is ready. Do not predecode all frames at first paint. On failure show the poster and continue scrolling. It is also acceptable to use the original photo with a smooth scroll-driven transform if that performs or looks better; retain the genuine 3D ribbon and documented choreography. Do not implement naive per-scroll `video.currentTime` writes without testing seeking behavior.

SSR/static HTML must contain usable text and links. A failed animation library must not hide content. Do not blanket-set `opacity:0` on sections. Avoid hydration mismatches. Create/destroy GSAP timelines within a scoped lifecycle; use responsive conditions and clean up on route change. Initialize WebGL after the core page is useful, cap device pixel ratio around 1.5, limit geometry and skip postprocessing unless measurements justify it. A WebGL failure must fall back to the static G.

Targets, to measure rather than claim: responsive 60fps motion on a capable desktop, mobile Lighthouse performance around 90+, LCP ≤2.5s, CLS <0.1 and INP ≤200ms under a stated test profile. Initial essential payload should be around 1MB or less before deferred media when practical. No mandatory 4K downloads. No hidden analytics or third-party embeds in the initial build. Loading state transitions must never block enquiries.

## 8. Enquiry and data integrity

Use `implementation/property-config.example.json` as the single source of business data. Unknown values stay null. Do not infer a Ghanaian city, address, WhatsApp number, pricing, room categories, amenities, history or policies. Do not insert the reference hotels' information. Hide optional modules until real content exists; maintain the page's visual rhythm with typography and genuine exterior imagery.

The default is an honest preview: selecting dates opens an enquiry summary, with a clear “Preview — no enquiry has been sent” state and a copy-summary action. Once a verified WhatsApp number or booking/enquiry endpoint is configured, enable the appropriate real CTA. Encode WhatsApp text safely; opening WhatsApp prepares a message and does not mean it was sent. An email fallback prepares an email and does not prove delivery. Never show “Booking confirmed”, “Available” or a success toast without evidence from the correct backend. No fake submission timeout.

Validate check-out after check-in, no past check-in in the property's timezone (`Africa/Accra`), and sensible positive adult counts. A production endpoint needs server validation, rate limiting and explicit failure handling. Do not collect payment details in this prototype. Never send form contents to analytics. Add a publish-readiness check that reports missing contact/location configuration and unresolved legal copy instead of silently claiming production readiness.

## 9. Accessibility, SEO and quality

Semantic headings, one h1, landmarks, skip navigation, keyboard access, visible focus and logical reading order. Decorative canvas is `aria-hidden` and does not intercept pointer events. No scrolljacking, compulsory horizontal scrolling, flashing or unpausable background motion. Reduced motion disables autoplay, parallax, pinning, scrub and 3D animation. Content remains complete and attractive in static mode. Check contrast over every photo and at every animation stage.

Add honest title/description, canonical configuration and social metadata using a real exterior poster. Do not put a guessed domain in canonical or sitemap. Add lodging structured data only with confirmed fields; do not invent geo, review aggregates, star rating or offers. Verify actual image paths, meaningful alt text, and mobile cropping at 390px wide. No placeholder links such as `href="#"` for actions.

## 10. Completion requirements

Deliver runnable source, an installation/run README, configured assets and a short list of facts still needed before launch. Run the project and fix build/type errors. Test at 390, 768 and 1440px widths, keyboard-only navigation, reduced-motion mode, blocked video playback, WebGL failure, form validation and a slow network. Inspect screenshots of the actual implementation; refine typography, spacing, media crops and contrast after inspection. Test forward/backward scrolling and pin cleanup. Report exactly what was tested and what remains unverified.

Work in passes: (1) complete static design and honest enquiry UI; (2) progressive media loading; (3) signature scroll and real 3D motif; (4) visual refinement, accessibility and performance testing. Do not sacrifice a complete usable site to spend the entire effort on a hero animation. The final experience should feel cinematic through composition, pacing and restraint, with the lodge and its name remembered clearly.
