'use client';

import { EASE, wave } from '@/lib/gsap';
import { property } from '@/lib/property';
import { frameSrc } from '@/lib/sequences';
import { Arrow } from '../Arrow';
import { Line, ScrollFilm, type BuildContext, type FilmSegment, type Timeline } from '../ScrollFilm';

/**
 * On desktop the camera lands at 0.86; on phones the clip is stretched over the whole hold.
 * The upright clip rises from the gate, so phones play it backwards: both come down from the sky.
 */
const SEGMENTS: readonly FilmSegment[] = [
  {
    // One clip for every screen: it starts on the high aerial view and ends on the lodge's own
    // photograph. Upright phones play a 3:4 crop of it (the `m` set).
    clip: 'hero-descent',
    from: 0,
    to: 0.86,
    focus: { x: 0.5, y: 0.6 },
  },
];

/** The opening frame of each version doubles as the poster, so the canvas takes over without a jump. */
export const HERO_POSTER = {
  landscape: frameSrc('hero-descent', 'd'),
  portrait: frameSrc('hero-descent', 'm'),
} as const;

const NAME = 'GLADYS'.split('');
/** Arrival delays per letter, in ms: the gaps shrink (80, 60, 45…) so the name rises as a wave. */
const NAME_WAVE = wave(NAME.length, 80).map((s) => `${Math.round(s)}ms`);

/** Where the camera is on the way down. They light in turn as the rail fills. */
const STOPS = ['From the sky', 'Over the roof', 'At the gate'] as const;

/**
 * The camera sinks beneath the name: the lockup rises and grows, as something overhead does,
 * while the letters part outward from the centre, all at once, gathering speed as they go.
 */
function nameAway({ q }: BuildContext, tl: Timeline, at: number, span: number, spread: number) {
  tl.to(q('.descent__pre, .descent__post'), { opacity: 0, y: -24, duration: span * 0.45, ease: EASE.ui }, at);
  tl.to(q('.descent__lockup'), { y: () => window.innerHeight * -0.14, scale: 1.28, duration: span, ease: 'power1.in' }, at);
  tl.to(
    q('.descent__letter'),
    {
      x: (i: number) => (i - (NAME.length - 1) / 2) * window.innerWidth * spread,
      yPercent: -40,
      duration: span,
      ease: 'power2.in',
    },
    at,
  );
  tl.to(q('.descent__letter'), { opacity: 0, duration: span * 0.5 }, at + span * 0.5);
}

/**
 * The rail: a gold line fills with the descent and each stop lights as the camera reaches
 * it, then dims as it passes. It leaves before the invitation arrives, so that has the sky.
 */
function rail({ fromTo, q }: BuildContext, tl: Timeline, from: number, to: number) {
  const stops = q('.descent__stop');
  const step = (to - from) / (stops.length - 1);
  fromTo(q('.descent__rail'), { opacity: 0, x: 12 }, { opacity: 1, x: 0, duration: 0.04, ease: EASE.ui }, from - 0.03);
  fromTo(q('.descent__rail-fill'), { scaleY: 0 }, { scaleY: 1, duration: to - from }, from);
  stops.forEach((stop, i) => {
    const reach = from + i * step;
    fromTo(stop, { opacity: 0.62 }, { opacity: 1, duration: 0.03 }, Math.max(from - 0.03, reach - 0.015));
    if (i < stops.length - 1) tl.to(stop, { opacity: 0.62, duration: 0.03 }, reach + step - 0.015);
  });
  tl.to(q('.descent__rail'), { opacity: 0, x: 12, duration: 0.05, ease: EASE.ui }, to + 0.005);
}

/**
 * Landing, as one wave: the gold rule wipes in (decoration), the two tagline lines rise
 * through their masks (lead), then the intro and the actions fade up a short way (support).
 * The gaps shrink (0.035, 0.026, 0.02). Everything has landed about 0.22 after `at`.
 */
