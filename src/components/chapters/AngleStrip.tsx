'use client';

import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { watchNear } from '@/lib/framePlayer';
import { loadGsap } from '@/lib/gsap';
import { requestScrollRefresh, useSceneMode } from '@/lib/scene';
import { useReveal } from '@/lib/useReveal';
import { Line } from '../ScrollFilm';

/** The views the films above do not show. `preview` is the picture at 24px wide, shown until it loads. */
const VIEWS = [
  { name: 'veranda', caption: 'Veranda', alt: 'The columned upper veranda behind the gateposts.',
    preview: '/9j/4AAQSkZJRgABAgAASABIAAD//gAQTGF2YzYxLjE5LjEwMAD/2wBDAAgSEhUSFRgYGBgYGB0bHR4eHh0dHR0eHh4gICAmJiYgICAeHiAgJCQmJikqKScnJicqKi0tLTY2MzM/P0FNTV3/xABoAAEBAQEAAAAAAAAAAAAAAAAEBQcGAQEBAAAAAAAAAAAAAAAAAAABAhAAAgADBQYHAQAAAAAAAAAAAQIAIRExAwQTEkEyYSIFI2KxgvDxUxRREQEBAQEAAAAAAAAAAAAAAAAAAREx/8AAEQgADQAYAwEiAAIRAAMRAP/aAAwDAQACEQMRAD8Asv1S9DEZS1W2pko+YCepl2GYBIHdoDbbAv0ZgxVUTttpkJnmM2O2OZbFk3xGXd8obYZmhmZ8BKK5R2Nbw2LW8NF16vENnAzi7mN/T79MZYzGiFToqV3ZWny4Q/ufa0O2jH//2Q==' },
  { name: 'aerial-side', caption: 'Side elevation', alt: 'The side of the lodge from the air, with the boundary wall below.',
    preview: '/9j/4AAQSkZJRgABAgAASABIAAD//gAQTGF2YzYxLjE5LjEwMAD/2wBDAAgSEhUSFRgYGBgYGB0bHR4eHh0dHR0eHh4gICAmJiYgICAeHiAgJCQmJikqKScnJicqKi0tLTY2MzM/P0FNTV3/xABkAAADAQEAAAAAAAAAAAAAAAAHBgUCBAEBAQEAAAAAAAAAAAAAAAAAAQMEEAACAQMBCAMBAAAAAAAAAAABAgMhABFRQWExIgShEhORsXIyEQEBAQAAAAAAAAAAAAAAAAARAAH/wAARCAANABgDASIAAhEAAxEA/9oADAMBAAIRAxEAPwCXCesdKHxqGHkcHh9W1qZVTnbJxXQnNwWBUK2TUDdsF7SZmcIdoPYXEcbQ5ml3SSS+uQ1/k7xkjtQWj++TSzHHGB0sg48jmv5Nj/wXQfFkt//Z' },
  { name: 'egg-lamps', caption: 'Gate lamps', alt: 'The two amber egg lamps on the gateposts.',
    preview: '/9j/4AAQSkZJRgABAgAASABIAAD//gAQTGF2YzYxLjE5LjEwMAD/2wBDAAgSEhUSFRgYGBgYGB0bHR4eHh0dHR0eHh4gICAmJiYgICAeHiAgJCQmJikqKScnJicqKi0tLTY2MzM/P0FNTV3/xABiAAEBAQEAAAAAAAAAAAAAAAAGBQIHAQEBAAAAAAAAAAAAAAAAAAACARAAAgEEAQMFAQAAAAAAAAAAAQIRMQMhABMSBXFTgfAiBEERAQEBAQEAAAAAAAAAAAAAAAABETEh/8AAEQgADQAYAwEiAAIRAAMRAP/aAAwDAQACEQMRAD8ARN3S2IPE+YK4Ar77NPcrV1gWUpXK5kzjGy/0XX5GXAAJFNJ85N8r0p9QRMVrXVtlHsdht30uIxUhzB/mRIOzOv5Gk7Vy5EBis1jxupueo2r1H//Z' },
  { name: 'aerial-rear', caption: 'From behind', alt: 'The back of the lodge and the compound from the air.',
    preview: '/9j/4AAQSkZJRgABAgAASABIAAD//gAQTGF2YzYxLjE5LjEwMAD/2wBDAAgSEhUSFRgYGBgYGB0bHR4eHh0dHR0eHh4gICAmJiYgICAeHiAgJCQmJikqKScnJicqKi0tLTY2MzM/P0FNTV3/xABiAAADAQAAAAAAAAAAAAAAAAADBQQGAQEBAAAAAAAAAAAAAAAAAAADBBAAAQMDBAEFAQAAAAAAAAAAAQIAEVEDEmExIRMEYiOxoSJSEQEBAQEAAAAAAAAAAAAAAAARAAIB/8AAEQgADQAYAwEiAAIRAAMRAP/aAAwDAQACEQMRAD8AoQu90JkRKawTxzAZQbikiSJGu+h0avy1nG2KR8Bg7V7T9ObL3lboz2dFUIuZEgwTUTFXl8/WXpPF903c/wBRbXxrju4uq3/AahAt/9k=' },
  { name: 'aerial-high', caption: 'Over the palms', alt: 'The lodge and its compound from high above, palms and rooftops around it.',
    preview: '/9j/4AAQSkZJRgABAgAASABIAAD//gAQTGF2YzYxLjE5LjEwMAD/2wBDAAgSEhUSFRgYGBgYGB0bHR4eHh0dHR0eHh4gICAmJiYgICAeHiAgJCQmJikqKScnJicqKi0tLTY2MzM/P0FNTV3/xABiAAEBAQEAAAAAAAAAAAAAAAADBAcGAQEBAAAAAAAAAAAAAAAAAAACAxAAAQQCAQUBAQEAAAAAAAAAASEDAhEAMRJBYRORcRQEIhEAAwEBAQAAAAAAAAAAAAAAACERUQEx/8AAEQgADQAYAwEiAAIRAAMRAP/aAAwDAQACEQMRAD8AOJedjEQmY1EXZ6ECkA6Yxi/AR4vEmN7uiDW8q/niJsNnVCWkJqHJT9xPFGwFKXv4mSiK3l8I3XneDg/1XArFQUKZwfk7T9ZtDjEPzTvYbmukopmV+OHf3hGsP//Z' },
] as const;

