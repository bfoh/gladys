'use client';

import { EASE } from '@/lib/gsap';
import { arrive, Line, ScrollFilm, still, type BuildContext, type FilmSegment, type Timeline } from '../ScrollFilm';

const SEGMENTS: readonly FilmSegment[] = [{ clip: 'over-the-wall', from: 0, to: 1, focus: { x: 0.5, y: 0.45 } }];

/** 04 · Over the wall, between the amber lamps, toward the veranda. Ends inside a gold frame. */
function build(tl: Timeline, { copyIn, fromTo, q }: BuildContext) {
  copyIn('.otw__copy', 0.06);
  tl.to(q('.otw__copy'), { opacity: 0, y: -32, duration: 0.1, ease: EASE.ui }, 0.62);
  fromTo(q('.chapter__media'), { clipPath: 'inset(0% 0% 0% 0%)' }, { clipPath: 'inset(9% 9% 9% 9%)', duration: 0.17, ease: EASE.mask }, 0.8);
  fromTo(q('.chapter__hairline'), { opacity: 0, scale: 1.16 }, { opacity: 1, scale: 1, duration: 0.17, ease: EASE.mask }, 0.8);
}

/**
 * Phones: the stage holds while the camera clears the wall. The frame opens as it arrives,
 * the copy rises in, then clears, and the picture draws into the gold frame that 05 opens from.
 */
function buildPass(tl: Timeline, ctx: BuildContext) {
  const { copyIn, fromTo, q, pin } = ctx;
  arrive(ctx);
  copyIn('.otw__copy', pin.start - 0.03, 0.6);
  tl.to(q('.otw__copy'), { opacity: 0, y: -24, duration: 0.05, ease: EASE.ui }, pin.end - 0.13);
  // Same property as the arrival's clip, so a plain fromTo (no early set) that starts from full bleed.
  tl.fromTo(
    q('.chapter__media'),
    { clipPath: 'inset(0% 0% 0% 0%)' },
    { clipPath: 'inset(9% 9% 9% 9%)', duration: 0.1, ease: EASE.mask, immediateRender: false },
    pin.end - 0.1,
  );
  fromTo(q('.chapter__hairline'), { opacity: 0, scale: 1.16 }, { opacity: 1, scale: 1, duration: 0.1, ease: EASE.mask }, pin.end - 0.1);
}

export function OverTheWall() {
  return (
    <ScrollFilm
      id="approach"
      className="otw"
      labelledBy="otw-title"
      length={200}
      passLength={140}
      segments={SEGMENTS}
      build={build}
      buildPass={buildPass}
      poster={{
        ...still('veranda'),
        alt: 'The upper veranda seen over the boundary wall: white-capped columns, a steel rail and an amber lamp on each gatepost.',
      }}
    >
      <div className="chapter__scrim chapter__scrim--left" aria-hidden="true" />
      <div className="chapter__hairline" aria-hidden="true" />
      <div className="chapter__copy otw__copy">
        <p className="eyebrow">04 · The approach</p>
        <h2 id="otw-title" className="chapter__title">
          <Line>Between the lamps,</Line>
          <Line>toward the veranda.</Line>
        </h2>
        <p className="chapter__text">
          Grey walls, a broad brown roof and a columned upper veranda, set back behind the boundary wall.
        </p>
      </div>
    </ScrollFilm>
  );
}
