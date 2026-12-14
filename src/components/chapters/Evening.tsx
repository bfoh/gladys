'use client';

import { EASE } from '@/lib/gsap';
import { Line, ScrollFilm, still, type BuildContext, type FilmSegment, type Timeline } from '../ScrollFilm';

const SEGMENTS: readonly FilmSegment[] = [
  { clip: 'gate-opens', from: 0, to: 0.3, cinemaOnly: true, focus: { x: 0.48, y: 0.5 } },
  { clip: 'day-to-night', from: 0.26, to: 0.96, fade: 0, focus: { x: 0.5, y: 0.62 } },
];

/** The gate lamps on the last frame of the film, in its own 1280x720 coordinates. */
const LAMPS = [
  [523, 467],
  [785, 485],
] as const;

/** Once night has fallen the lamps' glow is laid over the picture, where it breathes (CSS) while the page rests. */
function lamps({ fromTo, q }: Pick<BuildContext, 'fromTo' | 'q'>, at: number) {
  fromTo(q('.evening__lamps'), { opacity: 0 }, { opacity: 1, duration: 0.1 }, at);
}

/**
 * 02 · First light to last lamp. The gate swings open; the gap between its leaves widens
 * into a window onto the house, which goes from day through golden hour to blue dusk
 * while the page darkens from ivory to wine to deep wine and the lamps come on.
 */
function build(tl: Timeline, { copyIn, fromTo, q }: BuildContext) {
  // "Through the gate." is there from the first frame: the chapter arrives as a finished page.
  tl.to(q('.evening__gate'), { opacity: 0, duration: 0.05 }, 0.22);
  fromTo(q('[data-film-layer="1"]'), { clipPath: 'inset(0% 52% 0% 48%)' }, { clipPath: 'inset(0% 0% 0% 0%)', duration: 0.14, ease: EASE.mask }, 0.24);
  copyIn('.evening__a', 0.28);
  // "From first light" stays for the whole chapter, so the sentence is complete when "to the
  // last lamp." lands. The page darkens to wine quickly and the words turn ivory in one step
  // halfway, so they never sit in their own colour.
  tl.to(q('.evening__a .evening__line'), { color: '#f5efe6', duration: 0.004, ease: 'none' }, 0.553);
  fromTo(q('.evening__bg--wine'), { opacity: 0 }, { opacity: 1, duration: 0.1, ease: 'none' }, 0.5);
  fromTo(q('.evening__bg--deep'), { opacity: 0 }, { opacity: 1, duration: 0.18 }, 0.68);
  // Beside the picture the day goes down, from the first frame to the moment the second phrase lands.
  fromTo(q('.evening__fall-line'), { scaleY: 0.06 }, { scaleY: 1, duration: 0.82, ease: 'none' }, 0);
  fromTo(q('.evening__fall-sun'), { yPercent: -94 }, { yPercent: 0, duration: 0.82, ease: 'none' }, 0);
  copyIn('.evening__b', 0.8);
  lamps({ fromTo, q }, 0.84);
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
  lamps({ fromTo, q }, 0.88);
}

export function Evening() {
  return (
    <ScrollFilm
      id="evening"
      className="evening"
      labelledBy="evening-title"
      land={0.02}
      length={250}
      passLength={170}
      segments={SEGMENTS}
      build={build}
      buildPass={buildPass}
      backdrop={
        <div className="evening__bg" aria-hidden="true">
          <span className="evening__bg--wine" />
          <span className="evening__bg--deep" />
        </div>
      }
      onPicture={
        <svg className="evening__lamps" viewBox="0 0 1280 720" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
          <defs>
            <radialGradient id="lamp-glow">
              <stop offset="0" stopColor="#ffd9a0" stopOpacity="0.95" />
              <stop offset="0.18" stopColor="#ffb44a" stopOpacity="0.5" />
              <stop offset="0.5" stopColor="#ff9a2a" stopOpacity="0.14" />
              <stop offset="1" stopColor="#ff9a2a" stopOpacity="0" />
            </radialGradient>
          </defs>
          {LAMPS.map(([x, y]) => (
            <circle key={x} cx={x} cy={y} r="120" fill="url(#lamp-glow)" />
          ))}
        </svg>
      }
      poster={{
        ...still('night'),
        alt: 'The lodge at night: warm light in the veranda, the amber lamps lit on the gateposts and a deep blue sky.',
      }}
    >
      <div className="evening__gate" aria-hidden="true">
        <p>
          <Line>{'Through the\u00a0gate.'}</Line>
        </p>
      </div>
      <h2 id="evening-title" className="visually-hidden">
        From first light to the last lamp
      </h2>
      <div className="evening__a" aria-hidden="true">
        <p className="evening__line">
          <Line>{'From first\u00a0light'}</Line>
        </p>
      </div>
      <div className="evening__fall" aria-hidden="true">
        <span className="evening__fall-line" />
        <span className="evening__fall-sun" />
      </div>
      <div className="evening__b">
        <p className="evening__line" aria-hidden="true">
          <Line>{'to the last\u00a0lamp.'}</Line>
        </p>
      </div>
    </ScrollFilm>
  );
}
