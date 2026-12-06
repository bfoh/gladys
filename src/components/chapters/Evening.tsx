'use client';

import { EASE } from '@/lib/gsap';
import { Line, ScrollFilm, still, type BuildContext, type FilmSegment, type Timeline } from '../ScrollFilm';

const SEGMENTS: readonly FilmSegment[] = [
  { clip: 'gate-opens', from: 0, to: 0.3, cinemaOnly: true, focus: { x: 0.48, y: 0.5 } },
  { clip: 'day-to-night', from: 0.26, to: 0.96, fade: 0, focus: { x: 0.5, y: 0.62 } },
];

/**
 * 02 · First light to last lamp. The gate swings open; the gap between its leaves widens
 * into a window onto the house, which goes from day through golden hour to blue dusk
 * while the page darkens from ivory to wine to deep wine and the lamps come on.
 */
function build(tl: Timeline, { copyIn, fromTo, q }: BuildContext) {
  copyIn('.evening__gate', 0.03);
  tl.to(q('.evening__gate'), { opacity: 0, duration: 0.06 }, 0.24);
  fromTo(q('[data-film-layer="1"]'), { clipPath: 'inset(0% 52% 0% 48%)' }, { clipPath: 'inset(0% 0% 0% 0%)', duration: 0.14, ease: EASE.mask }, 0.24);
  copyIn('.evening__a', 0.36);
  // "From first light" stays for the whole chapter, so the sentence is complete when "to the
  // last lamp." lands. It turns ivory as the page behind it darkens to wine.
  tl.to(q('.evening__a .evening__line'), { color: '#f5efe6', duration: 0.16 }, 0.5);
  fromTo(q('.evening__bg--wine'), { opacity: 0 }, { opacity: 1, duration: 0.2 }, 0.48);
  fromTo(q('.evening__bg--deep'), { opacity: 0 }, { opacity: 1, duration: 0.18 }, 0.68);
  copyIn('.evening__b', 0.8);
}

/**
 * Phones: the stage arrives in wine. As it rises into place the film opens as a slit that
 * widens (the gate, without the gate clip) and "From first light" rises above it. While it
 * holds, the page deepens with the dusk and "to the last lamp." lands as night falls.
 */
function buildPass(_tl: Timeline, { copyIn, fromTo, q, pin }: BuildContext) {
  fromTo(q('.chapter__media'), { clipPath: 'inset(0% 50% 0% 50%)' }, { clipPath: 'inset(0% 0% 0% 0%)', duration: pin.start - 0.04, ease: EASE.mask }, 0.1);
  fromTo(q('.chapter__poster, .chapter__layer'), { scale: 1.2 }, { scale: 1, duration: 0.9, ease: 'power2.out' }, 0.1);
  copyIn('.evening__a', 0.16, 0.6);
  fromTo(q('.evening__bg--deep'), { opacity: 0 }, { opacity: 1, duration: 0.3 }, 0.44);
  copyIn('.evening__b', 0.58, 0.6);
}

export function Evening() {
  return (
    <ScrollFilm
      id="evening"
      className="evening"
      labelledBy="evening-title"
      length={330}
      passLength={220}
      segments={SEGMENTS}
      build={build}
      buildPass={buildPass}
      backdrop={
        <div className="evening__bg" aria-hidden="true">
          <span className="evening__bg--wine" />
          <span className="evening__bg--deep" />
        </div>
      }
      poster={{
        ...still('night'),
        alt: 'The lodge at night: warm light in the veranda, the amber lamps lit on the gateposts and a deep blue sky.',
      }}
    >
      <div className="evening__gate" aria-hidden="true">
        <p className="eyebrow">02 · Evening</p>
        <p>
          <Line>Through the gate.</Line>
        </p>
      </div>
      <h2 id="evening-title" className="visually-hidden">
        From first light to the last lamp
      </h2>
      <div className="evening__a" aria-hidden="true">
        <p className="eyebrow">02 · Evening</p>
        <p className="evening__line">
          <Line>From first light</Line>
        </p>
      </div>
      <div className="evening__b">
        <p className="evening__line" aria-hidden="true">
          <Line>to the last lamp.</Line>
        </p>
      </div>
    </ScrollFilm>
  );
}
