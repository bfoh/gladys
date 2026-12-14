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

**Later on 2026-12-13.** Three more exterior sections and the lamp clip were cut, the drawn gate was added, and a fresh
critic scored that version **6.9** (Design 7.2, Usability 6.6, Creativity 7.4, Content 5.8). That critic had seen no
earlier score, and was harsher on what was missing: no contact details, no location, a form that does not send, nothing on
the name. After that score, and not re-scored: the address, map, directions and phone numbers were added, the date
fields no longer overlap on Android phones, the corridor caption leaves at the door, and the evening column is filled.

## Measured on the build scored 7.3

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

1. ~~No approved privacy wording beside the form~~ Done 2026-12-14: approved by the owner and shown under the form, which now opens a written WhatsApp message to the lodge.
2. **The walk inside is long** (about 43% of the page before the map was added) and the Standard room, the plainest rendering, comes first.
3. **The pictures:** AI exteriors from one photograph and 3D rooms. Real photos or drone footage would lift Design most.
4. **Nothing on the name "Memorial"** or who Gladys was. Not invented; needs the owner.
5. ~~No share image or canonical link~~ Done 2026-12-14: the address is `https://www.degladyslodge.com`.
