'use client';

import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { Leaf } from '@/lib/gate/leaf';
import { CLOSE, LAMPS, OPEN, SIZE, TALL, type Hour, type PartId } from '@/lib/gate/view';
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

const HOURS: readonly Hour[] = ['day', 'night'];
const percent = (v: number) => `${+(v * 100).toFixed(3)}%`;

/** Where the picture is held for a part (or whole), as a transform every close-up can ease between. */
function camera(part: PartId | null): string {
  const { at, zoom } = part ? CLOSE[part] : { at: [0.5, 0.5], zoom: 1 };
  return `translate(${percent((0.5 - at[0]) * zoom)}, ${percent((0.5 - at[1]) * zoom)}) scale(${zoom})`;
}

/** The place in the whole view that a close-up covers. */
function frame(part: PartId) {
  const { at, zoom } = CLOSE[part];
  const side = 1 / zoom;
  return { left: percent(at[0] - side / 2), top: percent(at[1] - (side * TALL) / 2), width: percent(side), height: percent(side * TALL) };
}

/** Phones ask for less than they show: the half-size set is sharp enough there, and the swing comes in the same size. */
const WIDTHS = '(min-width: 1024px) 60vw, (min-width: 700px) 100vw, 65vw';

const closeUp = (hour: Hour, part: PartId) => ({
  src: `/media/gate/${hour}-${part}-800.webp`,
  srcSet: `/media/gate/${hour}-${part}-800.webp 800w, /media/gate/${hour}-${part}-1400.webp 1400w`,
  sizes: '(min-width: 1024px) 60vw, 100vw',
});

/**
 * 04 · The gate. The lodge's own entrance, modelled in three.js and photographed there (scripts/gate), in
 * place of more views of the house: the leaf swings on its hinges, the lamps turn the afternoon to evening,
 * and each of its details can be looked at closely. The first time it is seen it opens and lights itself;
 * after that it belongs to the visitor. With motion off it stands open in daylight and every control still
 * works, at once.
 */
