'use client';

import { EASE } from '@/lib/gsap';
import { arrive, Line, ScrollFilm, still, type BuildContext, type FilmSegment, type Timeline } from '../ScrollFilm';

const SEGMENTS: readonly FilmSegment[] = [
  { clip: 'aerial-orbit', from: 0, to: 0.5 },
  { clip: 'top-down', from: 0.46, to: 0.86, fade: 0.07 },
];

/**
 * 06 · Above it all. A high orbit, then the camera tilts to look straight down,
 * and a gold line traces the compound wall like an architect's plan.
 * The trace is drawn in the frame's own coordinates (1280×720, cover-cropped like the canvas).
 */
function build(tl: Timeline, { copyIn, fromTo, q }: BuildContext) {
  copyIn('.above__copy', 0.05);
  tl.to(q('.above__copy'), { opacity: 0, y: -32, duration: 0.1, ease: EASE.ui }, 0.42);
  // The two wall runs draw as one pen stroke: the second starts before the first lands.
  fromTo(q('.trace__line'), { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 0.1, stagger: 0.03, ease: EASE.mask }, 0.85);
  // The corner marks are decoration: they land together as the drawing finishes, by fading.
  fromTo(q('.trace__node'), { opacity: 0, scale: 0.9 }, { opacity: 1, scale: 1, duration: 0.04, ease: EASE.ui, transformOrigin: '50% 50%' }, 0.93);
  fromTo(q('.above__plan'), { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: 0.06, ease: EASE.ui }, 0.93);
}

/**
 * Phones: the frame opens on the high orbit, the copy rises and stays while the camera tilts
 * to look straight down. (The wall trace stays on desktop: an upright crop cuts the walls off.)
 */
function buildPass(_tl: Timeline, ctx: BuildContext) {
  arrive(ctx);
  ctx.copyIn('.above__copy', ctx.pin.start - 0.03, 0.6);
}

const WALL_A = 'M302 716 L124 212 L246 180';
const WALL_B = 'M848 2 L1262 548 L935 716';
const NODES = [
  [124, 212],
  [246, 180],
  [1262, 548],
] as const;

export function AboveItAll() {
  return (
    <ScrollFilm
      className="above"
      labelledBy="above-title"
      length={250}
      passLength={160}
      segments={SEGMENTS}
      build={build}
      buildPass={buildPass}
      poster={{
        ...still('overhead'),
        alt: 'The lodge from directly above: the hipped roof, a paved forecourt and the boundary wall around the compound.',
      }}
    >
      <div className="chapter__scrim chapter__scrim--left" aria-hidden="true" />
      <svg className="trace" viewBox="0 0 1280 720" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <path className="trace__line" d={WALL_A} pathLength={1} />
        <path className="trace__line" d={WALL_B} pathLength={1} />
        {NODES.map(([x, y]) => (
          <circle className="trace__node" key={`${x}-${y}`} cx={x} cy={y} r="5" />
        ))}
      </svg>
      <div className="chapter__copy above__copy">
        <p className="eyebrow">06 · Above it all</p>
        <h2 id="above-title" className="chapter__title">
          <Line>The whole compound,</Line>
          <Line>within its walls.</Line>
        </h2>
        <p className="chapter__text">A broad hipped roof, a paved forecourt and a boundary wall the whole way round.</p>
      </div>
      <p className="above__plan" aria-hidden="true">
        <span className="eyebrow">Plan view</span>
        <span>The compound wall, traced from above.</span>
      </p>
    </ScrollFilm>
  );
}
