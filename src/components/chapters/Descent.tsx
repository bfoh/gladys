'use client';

import { EASE, wave } from '@/lib/gsap';
import { property } from '@/lib/property';
import { frameSrc } from '@/lib/sequences';
import { Arrow } from '../Arrow';
import { Line, ScrollFilm, type BuildContext, type FilmSegment, type Timeline } from '../ScrollFilm';

const SEGMENTS: readonly FilmSegment[] = [
  { clip: 'drone-ascent', portrait: 'hero-vertical', from: 0, to: 1, focus: { x: 0.5, y: 0.6 } },
];

/** First frames of the opening shot double as the poster, so the canvas takes over without a jump. */
export const HERO_POSTER = {
  landscape: frameSrc('drone-ascent', 'd'),
  portrait: frameSrc('hero-vertical', 'm'),
} as const;

const NAME = 'GLADYS'.split('');
/** Arrival delays per letter, in ms: the gaps shrink (80, 60, 45…) so the name rises as a wave. */
const NAME_WAVE = wave(NAME.length, 80).map((s) => `${Math.round(s)}ms`);

/**
 * 01 · Descent. From high over the palms the camera sinks over the roof and lands on the
 * view from outside the gate. GLADYS opens out and lifts away as the roof rises; the
 * invitation settles into the sky at the end.
 *
 * Landing, as one wave (fractions of the chapter):
 *   0.70  tagline, line 1   lead     rises through its mask
 *   0.74  tagline, line 2   lead     rises
 *   0.77  intro             support  fades up 16px
 *   0.79  actions           support  fades up 10px
 */
function build(tl: Timeline, { fromTo, q }: BuildContext) {
  tl.to(q('.descent__cue'), { opacity: 0, duration: 0.05 }, 0);
  // The name leaves as one gesture: every letter at once, each moving outward from the centre.
  tl.to(
    q('.descent__letter'),
    {
      x: (i: number) => (i - (NAME.length - 1) / 2) * window.innerWidth * 0.05,
      yPercent: -55,
      opacity: 0,
      duration: 0.3,
      ease: EASE.ui,
    },
    0.03,
  );
  tl.to(q('.descent__pre, .descent__post'), { opacity: 0, y: -24, duration: 0.18, ease: EASE.ui }, 0.03);
  tl.to(q('.descent__scrim--top'), { opacity: 0, duration: 0.3 }, 0.32);
  fromTo(q('.descent__tagline .rise > span'), { yPercent: 110 }, { yPercent: 0, duration: 0.14, stagger: 0.04, ease: EASE.arrive }, 0.7);
  fromTo(q('.descent__intro'), { opacity: 0, y: 16 }, { opacity: 1, y: 0, duration: 0.12, ease: EASE.ui }, 0.77);
  fromTo(q('.descent__actions'), { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: 0.1, ease: EASE.ui }, 0.79);
}

export function Descent() {
  return (
    <ScrollFilm
      className="descent"
      labelledBy="descent-title"
      length={300}
      passLength={70}
      segments={SEGMENTS}
      warm={12}
      build={build}
      poster={{
        src: HERO_POSTER.landscape,
        portraitSrc: HERO_POSTER.portrait,
        alt: `${property.name} from the air: a broad brown hipped roof and a columned upper veranda, with palms and the neighbourhood beyond.`,
        priority: true,
      }}
    >
      <div className="descent__scrim descent__scrim--top" aria-hidden="true" />
      <div className="descent__scrim descent__scrim--bottom" aria-hidden="true" />
      <h1 id="descent-title" className="descent__title">
        <span className="visually-hidden">{property.name}</span>
        <span className="descent__lockup" aria-hidden="true">
          <span className="descent__pre">
            <span>De</span>
          </span>
          <span className="descent__name">
            {NAME.map((l, i) => (
              <span className="descent__letter" key={i} style={{ ['--d' as string]: NAME_WAVE[i] }}>
                <span>{l}</span>
              </span>
            ))}
          </span>
          <span className="descent__post">
            <span>Memorial Lodge · {property.country}</span>
          </span>
        </span>
      </h1>
      <div className="descent__rest">
        <p className="descent__tagline">
          <Line>A gracious arrival.</Line>
          <Line>A memorable stay.</Line>
        </p>
        <p className="descent__intro">Arrive from the sky, then come in through the gate.</p>
        <div className="descent__actions">
          <a className="btn btn--primary" href="#plan">
            Enquire about a stay
            <Arrow />
          </a>
          <a className="text-link descent__explore" href="#approach">
            Begin the approach
          </a>
        </div>
      </div>
      <p className="descent__cue" aria-hidden="true">
        <span>Scroll to arrive</span>
        <span className="descent__cue-line" />
      </p>
    </ScrollFilm>
  );
}
