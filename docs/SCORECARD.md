# Score card (2026-12-13)

Scored with the `jury` skill: a fresh AI critic each time, given only screenshots and test output, and not told the
earlier scores. **This is an estimate. It is not affiliated with Awwwards, and it is not a prediction of an award.**
Critics differ from each other by a few tenths, so read the direction, not the decimals.

| | Before | After pass 1 | After pass 2 |
|---|---|---|---|
| Design (40%) | 7.1 | 7.3 | 7.3 |
| Usability (30%) | 6.4 | 7.2 | 7.4 |
| Creativity (20%) | 7.2 | 7.2 | 7.4 |
| Content (10%) | 6.6 | 6.5 | 6.6 |
| **Overall** | **6.9** | **7.2** | **7.3** |
| Semantics / SEO | 6.5 | 7.0 | 7.5 |
| Animations | 6.5 | 7.0 | 7.8 |
| Accessibility | 5.5 | 7.5 | 7.4 |
| Performance | 7.0 | 7.8 | 8.0 |
| Responsive | 7.0 | 7.3 | 7.6 |
| Markup / metadata | 6.5 | 6.5 | 6.8 |

After the last score, four more of its findings were fixed and not re-scored: clipped letter tails in the headings,
faint labels on the hero's rail, a cream strip beside the 404, and late pictures in the strip on phones. Then the
"Over the Wall" chapter was removed with the client's agreement, also not re-scored.

## Measured on the final build

Lab browsers on a Mac, production build. No real phone was used.

| | Before | Now |
|---|---|---|
| Serious accessibility findings (axe) | 2 | 0 |
| Layout shift, desktop | 0.087 | 0.005 |
| Scroll on a throttled phone profile | 45 fps | 50 to 60 fps between runs |
| Largest paint, throttled phone | not recorded here | 1.1 s |
| Desktop page height | 32,749 px | 24,733 px |

Also passing: type-check and build, no page errors, no sideways overflow from 320px up, every Tab stop reachable, the
whole page scrolled in Safari's engine as iPhone and desktop, room prices and enquiry preselection, motion off.

Not tested: a real iPhone or Android phone, Firefox, screen readers, Lighthouse.

## What holds the score down now

1. **The enquiry does not send**, and the page has no phone, address or town. Every critic ranked this at or near the top. Needs the owner.
2. **The exterior comes back after the rooms** (now four sections, was five). The order is the client's choice (2026-12-06).
3. **The pictures:** AI exteriors from one photograph and 3D rooms. White specks remain in the top-down clip. Real photos or drone footage would lift Design most.
4. **Nothing on the name "Memorial"** or who Gladys was. Not invented; needs the owner.
5. **No share image or canonical link** until the web address is set (`canonicalOrigin`). The image is ready: `public/media/og.jpg`.
