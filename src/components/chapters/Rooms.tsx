'use client';

import { useEffect, useRef } from 'react';
import { LazyPlayer, watchNear } from '@/lib/framePlayer';
import { loadGsap } from '@/lib/gsap';
import { formatRate, rooms } from '@/lib/property';
import { clamp01, requestScrollRefresh, SELECT_ROOM_EVENT, useSceneMode } from '@/lib/scene';
import { sequence } from '@/lib/sequences';
import { useReveal } from '@/lib/useReveal';
import { Arrow } from '../Arrow';
import { Line } from '../ScrollFilm';

const pad = (n: number) => String(n).padStart(2, '0');
/** Where the sideways track starts and stops moving on the chapter's timeline. */
const TRACK = { from: 0.1, to: 0.92 } as const;

/**
 * 07 · Three ways to stay.
 * Desktop with motion: the stage pins and the rooms slide past sideways; each room's dolly
 * plays as its panel comes to the centre.
 * Phones with motion: a deck. Each room sticks under the header and the next slides up over
 * it while it steps back and dims; each picture settles and plays as its card arrives.
 * Reduced motion: the rooms stack.
 * Rates come from property-config.json; until they are set, each room reads "Rate on request".
 */
export function Rooms() {
  const ref = useRef<HTMLElement>(null);
  const headRef = useRef<HTMLDivElement>(null);
  const mode = useSceneMode();
  useReveal(headRef);

  useEffect(() => {
    const root = ref.current;
    if (!root || !mode || mode === 'still') return;
    let dead = false;
    const cleanups: (() => void)[] = [];
    const set = mode === 'cinema' ? 'd' : 'm';
    const panels = Array.from(root.querySelectorAll<HTMLElement>('.room'));
    const players = panels.map((panel) => {
      const canvas = panel.querySelector('canvas');
      const source = sequence(panel.dataset.film ?? '', set);
      return canvas && source
        ? new LazyPlayer(canvas, source, { onFirstDraw: () => canvas.classList.add('is-live') })
        : null;
    });
    if (mode === 'cinema') {
      cleanups.push(watchNear(root, () => players.forEach((p) => p?.wake()), () => players.forEach((p) => p?.sleep())));
    } else {
      panels.forEach((panel, i) =>
        cleanups.push(watchNear(panel, () => players[i]?.wake(), () => players[i]?.sleep(), '80% 0px')),
      );
    }
    cleanups.push(() => players.forEach((p) => p?.sleep()));

    void loadGsap().then(({ gsap, ScrollTrigger }) => {
      if (dead) return;
      const ctx = gsap.context(() => {
        if (mode === 'cinema') {
          const track = root.querySelector<HTMLElement>('.rooms__track');
          const now = root.querySelector<HTMLElement>('.rooms__now');
          if (!track) return;
          const n = panels.length;
          const tl = gsap.timeline({
            defaults: { ease: 'none' },
            scrollTrigger: { trigger: root, start: 'top top', end: 'bottom bottom', scrub: 0.6, invalidateOnRefresh: true },
            onUpdate: () => {
              const t = clamp01((tl.progress() - TRACK.from) / (TRACK.to - TRACK.from));
              const active = Math.round(t * (n - 1));
              if (now) now.textContent = pad(active + 1);
              panels.forEach((p, i) => p.toggleAttribute('data-active', i === active));
            },
          });
          tl.set({}, {}, 1);
          tl.fromTo(
            track,
            { x: 0 },
            { x: () => -Math.max(0, track.scrollWidth - window.innerWidth), duration: TRACK.to - TRACK.from, ease: 'power1.inOut' },
            TRACK.from,
          );
          players.forEach((player, i) => {
            const centre = TRACK.from + ((TRACK.to - TRACK.from) * i) / Math.max(1, n - 1);
            const from = Math.max(0, centre - 0.26);
            const to = Math.min(1, centre + 0.22);
            const state = { p: 0 };
            tl.to(state, { p: 1, duration: to - from, onUpdate: () => player?.setProgress(state.p) }, from);
          });
          // The centred room is the current one (a CSS transition on data-active); start on the first.
          panels[0]?.toggleAttribute('data-active', true);
        } else {
          const track = root.querySelector<HTMLElement>('.rooms__track');
          if (!track) return;
          root.dataset.deck = '';
          const n = panels.length;
          const headerH = () =>
            parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--header-h-compact')) || 60;
          // Each card sits 10px lower than the last, so the deck's edges show. A card taller than
          // the screen sticks by its foot instead, so its button stays within reach.
          const stickAt = (i: number) => Math.min(headerH() + 12 + i * 10, window.innerHeight - panels[i].offsetHeight - 12);
          // A stuck card no longer sits where it was laid out, so positions come from the track.
          const laidOut = (i: number) => {
            const gap = parseFloat(getComputedStyle(track).rowGap) || 0;
            const above = panels.slice(0, i).reduce((y, p) => y + p.offsetHeight + gap, 0);
            return track.getBoundingClientRect().top + window.scrollY + above;
          };
          const arriving = (i: number) => laidOut(i) - window.innerHeight;
          const landed = (i: number) => laidOut(i) - stickAt(i);
          // Equal heights, so a card always covers the one beneath it.
          const place = () => {
            panels.forEach((p) => {
              p.style.minHeight = '';
            });
            const tallest = Math.max(...panels.map((p) => p.offsetHeight));
            panels.forEach((p, i) => {
              p.style.minHeight = `${tallest}px`;
              p.style.top = `${stickAt(i)}px`;
            });
          };
          place();
          ScrollTrigger.addEventListener('refreshInit', place);
          cleanups.push(() => {
            ScrollTrigger.removeEventListener('refreshInit', place);
            panels.forEach((p) => {
              p.style.minHeight = '';
              p.style.top = '';
            });
            delete root.dataset.deck;
          });

          panels.forEach((panel, i) => {
            const scrub = { start: () => arriving(i), end: () => landed(i), scrub: 0.3, invalidateOnRefresh: true };
            // The picture settles as its card arrives.
            gsap.fromTo(
              panel.querySelectorAll('.room__poster, .room__media canvas'),
              { scale: 1.18 },
              { scale: 1, ease: 'power2.out', scrollTrigger: scrub },
            );
            // The card beneath steps back and dims as this one slides over it.
            if (i > 0) {
              gsap
                .timeline({ defaults: { ease: 'none' }, scrollTrigger: scrub })
                .fromTo(panels[i - 1], { scale: 1 }, { scale: 0.92 }, 0)
                .fromTo(panels[i - 1].querySelectorAll('.room__media, .room__body'), { opacity: 1 }, { opacity: 0.4 }, 0);
            }
            // The room's dolly plays from its arrival until the next card covers it; the last
            // finishes as the section's foot reaches the bottom of the screen.
            const state = { p: 0 };
            gsap.to(state, {
              p: 1,
              ease: 'none',
              onUpdate: () => players[i]?.setProgress(state.p),
              scrollTrigger: {
                start: () => arriving(i),
                end: () =>
                  i < n - 1 ? landed(i + 1) : root.getBoundingClientRect().bottom + window.scrollY - window.innerHeight,
                scrub: 0.3,
                invalidateOnRefresh: true,
              },
            });
          });
        }
      }, root);
      cleanups.push(() => {
        ctx.revert();
        panels.forEach((p) => p.removeAttribute('data-active'));
      });
      requestScrollRefresh();
    });

    return () => {
      dead = true;
      cleanups.forEach((fn) => fn());
      requestScrollRefresh();
    };
  }, [mode]);

  if (rooms.length === 0) return null;

  return (
    <section ref={ref} id="rooms" className="rooms" data-mode={mode ?? 'still'} aria-labelledby="rooms-title">
      <div className="rooms__stage">
        <div className="rooms__head" ref={headRef}>
          <p className="eyebrow">07 · Rooms</p>
          <h2 id="rooms-title" className="rooms__title">
            <Line>
              {rooms.length === 3 ? 'Three' : rooms.length} ways to stay.
            </Line>
          </h2>
          <p className="rooms__count" aria-hidden="true">
            <span className="rooms__now">01</span> / {pad(rooms.length)}
          </p>
        </div>
        <ol className="rooms__track">
          {rooms.map((room, i) => {
            const rate = formatRate(room.rateGHS);
            return (
              <li className="room" key={room.id} data-film={room.film} aria-labelledby={`room-${room.id}`}>
                <div className="room__media">
                  <img
                    className="room__poster"
                    src={`/media/stills/${room.film}-1280.webp`}
                    srcSet={`/media/stills/${room.film}-640.webp 640w, /media/stills/${room.film}-1280.webp 1280w`}
                    sizes="(min-width: 1024px) 52vw, 100vw"
                    width={1280}
                    height={720}
                    alt={`${room.name} room${room.concept ? ', artist’s impression' : ''}: ${room.bed.toLowerCase()}.`}
                    loading="lazy"
                    decoding="async"
                  />
                  <canvas aria-hidden="true" />
                  {room.concept ? <span className="room__tag">Artist’s impression</span> : null}
                </div>
                <div className="room__body">
                  <p className="room__num" aria-hidden="true">
                    {pad(i + 1)}
                  </p>
                  <h3 className="room__name" id={`room-${room.id}`}>
                    {room.name}
                  </h3>
                  <p className="room__bed">{room.bed}</p>
                  <p className="room__summary">{room.summary}</p>
                  <dl className="room__facts">
                    <div>
                      <dt>Per night</dt>
                      <dd className={rate ? 'room__rate' : 'room__rate room__rate--open'}>{rate ?? 'Rate on request'}</dd>
                    </div>
                    {room.guests ? (
                      <div>
                        <dt>Sleeps</dt>
                        <dd>Up to {room.guests}</dd>
                      </div>
                    ) : null}
                  </dl>
                  <a
                    className="btn btn--gold room__cta"
                    href="#plan"
                    onClick={() => window.dispatchEvent(new CustomEvent(SELECT_ROOM_EVENT, { detail: room.id }))}
                  >
                    Enquire about this room
                    <Arrow />
                  </a>
                </div>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}
