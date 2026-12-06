'use client';

import { EASE } from '@/lib/gsap';
import { arrive, Line, ScrollFilm, still, type BuildContext, type FilmSegment, type Timeline } from '../ScrollFilm';

const SEGMENTS: readonly FilmSegment[] = [{ clip: 'drone-orbit', from: 0, to: 1, focus: { x: 0.5, y: 0.5 } }];

const PLATES = [
  // In the order the orbit reaches them: each plate is a frame of the film at about that point.
  { name: 'orbit-front-high', caption: 'Over the gate', at: 0.28 },
  { name: 'orbit-front', caption: 'Front elevation', at: 0.52 },
  // The last plate has landed by 0.86, well before the chapter lets go: it used to still be sliding in.
  { name: 'orbit-34', caption: 'Three-quarter', at: 0.76 },
] as const;

const TICKS = Array.from({ length: 72 }, (_, i) => i * 5);

/** Plum margin above and below the framed picture on desktop, in px. Keep in step with polish.css and OverTheWall. */
const FRAME_MARGIN = 40;

/** Desktop: the gold frame 04 closed into, centred under the fixed header. The chapter opens from it. */
function framed(root: HTMLElement): string {
  const header = parseFloat(getComputedStyle(root).getPropertyValue('--header-h-compact')) || 66;
  return `inset(${header + FRAME_MARGIN}px 9% ${FRAME_MARGIN}px 9%)`;
}

/** 05 · Every angle. The camera rises to roof height and arcs round to the front; a gold dial turns with it. */
function build(tl: Timeline, { copyIn, fromTo, gsap, q, root }: BuildContext) {
  fromTo(q('.chapter__media'), { clipPath: () => framed(root) }, { clipPath: 'inset(0px 0% 0px 0%)', duration: 0.12, ease: EASE.mask }, 0);
  fromTo(q('.chapter__hairline'), { opacity: 1, scale: 1 }, { opacity: 0, scale: 1.16, duration: 0.12, ease: EASE.mask }, 0);
  copyIn('.angles__copy', 0.08);
  fromTo(q('.ring'), { opacity: 0, y: 40 }, { opacity: 1, y: 0, duration: 0.12, ease: EASE.arrive }, 0.06);
  fromTo(q('.ring__dial'), { rotation: 0 }, { rotation: -90, duration: 1 }, 0);

  const readout = q('.ring__deg')[0];
  const turn = { deg: 0 };
  tl.to(turn, { deg: 90, duration: 1, onUpdate: () => {
    if (readout) readout.textContent = `${String(Math.round(turn.deg)).padStart(3, '0')}°`;
  } }, 0);

  q('.plate').forEach((plate, i) => {
    fromTo(plate, { xPercent: 130, opacity: 0, rotation: 4 }, { xPercent: 0, opacity: 1, rotation: 0, duration: 0.1, ease: EASE.arrive }, PLATES[i]?.at ?? 0.5);
  });
  gsap.set(q('.plate'), { transformOrigin: '100% 50%' });
}

/**
 * Phones: the stage arrives inside 04's gold frame and opens to full bleed as the frame
 * lifts away. While it holds, the copy rises and a gold readout counts the orbit round.
 */
function buildPass(tl: Timeline, ctx: BuildContext) {
  const { copyIn, fromTo, q, pin } = ctx;
  arrive(ctx, 'inset(9% 9% 9% 9%)');
  fromTo(q('.chapter__hairline'), { opacity: 1, scale: 1 }, { opacity: 0, scale: 1.16, duration: pin.start - 0.02, ease: EASE.mask }, 0.02);
  copyIn('.angles__copy', pin.start - 0.03, 0.6);
  fromTo(q('.ring__readout'), { opacity: 0, y: 8 }, { opacity: 1, y: 0, duration: 0.05, ease: EASE.ui }, pin.start);
  const readout = q('.ring__deg')[0];
  const turn = { deg: 0 };
  tl.to(turn, { deg: 90, duration: pin.end - pin.start, onUpdate: () => {
    if (readout) readout.textContent = `${String(Math.round(turn.deg)).padStart(3, '0')}°`;
  } }, pin.start);
}

export function EveryAngle() {
  return (
    <ScrollFilm
      id="lodge"
      className="angles"
      labelledBy="angles-title"
      length={300}
      passLength={160}
      segments={SEGMENTS}
      build={build}
      buildPass={buildPass}
      poster={{
        ...still('orbit-front'),
        alt: 'The front of the lodge at roof height: the hipped roof, the columned veranda across the upper floor and the gate below.',
      }}
    >
      <div className="chapter__scrim chapter__scrim--top" aria-hidden="true" />
      <div className="chapter__hairline" aria-hidden="true" />
      <div className="chapter__copy angles__copy">
        <p className="eyebrow">05 · The lodge</p>
        <h2 id="angles-title" className="chapter__title">
          <Line>Seen from</Line>
          <Line>every side.</Line>
        </h2>
        <p className="chapter__text">Rise to the roofline and circle from the gate to the full front of the house.</p>
      </div>

      <div className="ring" aria-hidden="true">
        <div className="ring__tilt">
          <div className="ring__dial">
            <svg viewBox="0 0 400 400">
              <circle cx="200" cy="200" r="196" />
              <circle cx="200" cy="200" r="172" className="ring__inner" />
              {TICKS.map((deg) => (
                <line
                  key={deg}
                  x1="200"
                  y1="4"
                  x2="200"
                  y2={deg % 30 === 0 ? 30 : 16}
                  transform={`rotate(${deg} 200 200)`}
                  className={deg % 90 === 0 ? 'ring__tick ring__tick--major' : 'ring__tick'}
                />
              ))}
            </svg>
          </div>
        </div>
        <p className="ring__readout">
          <span className="ring__deg">000°</span>
          <span className="ring__label">Orbit</span>
        </p>
      </div>

      <ul className="plates" aria-hidden="true">
        {PLATES.map((p) => (
          <li className="plate" key={p.name}>
            <img src={`/media/stills/${p.name}-640.webp`} width={640} height={360} alt="" loading="lazy" decoding="async" />
            <span>{p.caption}</span>
          </li>
        ))}
      </ul>
    </ScrollFilm>
  );
}
