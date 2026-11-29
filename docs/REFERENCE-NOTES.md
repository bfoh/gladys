# Reference review — 25 November 2026

Homepages were read and their visible desktop opening compositions inspected. No third-party media, screenshots, code or fonts have been copied into this pack. Detailed implementation internals and every animation state were not audited.

| Reference | Observed | Design interpretation for De Gladys |
| --- | --- | --- |
| [Pulso Hotel](https://www.pulsohotel.com/en) | Full-width hospitality hero, understated navigation, centered identity and reservation controls along the lower edge. Content separates accommodation and other experiences. | Immersive opening; immediate enquiry route; editorial hierarchy. |
| [Jägerhof](https://jagerhof.net/) | Oversized mixed typographic hero, personal language, imagery and compact availability control. Scrolling reveals a strongly colored next surface. | Large type, warm welcome, strong changes in composition and tone. |
| [Palazzo Giusti](https://palazzogiustilecce.com/) | Strong upper-left identity, large photographic opening, navigation plus book and WhatsApp actions; architecture and suites in the content. | Make the brand memorable and give the enquiry path a clear presence. |

The Art of Arrival concept, wine/gold palette application, scene timing, abstract ribbon and site architecture are original recommendations, not claims about these sites' technology or awards.

## Implementation references

- [GSAP matchMedia](https://gsap.com/docs/v3/GSAP/gsap.matchMedia()/): responsive/reduced-motion setup and reverting scoped animations.
- [GSAP ScrollTrigger](https://gsap.com/docs/v3/Plugins/ScrollTrigger/): scroll progress, pinning, lifecycle and refresh behavior.
- [Three.js responsive rendering](https://threejs.org/manual/pages/responsive.html): correct canvas sizing and camera aspect; control drawing-buffer cost.
- [MDN autoplay guidance](https://developer.mozilla.org/en-US/docs/Web/Media/Guides/Autoplay): autoplay can be blocked; muted/inline playback and a fallback remain necessary.
- [MDN reduced motion](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/At-rules/@media/prefers-reduced-motion): honor the system preference.

Bodoni Moda and Manrope are proposed companion web fonts, not bundled assets and not an identification of the lettering in the logo. Obtain their official files and license notices during implementation. No claim that the final site will win an award or attain a conversion rate is implied.