function landing({ fromTo, q }: BuildContext, at: number) {
  const lines = q('.descent__tagline .rise > span');
  const starts = wave(lines.length + 2, 0.035).map((s) => at + 0.02 + s);
  fromTo(q('.descent__rule'), { scaleX: 0 }, { scaleX: 1, duration: 0.08, ease: EASE.mask }, at);
  lines.forEach((line, i) =>
    fromTo(line, { yPercent: 110 }, { yPercent: 0, duration: 0.16, ease: EASE.arrive }, starts[i]),
  );
  fromTo(q('.descent__intro'), { opacity: 0, y: 16 }, { opacity: 1, y: 0, duration: 0.1, ease: EASE.ui }, starts[lines.length]);
  fromTo(q('.descent__actions'), { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: 0.1, ease: EASE.ui }, starts[lines.length + 1]);
}

/**
 * 01 · Descent, desktop (fractions of the chapter, 340vh pinned):
 *   0.00–0.30  the name lifts away over the camera; the rail arrives and starts to fill
 *   0.30–0.56  the top scrim clears as the roof rises
 *   0.04–0.60  rail fills: from the sky → over the roof → at the gate; it leaves at 0.61
 *   0.66–0.88  landing wave: rule, tagline, intro, actions (the camera has landed at 0.86)
 *   0.88–1.00  held still, then the chapter goes
 */
function build(tl: Timeline, ctx: BuildContext) {
  const { q } = ctx;
  tl.to(q('.descent__cue'), { opacity: 0, duration: 0.04 }, 0);
  nameAway(ctx, tl, 0.02, 0.28, 0.06);
  rail(ctx, tl, 0.04, 0.6);
  tl.to(q('.descent__scrim--top'), { opacity: 0, duration: 0.26 }, 0.3);
  // The invitation lands on a soft wine wash down the left, so it reads over a bright sky.
  ctx.fromTo(q('.descent__scrim--bottom'), { opacity: 0 }, { opacity: 1, duration: 0.1 }, 0.6);
  landing(ctx, 0.66);
}

/**
 * Phones (170vh held from the top of the page, so the whole timeline is the hold). The same
 * story in a tall frame, the upright clip played backwards so the camera comes down from the
 * sky to the gate. The picture pushes in slowly as it sinks (which also hides the steps
 * between phone frames), and the invitation lands at the foot with its scrim.
 *   0.02–0.32  the name lifts away; the rail fills 0.04–0.56 and leaves
 *   0.54       the foot darkens for the copy
 *   0.60–0.82  landing wave
 *   0.82–1.00  held (the film settles on the gate)
 */
function buildPass(tl: Timeline, ctx: BuildContext) {
  const { q, fromTo } = ctx;
  tl.to(q('.descent__cue'), { opacity: 0, duration: 0.04 }, 0);
  fromTo(q('.chapter__poster, .chapter__layer'), { scale: 1 }, { scale: 1.1, duration: 0.82, ease: 'power1.inOut' }, 0);
  nameAway(ctx, tl, 0.02, 0.3, 0.07);
  rail(ctx, tl, 0.04, 0.56);
  tl.to(q('.descent__scrim--top'), { opacity: 0, duration: 0.2 }, 0.32);
  fromTo(q('.descent__scrim--bottom'), { opacity: 0 }, { opacity: 1, duration: 0.12 }, 0.54);
  landing(ctx, 0.6);
}

export function Descent() {
  return (
    <ScrollFilm
      className="descent"
      labelledBy="descent-title"
      length={340}
      passLength={170}
      segments={SEGMENTS}
      warm={12}
      build={build}
      buildPass={buildPass}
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
      <div className="descent__rail" aria-hidden="true">
        <span className="descent__rail-track">
          <span className="descent__rail-fill" />
        </span>
        <ol>
          {STOPS.map((stop, i) => (
            <li className="descent__stop" key={stop} style={{ ['--at' as string]: `${(i / (STOPS.length - 1)) * 100}%` }}>
              {stop}
            </li>
          ))}
        </ol>
      </div>
      <div className="descent__rest">
        <span className="descent__rule" aria-hidden="true" />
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
          <a className="text-link descent__explore" href="#evening">
            Step through the gate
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