/** Degrees between neighbouring plates on the curved strip (32vw plates on an 86vw radius). */
const STEP = 23;

/** Phones tall enough to hold the heading and the row on one screen. */
const HOLDABLE = '(min-height: 620px)';

/** How far a plate at the edge of the screen swings away, in degrees. */
const CURVE = 30;

/**
 * Every view, on a curved strip.
 * - Desktop with motion: the plates sit on the inside of a cylinder. The section holds on
 *   screen while the page scroll turns it through every view, first to last, and it can be
 *   dragged. (On screens too short to hold it, it turns as the section passes instead.)
 * - Phones with motion: the section holds on screen and the page scroll carries the row
 *   sideways, one view at a time (it settles on the nearest). Each plate swings away on its
 *   inner edge as it leaves the centre, as on the inside of a curve. On screens too short to
 *   hold it, the row is swiped instead, with the same curve (CSS scroll-driven animation).
 * - Motion off: a flat row that snaps sideways.
 */
export function AngleStrip() {
  const ref = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const mode = useSceneMode();
  const [held, setHeld] = useState(false);
  useReveal(stageRef, 0.2);

  useEffect(() => {
    if (mode !== 'pass' && mode !== 'cinema') {
      setHeld(false);
      return;
    }
    const tall = window.matchMedia(HOLDABLE);
    const update = () => setHeld(tall.matches);
    update();
    tall.addEventListener('change', update);
    return () => tall.removeEventListener('change', update);
  }, [mode]);

  // All the pictures load as the section nears, so none turns into view as an empty plate.
  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    return watchNear(
      root,
      () =>
        root.querySelectorAll('img').forEach((img) => {
          img.fetchPriority = 'high'; // ahead of the film frames still coming in on a slow connection
          img.loading = 'eager';
        }),
      () => {},
      '300% 0px',
    );
  }, []);

  // Arrow keys turn the strip one view at a time: through the page scroll while it is held,
  // by scrolling the row itself otherwise.
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    const root = ref.current;
    if (!step || !root) return;
    event.preventDefault();
    if (held) {
      const run = root.offsetHeight - window.innerHeight;
      const top = root.getBoundingClientRect().top + window.scrollY;
      const gaps = mode === 'cinema' ? VIEWS.length - 3 : VIEWS.length - 1;
      const at = Math.round(((window.scrollY - top) / run) * gaps) + step;
      window.scrollTo({ top: top + (Math.min(gaps, Math.max(0, at)) / gaps) * run, behavior: 'smooth' });
    } else {
      event.currentTarget.scrollBy({ left: step * event.currentTarget.clientWidth * 0.8, behavior: 'smooth' });
    }
  };

  // Desktop: the cylinder.
  useEffect(() => {
    const root = ref.current;
    if (!root || mode !== 'cinema') return;
    let dead = false;
    let cleanup = () => {};
    void loadGsap().then(({ gsap }) => {
      if (dead) return;
      const ring = root.querySelector<HTMLElement>('.strip__ring');
      const viewport = root.querySelector<HTMLElement>('.strip__viewport');
      if (!ring || !viewport) return;
      const plates = Array.from(root.querySelectorAll<HTMLElement>('.strip__plate'));
      const radius = () => window.innerWidth * 0.86;
      const turn = { scroll: 0, drag: 0 };
      // Plates turned far round the cylinder would pass behind the camera: fade them out by 75°.
      const apply = () => {
        const angle = turn.scroll + turn.drag;
        gsap.set(ring, { z: radius(), rotationY: angle });
        plates.forEach((plate, i) => {
          const off = Math.abs(angle - i * STEP);
          plate.style.opacity = String(Math.max(0, Math.min(1, (75 - off) / 22)));
          plate.style.visibility = off > 75 ? 'hidden' : '';
        });
      };
      const bar = root.querySelector<HTMLElement>('.strip__progress span');
      if (held) root.dataset.held = '';
      // Held: from the first view just left of centre to the last just right of it, so every
      // view crosses the screen. Not held: a shorter turn while the section passes.
      const from = held ? STEP : STEP * 1.5;
      const to = held ? STEP * (VIEWS.length - 2) : STEP * (VIEWS.length - 2.5);
      const ctx = gsap.context(() => {
        gsap.fromTo(
          turn,
          { scroll: from },
          {
            scroll: to,
            ease: 'none',
            onUpdate: () => {
              apply();
              if (bar) gsap.set(bar, { scaleX: 1 / VIEWS.length + (1 - 1 / VIEWS.length) * ((turn.scroll - from) / (to - from)) });
            },
            // Either way it has stopped turning by the time the next section moves.
            scrollTrigger: held
              ? { trigger: root, start: 'top top', end: 'bottom bottom', scrub: 0.8, invalidateOnRefresh: true }
              : { trigger: root, start: 'top bottom', end: 'bottom bottom', scrub: 0.8, invalidateOnRefresh: true },
          },
        );
      }, root);
      apply();

      // Drag to turn the strip; it eases back toward the scroll position when released.
      const dragTo = gsap.quickTo(turn, 'drag', { duration: 0.6, ease: 'power3.out', onUpdate: apply });
      let startX = 0;
      let startDrag = 0;
      let pointer: number | null = null;
      const onDown = (e: PointerEvent) => {
        if (pointer !== null) return; // a second finger mid-drag would make the strip jump
        pointer = e.pointerId;
        startX = e.clientX;
        startDrag = turn.drag;
        viewport.setPointerCapture(e.pointerId);
        viewport.dataset.dragging = 'true';
      };
      const onMove = (e: PointerEvent) => {
        if (pointer !== e.pointerId) return;
        // Free up to two plates either way, then friction rather than a wall: past the limit the
        // strip gives less the further it is pulled, approaching (but never reaching) 3.2 plates.
        const limit = STEP * 2;
        const give = STEP * 1.2;
        const raw = startDrag - (e.clientX - startX) * 0.06;
        const over = Math.abs(raw) - limit;
        dragTo(over <= 0 ? raw : Math.sign(raw) * (limit + (over * give) / (over + give)));
      };
      const onUp = (e: PointerEvent) => {
        if (pointer !== e.pointerId) return;
        pointer = null;
        delete viewport.dataset.dragging;
        dragTo(0);
      };
      viewport.addEventListener('pointerdown', onDown);
      viewport.addEventListener('pointermove', onMove);
      viewport.addEventListener('pointerup', onUp);
      viewport.addEventListener('pointercancel', onUp);
      window.addEventListener('resize', apply);
      requestScrollRefresh();

      cleanup = () => {
        ctx.revert();
        delete root.dataset.held;
        if (bar) gsap.set(bar, { clearProps: 'transform' });
        gsap.killTweensOf(turn);
        gsap.set(ring, { clearProps: 'transform' });
        plates.forEach((plate) => {
          plate.style.opacity = '';
          plate.style.visibility = '';
        });
        viewport.removeEventListener('pointerdown', onDown);
        viewport.removeEventListener('pointermove', onMove);
        viewport.removeEventListener('pointerup', onUp);
        viewport.removeEventListener('pointercancel', onUp);
        window.removeEventListener('resize', apply);
        requestScrollRefresh();
      };
    });
    return () => {
      dead = true;
      cleanup();
    };
  }, [mode, held]);

  // Phones: held on screen, the page scroll carries the row sideways.
  useEffect(() => {
    const root = ref.current;
    if (!root || mode !== 'pass' || !held) return;
    let dead = false;
    let cleanup = () => {};
    void loadGsap().then(({ gsap }) => {
      if (dead) return;
      const viewport = root.querySelector<HTMLElement>('.strip__viewport');
      const ring = root.querySelector<HTMLElement>('.strip__ring');
      const bar = root.querySelector<HTMLElement>('.strip__progress span');
      const plates = Array.from(root.querySelectorAll<HTMLElement>('.strip__plate'));
      const figures = plates.map((p) => p.querySelector('figure')).filter((f): f is HTMLElement => Boolean(f));
      if (!viewport || !ring || plates.length < 2 || figures.length !== plates.length) return;

      // Plate centres along the row (layout positions: the transform never changes them).
      let centres: number[] = [];
      let middle = 0;
      let reach = 1;
      const measure = () => {
        middle = viewport.clientWidth / 2;
        reach = (viewport.clientWidth + plates[0].offsetWidth) / 2;
        centres = plates.map((p) => p.offsetLeft + p.offsetWidth / 2);
      };
      const travel = () => centres[centres.length - 1] - centres[0];
      const row = { x: 0 };
      // -1 leaving at the left edge, 0 centred, 1 arriving at the right edge.
      const curve = () => {
        figures.forEach((figure, i) => {
          const t = Math.max(-1, Math.min(1, (centres[i] + row.x - middle) / reach));
          figure.style.transformOrigin = t > 0 ? '0% 50%' : '100% 50%';
          figure.style.transform = `perspective(800px) rotateY(${(-CURVE * t).toFixed(2)}deg)`;
          figure.style.opacity = String(1 - 0.3 * Math.abs(t));
        });
      };
      measure();
      root.dataset.held = '';
      const ctx = gsap.context(() => {
        gsap.fromTo(
          row,
          { x: 0 },
          {
            x: () => -travel(),
            ease: 'none',
            onUpdate: () => {
              gsap.set(ring, { x: row.x });
              if (bar) gsap.set(bar, { scaleX: (plates.length - 1 > 0 ? -row.x / travel() : 0) * (1 - 1 / plates.length) + 1 / plates.length });
              curve();
            },
            scrollTrigger: {
              trigger: root,
              start: 'top top',
              end: 'bottom bottom',
              scrub: 0.4,
              invalidateOnRefresh: true,
              onRefreshInit: measure,
              // Come to rest with the nearest view in the centre (where it stopped, not where a
              // flick was heading, so it never skips views).
              snap: {
                snapTo: 1 / (plates.length - 1),
                inertia: false,
                duration: { min: 0.2, max: 0.6 },
                delay: 0.1,
                ease: 'power2.inOut',
              },
            },
          },
        );
      }, root);
      curve();
      if (bar) gsap.set(bar, { scaleX: 1 / plates.length });
      requestScrollRefresh();

      cleanup = () => {
        ctx.revert();
        delete root.dataset.held;
        gsap.set(ring, { clearProps: 'transform' });
        if (bar) gsap.set(bar, { clearProps: 'transform' });
        figures.forEach((figure) => {
          figure.style.transform = '';
          figure.style.transformOrigin = '';
          figure.style.opacity = '';
        });
        requestScrollRefresh();
      };
    });
    return () => {
      dead = true;
      cleanup();
    };
  }, [mode, held]);

  const hint =
    mode === 'cinema'
      ? held
        ? 'Scroll or drag to turn.'
        : 'Drag to turn.'
      : mode === 'pass'
        ? held
          ? 'Scroll to turn.'
          : 'Swipe to turn.'
        : null;

  return (
    <section ref={ref} id="views" className="strip" data-mode={mode ?? 'still'} aria-labelledby="strip-title">
      <div className="strip__stage" ref={stageRef}>
        <div className="strip__head">
          <h2 id="strip-title" className="strip__title">
            <Line>Five more ways</Line>
            <Line>to look at it.</Line>
          </h2>
          <p className="strip__note">
            Renderings of the sides, the veranda and the gate lamps, from the same photograph.
            {hint ? <span className="strip__hint"> {hint}</span> : null}
          </p>
        </div>
        <div className="strip__viewport" role="group" aria-label="Views of the lodge" tabIndex={0} onKeyDown={onKeyDown}>
          <ul className="strip__ring">
            {VIEWS.map((v, i) => (
              <li className="strip__plate" key={v.name} style={{ ['--i' as string]: i, ['--step' as string]: `${STEP}deg` }}>
                <figure>
                  <img
                    src={`/media/stills/${v.name}-640.webp`}
                    srcSet={`/media/stills/${v.name}-640.webp 640w, /media/stills/${v.name}-1280.webp 1280w`}
                    sizes="(min-width: 1024px) 32vw, 78vw"
                    width={640}
                    height={360}
                    alt={v.alt}
                    loading="lazy"
                    decoding="async"
                    draggable={false}
                    style={{ backgroundImage: `url(data:image/jpeg;base64,${v.preview})` }}
                  />
                  <figcaption>{v.caption}</figcaption>
                </figure>
              </li>
            ))}
          </ul>
        </div>
        <div className="strip__progress" aria-hidden="true">
          <span />
        </div>
      </div>
    </section>
  );
}
