'use client';

import { EASE } from '@/lib/gsap';
import { arrive, Line, ScrollFilm, still, type BuildContext, type FilmSegment, type Timeline } from '../ScrollFilm';

const SEGMENTS: readonly FilmSegment[] = [
  { clip: 'aerial-orbit', from: 0, to: 0.5 },
  // No dissolve: the chapter wipes this film in (see handOver). It lands at 0.8, so the wall
  // trace, which is drawn over its last frame, has finished by 0.9.
  { clip: 'top-down', from: 0.46, to: 0.8, fade: 0 },
];

/**
 * The orbit hands over to the top-down film as a wipe that rises from the foot of the frame
 * (the way the ground comes up as the camera tilts), not as a double exposure. It takes as
 * long as the two films overlap. Returns where it finishes.
 */
function handOver({ fromTo, q, spans }: BuildContext): number | null {
  const [orbit, down] = spans;
  if (!orbit || !down) return null;
  const duration = Math.max(0.02, orbit.to - down.from);
  fromTo(
    q('[data-film-layer="1"]'),
    { clipPath: 'inset(100% 0% 0% 0%)' },
    { clipPath: 'inset(0% 0% 0% 0%)', duration, ease: EASE.mask },
    down.from,
  );
  return down.from + duration;
}

/**
 * 06 · Above it all. A high orbit, then the camera tilts to look straight down,
 * and a gold line traces the compound wall like an architect's plan.
 * The trace is drawn in the frame's own coordinates (1280×720, cover-cropped like the canvas).
 */
function build(tl: Timeline, ctx: BuildContext) {
  const { copyIn, fromTo, q } = ctx;
  copyIn('.above__copy', 0.05);
  tl.to(q('.above__copy'), { opacity: 0, y: -32, duration: 0.08, ease: EASE.ui }, 0.4);
  // The wash is only there for the copy: it leaves with it, so the view from above is clean.
  tl.to(q('.chapter__scrim'), { opacity: 0, duration: 0.08 }, 0.4);
  const landed = handOver(ctx) ?? 0.5;
  // The top-down view keeps a caption from the moment it takes over to the end of the chapter.
  fromTo(q('.above__plan'), { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: 0.06, ease: EASE.ui }, landed);

  // A 2px line at any screen size: the drawing is scaled like the film (cover), so the scale
  // is divided back out. (vector-effect would also rescale the dashes the draw relies on.)
  const svg = q('.trace')[0];
  const hairline = () => {
    const box = svg?.getBoundingClientRect();
    const scale = box ? Math.max(box.width / 1280, box.height / 720) : 1;
    return 2 / (scale || 1);
  };
  tl.set(q('.trace__line, .trace__node'), { strokeWidth: hairline }, 0);
  // The two wall runs draw as one pen stroke: the second starts before the first lands.
  fromTo(q('.trace__line'), { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 0.08, stagger: 0.02, ease: EASE.mask }, 0.8);
  // The corner marks are decoration: they land together as the drawing finishes, by fading.
  fromTo(q('.trace__node'), { opacity: 0, scale: 0.9 }, { opacity: 1, scale: 1, duration: 0.04, ease: EASE.ui, transformOrigin: '50% 50%' }, 0.87);
}

/**
 * Phones: the frame opens on the high orbit, the copy rises and stays while the camera tilts
 * to look straight down, and a small "Plan view" label marks the top-down film once it has
 * wiped in. (The wall trace stays on desktop: an upright crop cuts the walls off.)
 */
function buildPass(_tl: Timeline, ctx: BuildContext) {
  arrive(ctx);
  ctx.copyIn('.above__copy', ctx.pin.start - 0.03, 0.6);
  const landed = handOver(ctx);
  if (landed !== null) {
    ctx.fromTo(ctx.q('.above__plan'), { opacity: 0, y: 8 }, { opacity: 1, y: 0, duration: 0.05, ease: EASE.ui }, landed);
  }
}

// Measured on the last frame of top-down (the tops of the wall's piers), 2026-12-13.
const WALL_A = 'M289 720 L122 211 L243 178';
const WALL_B = 'M881 0 L1264 559 L922 720';
const NODES = [
  [122, 211],
  [1264, 559],
] as const;

export function AboveItAll() {
  return (
    <ScrollFilm
      id="above"
      className="above"
      labelledBy="above-title"
      length={180}
      passLength={155}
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
        <h2 id="above-title" className="chapter__title">
          <Line>The whole compound</Line>
          <Line>within its walls.</Line>
        </h2>
        <p className="chapter__text">As a drone would see it. These aerial views are renderings, made from a photograph of the lodge.</p>
      </div>
      <p className="above__plan" aria-hidden="true">
        <span className="eyebrow">Plan view</span>
        <span className="above__plan-note">The wall, traced over the rendering.</span>
      </p>
    </ScrollFilm>
  );
}
