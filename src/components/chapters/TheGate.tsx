'use client';

import { useCallback, useEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react';
import { backArt, frontArt, groundClip, lampArt, leafArt } from '@/lib/gate/art';
import { CLOSER, LEAF, OPEN, VIEW, lampAt, leafAt, swingArc, type PartId } from '@/lib/gate/model';
import { useMotion } from '@/lib/motion';
import { headerOffset } from '@/lib/scene';
import { useReveal } from '@/lib/useReveal';
import { Line } from '../ScrollFilm';

const PARTS: readonly { id: PartId; name: string; note: string }[] = [
  { id: 'lamp', name: 'The lamps', note: 'An egg of amber glass on each post, the bulb showing through.' },
  { id: 'cap', name: 'The caps', note: 'Three rounded mouldings under each lamp.' },
  { id: 'ornament', name: 'The scrollwork', note: 'Gold leaves on black iron, mirrored four ways.' },
  { id: 'spears', name: 'The spearheads', note: 'Gilded points along the top.' },
];

const centre = { x: VIEW.x + VIEW.w / 2, y: VIEW.y + VIEW.h / 2 };
const lamps = [lampAt('left'), lampAt('right')] as const;

/** Where the drawing is held for a part (or whole), as a transform every close-up can ease between. */
function camera(part: PartId | null): string {
  const [x, y] = part ? CLOSER[part].at : [centre.x, centre.y];
  const zoom = part ? CLOSER[part].zoom : 1;
  return `translate(${centre.x}px, ${centre.y}px) scale(${zoom}) translate(${-x}px, ${-y}px)`;
}

/**
 * 04 · The gate. The entrance as a measured drawing, in place of more views of the house: the leaf
 * swings on its hinges, the lamps turn the afternoon to evening, and each of its details can be
 * looked at closely. The first time it is seen it opens and lights itself; after that it belongs to
 * the visitor. With motion off it stands open in daylight and every control still works, at once.
 */
export function TheGate() {
  const ref = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const faceRef = useRef<SVGGElement>(null);
  const topRef = useRef<SVGPathElement>(null);
  const edgeRef = useRef<SVGPathElement>(null);
  const shadeRef = useRef<SVGRectElement>(null);
  const footRef = useRef<SVGPathElement>(null);
  const swing = useRef({ angle: OPEN, speed: 0, target: OPEN, frame: 0, last: 0 });
  const drag = useRef<{ id: number; x: number; from: number; moved: boolean } | null>(null);
  /** Set by the visitor's first touch: the drawing stops doing anything by itself. */
  const taken = useRef(false);
  const [open, setOpen] = useState(true);
  const [lit, setLit] = useState(false);
  const [part, setPart] = useState<PartId | null>(null);
  const { ready, enabled } = useMotion();
  useReveal(ref, 0.2);

  const draw = useCallback((angle: number) => {
    const at = leafAt(angle);
    faceRef.current?.setAttribute('transform', at.face);
    topRef.current?.setAttribute('d', at.top);
    edgeRef.current?.setAttribute('d', at.edge);
    edgeRef.current?.setAttribute('visibility', at.edgeShown ? 'visible' : 'hidden');
    shadeRef.current?.setAttribute('opacity', String(Math.min(0.6, at.shade * 1.4)));
    footRef.current?.setAttribute('d', at.foot);
  }, []);

  /** A heavy leaf on good hinges: a spring with no bounce, which keeps its speed when redirected. */
  const swingTo = useCallback(
    (target: number, atOnce = false) => {
      const s = swing.current;
      s.target = target;
      if (atOnce) {
        cancelAnimationFrame(s.frame);
        s.frame = 0;
        s.angle = target;
        s.speed = 0;
        draw(target);
        return;
      }
      if (s.frame) return;
      s.last = performance.now();
      const tick = (now: number) => {
        let left = Math.min(0.064, (now - s.last) / 1000);
        s.last = now;
        while (left > 0) {
          const dt = Math.min(0.008, left);
          s.speed += ((s.target - s.angle) * 16 - s.speed * 8) * dt;
          s.angle += s.speed * dt;
          left -= dt;
        }
        if (Math.abs(s.target - s.angle) < 0.05 && Math.abs(s.speed) < 0.1) {
          s.angle = s.target;
          s.speed = 0;
          s.frame = 0;
        } else s.frame = requestAnimationFrame(tick);
        draw(s.angle);
      };
      s.frame = requestAnimationFrame(tick);
    },
    [draw],
  );

  useEffect(() => () => cancelAnimationFrame(swing.current.frame), []);

  // The first sight of it: shut, then it opens, and the lamps come on.
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage || !ready || !enabled || taken.current || !('IntersectionObserver' in window)) return;
    const { top, bottom } = stage.getBoundingClientRect();
    if (top < window.innerHeight && bottom > 0) return; // already on screen: leave it as it is
    swingTo(0, true);
    setOpen(false);
    let timer = 0;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        io.disconnect();
        if (taken.current) return;
        taken.current = true;
        swingTo(OPEN);
        setOpen(true);
        timer = window.setTimeout(() => setLit(true), 900);
      },
      // When it reaches the middle of the screen, however short the screen is.
      { rootMargin: '-45% 0px -45% 0px' },
    );
    io.observe(stage);
    return () => {
      io.disconnect();
      window.clearTimeout(timer);
    };
  }, [ready, enabled, swingTo]);

  const setGate = (next: boolean) => {
    taken.current = true;
    setOpen(next);
    setPart(null);
    swingTo(next ? OPEN : 0, !enabled);
  };

  const look = (id: PartId) => {
    taken.current = true;
    const next = part === id ? null : id;
    setPart(next);
    if (next === 'lamp') setLit(true);
    // On a phone the list sits under the drawing: bring the drawing back if it has gone off the top.
    const top = stageRef.current?.getBoundingClientRect().top ?? 0;
    const clear = headerOffset();
    if (next && top < clear && window.innerWidth < 1024) window.scrollBy({ top: top - clear, behavior: enabled ? 'smooth' : 'instant' });
    swingTo((next ? CLOSER[next].angle : undefined) ?? (open ? OPEN : 0), !enabled);
  };

  /* Pushing the leaf by hand. A press without a drag works it like the button. */
  const onDown = (event: ReactPointerEvent<SVGGElement>) => {
    if (drag.current || part || event.button !== 0) return;
    drag.current = { id: event.pointerId, x: event.clientX, from: swing.current.angle, moved: false };
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const onMove = (event: ReactPointerEvent<SVGGElement>) => {
    const d = drag.current;
    if (!d || d.id !== event.pointerId) return;
    const dx = event.clientX - d.x;
    if (!d.moved && Math.abs(dx) < 5) return;
    d.moved = true;
    taken.current = true;
    const unit = (event.currentTarget.ownerSVGElement?.getBoundingClientRect().width ?? VIEW.w) / VIEW.w;
    swingTo(Math.min(OPEN, Math.max(0, d.from + (dx / unit / LEAF.w) * 80)), !enabled);
  };
  const onUp = (event: ReactPointerEvent<SVGGElement>) => {
    const d = drag.current;
    if (!d || d.id !== event.pointerId) return;
    drag.current = null;
    if (event.type === 'pointercancel' && !d.moved) return;
    setGate(d.moved ? swing.current.target > OPEN / 2 : !open);
  };

  const start = leafAt(OPEN);

  return (
    <section ref={ref} id="gate" className="maquette" data-lit={lit ? '' : undefined} data-part={part ?? undefined} aria-labelledby="gate-title">
      <div className="maquette__grid">
        <div className="maquette__head">
          <h2 id="gate-title" className="display maquette__title">
            <Line>Crafted</Line>
            <Line>in gold.</Line>
          </h2>
          <p className="maquette__text">
            Amber lamps crown the gateposts. Gold ornament climbs the dark gate. The small things you notice first.
          </p>
        </div>

        {/* While looking closely, a press anywhere on the drawing steps back (the list does the same from the keyboard). */}
        <div className="maquette__stage" ref={stageRef} onClick={part ? () => look(part) : undefined}>
          <svg
            className="maquette__art"
            viewBox={`${VIEW.x} ${VIEW.y} ${VIEW.w} ${VIEW.h}`}
            role="img"
            aria-label="Drawing of the lodge's gate: two square posts with moulded caps, an amber egg-shaped lamp on each, and a black iron gate with gold scrollwork and spearheads between them."
          >
            <defs>
              <pattern id="gate-mesh" width="3" height="3" patternUnits="userSpaceOnUse">
                <rect className="mesh" width="3" height="3" />
                <circle className="mesh-hole" cx="1.5" cy="1.5" r=".85" />
              </pattern>
              <pattern id="gate-quilt" width="14" height="10.5" patternUnits="userSpaceOnUse">
                <path className="quilt-a" d="M0 0H14L7 5.25ZM0 10.5H14L7 5.25Z" />
                <path className="quilt-b" d="M0 0V10.5L7 5.25Z" />
                <path className="quilt-c" d="M14 0V10.5L7 5.25Z" />
                <path className="quilt-line" d="M0 0L14 10.5M14 0L0 10.5" />
              </pattern>
              <radialGradient id="gate-pool">
                <stop offset="0" stopColor="#f2b65a" stopOpacity=".62" />
                <stop offset=".5" stopColor="#d98f3d" stopOpacity=".22" />
                <stop offset="1" stopColor="#d98f3d" stopOpacity="0" />
              </radialGradient>
              <radialGradient id="gate-glow">
                <stop offset="0" stopColor="#ffd78a" stopOpacity=".85" />
                <stop offset=".16" stopColor="#f6b557" stopOpacity=".5" />
                <stop offset=".45" stopColor="#dd8f3c" stopOpacity=".16" />
                <stop offset="1" stopColor="#dd8f3c" stopOpacity="0" />
              </radialGradient>
              <linearGradient id="gate-fall" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#f2b65a" stopOpacity=".5" />
                <stop offset="1" stopColor="#f2b65a" stopOpacity="0" />
              </linearGradient>
              <clipPath id="gate-ground">
                <path d={groundClip} />
              </clipPath>
            </defs>
            <g className="maquette__camera" style={{ transform: camera(part) } as CSSProperties}>
              <g dangerouslySetInnerHTML={{ __html: backArt }} />
              <path className="swing-arc" d={swingArc()} />
              <path ref={footRef} className="swing-foot" d={start.foot} />
              <g transform={`translate(${lamps[1].join(' ')})`} className="lamp lamp--right" dangerouslySetInnerHTML={{ __html: lampArt }} />
              <g className="leaf" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
                <path ref={topRef} className="iron-top" d={start.top} />
                <path ref={edgeRef} className="iron-top" d={start.edge} visibility="hidden" />
                <g ref={faceRef} transform={start.face}>
                  <g dangerouslySetInnerHTML={{ __html: leafArt }} />
                  <rect ref={shadeRef} className="leaf__shade" width={LEAF.w} height={LEAF.h} opacity={Math.min(0.6, start.shade * 1.4)} />
                </g>
              </g>
              {/* Lifts away for a close look at the leaf behind it. */}
              <g className="near">
                <g dangerouslySetInnerHTML={{ __html: frontArt }} />
                <g transform={`translate(${lamps[0].join(' ')})`} className="lamp" dangerouslySetInnerHTML={{ __html: lampArt }} />
              </g>
              {lamps.map(([x, y], i) => (
                <circle key={x} className={`glow ${i ? 'glow--right' : 'near'}`} cx={x} cy={y - 14} r="92" fill="url(#gate-glow)" />
              ))}
              {lamps.map(([x, y]) => (
                <circle key={x} className="lamp-hit" cx={x} cy={y - 14} r="24" onClick={part ? undefined : () => { taken.current = true; setLit((v) => !v); }} />
              ))}
            </g>
          </svg>
        </div>

        <div className="maquette__panel">
          <ul className="maquette__parts" aria-label="Look closer">
            {PARTS.map((p) => (
              <li key={p.id}>
                <button type="button" aria-pressed={part === p.id} onClick={() => look(p.id)}>
                  <span className="maquette__part-name">{p.name}</span>
                  <span className="maquette__part-note">{p.note}</span>
                  <svg className="maquette__part-sign" width="14" height="14" viewBox="0 0 14 14" aria-hidden="true" focusable="false">
                    <path d="M1 7h12" />
                    <path d="M7 1v12" />
                  </svg>
                </button>
              </li>
            ))}
          </ul>
          <div className="maquette__switches">
            <button type="button" className="btn maquette__btn" onClick={() => setGate(!open)}>
              {open ? 'Close the gate' : 'Open the gate'}
            </button>
            <button type="button" className="btn maquette__btn" onClick={() => { taken.current = true; setLit(!lit); }}>
              {lit ? 'Put out the lamps' : 'Light the lamps'}
            </button>
          </div>
          <p className="maquette__credit">Drawn from a photograph of the lodge, not to scale.</p>
        </div>
      </div>
    </section>
  );
}