export function TheGate() {
  const ref = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const stills = useRef<Partial<Record<Hour, HTMLImageElement | null>>>({});
  const canvases = useRef<Partial<Record<Hour, HTMLCanvasElement | null>>>({});
  const leaves = useRef<Leaf[]>([]);
  const swing = useRef({ angle: OPEN, speed: 0, target: OPEN, frame: 0, last: 0 });
  const drag = useRef<{ id: number; x: number; from: number; moved: boolean } | null>(null);
  /** Set by the visitor's first touch: the gate stops doing anything by itself. */
  const taken = useRef(false);
  const [open, setOpen] = useState(true);
  const [lit, setLit] = useState(false);
  const [part, setPart] = useState<PartId | null>(null);
  /** The close-up whose sharper picture may show: the leaf stands right for it and the picture is in. */
  const [sharp, setSharp] = useState<PartId | null>(null);
  /** Every close-up looked at so far stays in the page, so going back to it is instant. */
  const [seen, setSeen] = useState<PartId[]>([]);
  const [near, setNear] = useState(false);
  const { ready, enabled } = useMotion();
  useReveal(ref, 0.2);

  const draw = useCallback((angle: number) => leaves.current.forEach((leaf) => leaf.turn(angle)), []);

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

  // The pictures of the swing are fetched as the section comes near.
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage || !('IntersectionObserver' in window)) return;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        io.disconnect();
        setNear(true);
      },
      { rootMargin: '150% 0px' },
    );
    io.observe(stage);
    return () => io.disconnect();
  }, []);

  // The first sight of it: shut, then it opens, and the lamps come on.
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage || !near || !ready) return;
    let gone = false;
    let timer = 0;
    let io: IntersectionObserver | undefined;
    const made = HOURS.flatMap((hour) => {
      const canvas = canvases.current[hour];
      const still = stills.current[hour];
      return canvas && still ? [new Leaf(canvas, still, hour)] : [];
    });
    leaves.current = made;
    draw(swing.current.angle);
    void (async () => {
      try {
        await made[0]?.load();
        void made[1]?.load().catch(() => {});
      } catch {
        return; // offline: it stays as it is, standing open
      }
      if (gone || !enabled || taken.current) return;
      const { top, bottom } = stage.getBoundingClientRect();
      if (top < window.innerHeight && bottom > 0) return; // already on screen: leave it as it is
      swingTo(0, true);
      setOpen(false);
      io = new IntersectionObserver(
        ([entry]) => {
          if (!entry.isIntersecting) return;
          io?.disconnect();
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
    })();
    return () => {
      gone = true;
      io?.disconnect();
      window.clearTimeout(timer);
      leaves.current = [];
      made.forEach((leaf) => leaf.destroy());
    };
  }, [near, ready, enabled, draw, swingTo]);

  // A close-up's own picture takes over once the view has arrived and the leaf has come to rest.
  useEffect(() => {
    if (!part) return;
    let timer = 0;
    const from = performance.now();
    const wait = () => {
      const { angle, target } = swing.current;
      const img = stageRef.current?.querySelector<HTMLImageElement>(`.gate-hour--${lit ? 'night' : 'day'} [data-close="${part}"]`);
      const there = !enabled || (performance.now() - from > 700 && Math.abs(angle - target) < 0.8);
      if (there && img?.complete && img.naturalWidth) setSharp(part);
      else timer = window.setTimeout(wait, 80);
    };
    timer = window.setTimeout(wait, 0);
    return () => window.clearTimeout(timer);
  }, [part, lit, enabled]);

  const setGate = (next: boolean) => {
    taken.current = true;
    setOpen(next);
    setPart(null);
    setSharp(null);
    swingTo(next ? OPEN : 0, !enabled);
  };

  const look = (id: PartId) => {
    taken.current = true;
    const next = part === id ? null : id;
    setPart(next);
    setSharp(null);
    if (next) setSeen((list) => (list.includes(next) ? list : [...list, next]));
    if (next === 'lamp') setLit(true);
    // On a phone the list sits under the picture: bring the picture back if it has gone off the top.
    const top = stageRef.current?.getBoundingClientRect().top ?? 0;
    const clear = headerOffset();
    if (next && top < clear && window.innerWidth < 1024) window.scrollBy({ top: top - clear, behavior: enabled ? 'smooth' : 'instant' });
    swingTo(next ? CLOSE[next].angle : open ? OPEN : 0, !enabled);
  };

  /* Pushing the leaf by hand. A press without a drag works it like the button. */
  const onDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (drag.current || part || event.button !== 0) return;
    drag.current = { id: event.pointerId, x: event.clientX, from: swing.current.angle, moved: false };
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const onMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || d.id !== event.pointerId) return;
    const dx = event.clientX - d.x;
    if (!d.moved && Math.abs(dx) < 5) return;
    d.moved = true;
    taken.current = true;
    // A push across the width of the leaf takes it all the way.
    const width = event.currentTarget.getBoundingClientRect().width || 1;
    swingTo(Math.min(OPEN, Math.max(0, d.from + (dx / width) * OPEN)), !enabled);
  };
  const onUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || d.id !== event.pointerId) return;
    drag.current = null;
    if (event.type === 'pointercancel' && !d.moved) return;
    setGate(d.moved ? swing.current.target > OPEN / 2 : !open);
  };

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

        {/* While looking closely, a press anywhere on the picture steps back (the list does the same from the keyboard). */}
        <div className="maquette__stage" ref={stageRef} onClick={part ? () => look(part) : undefined}>
          <div
            className="maquette__view"
            role="img"
            aria-label="The lodge's gate as a 3D model: two square posts with moulded caps, an amber egg-shaped lamp on each, and a black iron gate with gold scrollwork and spearheads between them."
          >
            <div className="maquette__camera" style={{ transform: camera(part) }}>
              {HOURS.map((hour) => (
                <div key={hour} className={`gate-hour gate-hour--${hour}`}>
                  <img
                    ref={(el) => void (stills.current[hour] = el)}
                    src={`/media/gate/${hour}-${SIZE[0] / 2}.webp`}
                    srcSet={`/media/gate/${hour}-${SIZE[0] / 2}.webp ${SIZE[0] / 2}w, /media/gate/${hour}-${SIZE[0]}.webp ${SIZE[0]}w`}
                    sizes={WIDTHS}
                    width={SIZE[0]}
                    height={SIZE[1]}
                    alt=""
                    loading="lazy"
                    decoding="async"
                    draggable={false}
                  />
                  <canvas ref={(el) => void (canvases.current[hour] = el)} hidden />
                  {PARTS.filter((p) => seen.includes(p.id)).map((p) => (
                    <img key={p.id} {...closeUp(hour, p.id)} data-close={p.id} data-on={sharp === p.id ? '' : undefined} className="gate-close" style={frame(p.id)} alt="" decoding="async" draggable={false} />
                  ))}
                </div>
              ))}
            </div>
            {part ? null : (
              <>
                <div className="gate-leaf" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} />
                {LAMPS.map(([x, y]) => (
                  <div key={x} className="gate-lamp" style={{ left: percent(x), top: percent(y) }} onClick={() => { taken.current = true; setLit((v) => !v); }} />
                ))}
              </>
            )}
          </div>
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
          <p className="maquette__credit">A 3D model made from a photograph of the lodge, not to scale.</p>
        </div>
      </div>
    </section>
  );
}
