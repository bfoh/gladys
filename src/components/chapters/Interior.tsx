'use client';

import { useEffect, useRef, useState } from 'react';
import { watchNear } from '@/lib/framePlayer';
import { EASE } from '@/lib/gsap';
import { beat, getInteriorFx, interior, onInteriorFx, piecewise, roomSpan, setInteriorFx } from '@/lib/interior';
import type { InteriorFx } from '@/lib/interiorFx';
import { tourRooms as rooms } from '@/lib/property';
import { clamp01, SELECT_ROOM_EVENT, useSceneMode } from '@/lib/scene';
import { Arrow } from '../Arrow';
import { RoomName } from '../RoomName';
import { RoomRates } from '../RoomRates';
import { Line, ScrollFilm, still, type BuildContext, type FilmSegment, type Timeline } from '../ScrollFilm';

const MAPS = { d: piecewise(interior.sets.d.knots), m: piecewise(interior.sets.m.knots) };
const SEGMENTS: readonly FilmSegment[] = [
  {
    clip: 'interior',
    from: 0,
    to: 1,
    map: (p, set) => MAPS[set](p),
    // Four times the frames of any other chapter in the same scroll: look further ahead.
    // Upright phones: the frames are small (560x420, under 1 MB decoded each), so a phone can
    // afford to look well ahead through this long walk.
    loading: { ahead: 20, behind: 6, maxCache: 36, concurrency: 6 },
    loadingPass: { ahead: 16, behind: 6, maxCache: 36, concurrency: 4 },
  },
];

/** The opening arch, matched to the white arch in the film's first frame. */
const ARCH = { side: 35, radius: 15 };
const archClip = (side: number, radius: number) => `inset(0% ${side}% 0% ${side}% round ${radius}vw ${radius}vw 0vw 0vw)`;
const OPEN = archClip(0, 0);
const SLIT = 'inset(0% 50% 0% 50% round 0vw 0vw 0vw 0vw)';
/** Upright phones and tablets: the layout with the picture in a window and the words beneath (matches chapters.css). */
const PHONE_QUERY = '(orientation: portrait)';
/** Phones: how far past the turn to a room's door its card comes up (a share of the film). */
const PHONE_LEAD = 0.024;
/** The last room's hold ends here; what is left of the chapter closes it. */
const EXIT = beat('family-twin')[1];

/** The running chapter's scroll range, for the index's jumps. */
const live: { trigger: { start: number; end: number } | null; span: { from: number; to: number } } = {
  trigger: null,
  span: { from: 0, to: 1 },
};

const ramp = (v: number, from: number, to: number) => {
  const t = clamp01((v - from) / (to - from || 1));
  return t * t * (3 - 2 * t);
};

/** How much of a room's card is up at this point of the film (0–1). */
function cardUp(s: number): number {
  let up = 0;
  for (const room of rooms) {
    const span = roomSpan(room.id);
    if (span) up = Math.max(up, ramp(s, span.rest - 0.02, span.rest + 0.01) * (1 - ramp(s, span.leave - 0.012, span.leave + 0.002)));
  }
  return up;
}

/** The share of the way from one room's rest to the next room's approach at which the camera is out of the door. */
const OUT_OF_DOOR = 0.36;

/** Where the film has left a room: past its doorway, not merely turning to go. */
function outOf(index: number): number {
  const span = roomSpan(rooms[index].id);
  const next = rooms.slice(index + 1).map((room) => roomSpan(room.id)).find(Boolean);
  if (!span) return 0;
  return next ? span.leave + OUT_OF_DOOR * (next.enter - span.leave) : span.leave;
}

/** Which stop of the tour the film is at. */
function stopAt(s: number): string {
  for (const [i, room] of rooms.entries()) {
    const span = roomSpan(room.id);
    if (span && s >= span.enter && s < outOf(i)) return room.id;
  }
  return 'corridor';
}

/** Room cards rise in as the film comes to rest in their room and leave before it walks out. */
function cards(tl: Timeline, { fromTo, q, gsap }: BuildContext, at: (s: number) => number, phone = false) {
  const unit = at(1) - at(0);
  const visited = rooms.filter((room) => roomSpan(room.id));
  for (const room of rooms) {
    const card = q(`[data-room="${room.id}"]`);
    if (!card.length) continue;
    const span = roomSpan(room.id);
    if (!span) {
      gsap.set(card, { autoAlpha: 0 });
      continue;
    }
    // Phones: the card sits beneath the picture, not over it, so it can come up as the camera
    // turns to the door, and the last one stays as the stage scrolls away.
    const arrive = phone ? span.enter + PHONE_LEAD : span.rest - 0.02;
    fromTo(card, { autoAlpha: 0, y: 28 }, { autoAlpha: 1, y: 0, duration: 0.03 * unit, ease: EASE.ui }, at(arrive));
    if (phone && room === visited[visited.length - 1]) continue;
    tl.fromTo(
      card,
      { autoAlpha: 1, y: 0 },
      { autoAlpha: 0, y: -18, duration: 0.014 * unit, ease: 'power1.in', immediateRender: false },
      at(span.leave - 0.012),
    );
  }
  // Between rooms a short caption says where the walk is heading: beneath the picture on upright
  // phones, in the corner of it everywhere else. It leaves just before the next room's card.
  visited.forEach((room, i) => {
    const before = i > 0 ? roomSpan(visited[i - 1].id) : null;
    const span = roomSpan(room.id);
    const way = q(`[data-way="${room.id}"]`);
    if (!before || !span || !way.length) return;
    // Over the picture, "To the ..." is done once the camera is through that room's door.
    const door = interior.blooms.find((b) => b > span.enter && b < span.rest) ?? span.rest - 0.02;
    const next = phone ? span.enter + PHONE_LEAD : door;
    fromTo(way, { autoAlpha: 0, y: 14 }, { autoAlpha: 1, y: 0, duration: 0.02 * unit, ease: EASE.ui }, at(phone ? before.leave + 0.004 : outOf(rooms.indexOf(visited[i - 1]))));
    tl.fromTo(
      way,
      { autoAlpha: 1, y: 0 },
      { autoAlpha: 0, y: -10, duration: 0.012 * unit, ease: 'power1.in', immediateRender: false },
      at(next - 0.014),
    );
  });
}

/** Marks the current stop in the index. */
function markStop(q: BuildContext['q']) {
  const stops = q('.interior__stop') as HTMLElement[];
  let current = '';
  return (s: number) => {
    const next = stopAt(s);
    if (next === current) return;
    current = next;
    stops.forEach((el) => {
      if (el.dataset.stop === next) el.setAttribute('aria-current', 'step');
      else el.removeAttribute('aria-current');
    });
  };
}

/**
 * Desktop. The chapter arrives on deep wine with the picture held inside the lobby's arch;
 * once pinned the arch opens to the full screen and the walk begins. The film hurries along
 * the corridor and rests in each room, where that room's card rises in. After the last room
 * the picture closes to a slit, on the colour the enquiry section opens with.
 */
function build(tl: Timeline, ctx: BuildContext) {
  const { fromTo, q } = ctx;
  const trigger = tl.scrollTrigger;
  live.trigger = trigger ?? null;
  live.span = { from: 0, to: 1 };
  const media = q('.chapter__media');
  const opening = { at: 0.022, length: 0.055 };

  fromTo(media, { clipPath: archClip(ARCH.side, ARCH.radius) }, { clipPath: OPEN, duration: opening.length, ease: EASE.mask }, opening.at);
  const arch = { k: 1 };
  tl.to(arch, { k: 0, duration: opening.length, ease: EASE.mask }, opening.at);
  // "03 · Rooms / Step inside." stays through the lobby and the corridor, on a wash of wine once
  // the arch has opened, and makes way for the first room's card.
  // It goes before the camera crosses the first doorway, so it never sits over a room.
  const firstDoor = Math.min(...interior.blooms);
  fromTo(q('.interior__scrim'), { autoAlpha: 0 }, { autoAlpha: 1, duration: opening.length }, opening.at);
  tl.to(q('.interior__intro, .interior__scrim'), { autoAlpha: 0, duration: 0.02, ease: EASE.ui }, firstDoor - 0.04);
  fromTo(q('.interior__tag'), { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.02 }, opening.at + opening.length);
  fromTo(q('.interior__index'), { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.02 }, beat('corridor')[0] - 0.02);
  cards(tl, ctx, (s) => s);
  tl.to(q('.interior__index, .interior__tag'), { autoAlpha: 0, duration: 0.01 }, EXIT - 0.004);
  tl.fromTo(media, { clipPath: OPEN }, { clipPath: SLIT, duration: 0.999 - EXIT, ease: EASE.mask, immediateRender: false }, EXIT);

  // The light layer (WebGL, when it is running) and the index follow the same scroll.
  const mark = markStop(q);
  const state = { p: 0 };
  const sync = () => {
    const s = state.p;
    const k = arch.k;
    const door = interior.blooms.reduce((max, at) => Math.max(max, Math.exp(-(((s - at) / 0.014) ** 2))), 0);
    setInteriorFx({
      bloom: door,
      lens: (1 - 0.5 * cardUp(s)) * (1 - ramp(s, EXIT, 1)),
      seed: Math.round(s * 4000),
      arch: { top: 0, side: (ARCH.side / 100) * k, radius: (ARCH.radius / 100) * k },
      rim: Math.min(1, k * 6) * (0.55 + 1.8 * k * (1 - k)),
    });
    mark(s);
  };
  tl.to(state, { p: 1, duration: 1, onUpdate: sync }, 0);
  sync();
}

/**
 * Phones. The stage arrives with the picture opening out of the arch and holds while the walk
 * plays in a 4:3 window; the words beneath it change from the invitation to each room's card.
 */
function buildPass(tl: Timeline, ctx: BuildContext, upright: boolean) {
  const { fromTo, q, pin, spans } = ctx;
  const span = spans[0] ?? { from: 0, to: 1 };
  const at = (s: number) => span.from + s * (span.to - span.from);
  live.trigger = tl.scrollTrigger ?? null;
  live.span = span;

  fromTo(q('.chapter__media'), { clipPath: archClip(28, 22) }, { clipPath: OPEN, duration: pin.start - 0.02, ease: EASE.mask }, 0.02);
  fromTo(q('.chapter__poster, .chapter__layer'), { scale: 1.16 }, { scale: 1, duration: pin.start, ease: 'power2.out' }, 0);
  fromTo(q('.interior__tag, .interior__index'), { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.03 }, pin.start);
  // The invitation makes way for the first room's card.
  const lead = (span.to - span.from) * 0.02;
  // Upright, the invitation ("...along the corridor...") leaves as the corridor does, a beat before the first card.
  const firstCard = upright ? beat('standard-in')[0] + 0.012 : beat('standard')[0] - 0.02;
  tl.to(q('.interior__intro, .interior__scrim'), { autoAlpha: 0, duration: lead, ease: EASE.ui }, at(firstCard) - lead * 1.2);
  // Held upright the words sit beneath the picture; on its side they lie over it, as on desktop.
  cards(tl, ctx, at, upright);
  // Tablets show the index; keep its current stop marked.
  const mark = markStop(q);
  const state = { p: 0 };
  tl.to(state, { p: 1, duration: span.to - span.from, onUpdate: () => mark(state.p) }, span.from);
  mark(0);
}

// One timeline for each way of holding the device; turning it swaps them, and ScrollFilm rebuilds.
const buildPassUpright = (tl: Timeline, ctx: BuildContext) => buildPass(tl, ctx, true);
const buildPassSideways = (tl: Timeline, ctx: BuildContext) => buildPass(tl, ctx, false);

/** Scrolls to a point of the film (a share of the chapter, 0–1). */
function jumpTo(share: number) {
  const st = live.trigger;
  if (!st) return;
  const p = live.span.from + share * (live.span.to - live.span.from);
  window.scrollTo({ top: Math.round(st.start + p * (st.end - st.start)) + 1, behavior: 'instant' });
}

/**
 * 03 · Step inside. One continuous walk: through the lobby's arch, along the corridor and into
 * each room, scrubbed by the scroll.
 *
 * Desktop with motion: the stage pins for the whole walk; a WebGL light layer adds the doorway
 * blooms, the vignette and grain, and the arch's rim.
 * Phones with motion: the same walk in a 4:3 window from the lighter frame set, cards beneath.
 * Reduced motion or data saver: no film. The lobby, then each room as a still with its card.
 * Room facts come from property-config.json; whatever is not confirmed there is left out.
 * The pictures are renderings, so they are always labelled as such.
 */
export function Interior() {
  const mode = useSceneMode();
  const [upright, setUpright] = useState(true);
  useEffect(() => {
    const query = window.matchMedia(PHONE_QUERY);
    const read = () => setUpright(query.matches);
    read();
    query.addEventListener('change', read);
    return () => query.removeEventListener('change', read);
  }, []);
  if (rooms.length === 0) return null;

  return (
    <ScrollFilm
      id="rooms"
      className="interior"
      labelledBy="rooms-title"
      length={interior.vh}
      passLength={Math.round(interior.vh * 0.6)}
      segments={SEGMENTS}
      build={build}
      buildPass={upright ? buildPassUpright : buildPassSideways}
      poster={{
        ...still('interior-lobby'),
        alt: 'The lodge’s lobby, 3D rendering: a white arch in an orange wall, and through it the corridor and a carved wooden door.',
      }}
    >
      <InteriorLight on={mode === 'cinema'} />
      <div className="chapter__scrim chapter__scrim--left interior__scrim" aria-hidden="true" />
      <span className="room__tag interior__tag">3D rendering</span>
      <div className="interior__intro">
        <h2 id="rooms-title" className="interior__title">
          <Line>Step inside.</Line>
        </h2>
        <p className="chapter__text">Through the arch, along the corridor, and into each room.</p>
      </div>
      <nav className="interior__index" aria-label="The tour, stop by stop">
        <ol>
          <li>
            <button type="button" className="interior__stop" data-stop="corridor" onClick={() => jumpTo(beat('corridor')[0] + 0.012)}>
              Corridor
            </button>
          </li>
          {rooms.map((room) => {
            const span = roomSpan(room.id);
            return span ? (
              <li key={room.id}>
                <button type="button" className="interior__stop" data-stop={room.id} onClick={() => jumpTo(span.rest + 0.02)}>
                  {room.name}
                </button>
              </li>
            ) : null;
          })}
        </ol>
        <a className="interior__skip" href="#rates">
          Skip the tour
        </a>
      </nav>
      {rooms
        .filter((room) => roomSpan(room.id))
        .slice(1)
        .map((room) => (
          <p className="interior__way" data-way={room.id} key={room.id} aria-hidden="true">
            <span className="eyebrow">Along the corridor</span>
            <span className="interior__way-to">To the <RoomName name={room.name} /></span>
          </p>
        ))}
      <ol className="interior__rooms">
        {rooms.map((room) => {
          return (
            <li className="stay" key={room.id} data-room={room.id} aria-labelledby={`room-${room.id}`}>
              <div className="stay__media">
                <img
                  src={`/media/stills/${room.still}-1280.webp`}
                  srcSet={`/media/stills/${room.still}-640.webp 640w, /media/stills/${room.still}-1280.webp 1280w`}
                  sizes="(min-width: 1024px) 52vw, 100vw"
                  width={1280}
                  height={720}
                  alt={`${/room$/i.test(room.name) ? room.name : `${room.name} room`}, 3D rendering.`}
                  loading="lazy"
                  decoding="async"
                />
                <span className="room__tag">3D rendering</span>
              </div>
              <div className="stay__body">
                <h3 className="room__name" id={`room-${room.id}`}>
                  <RoomName name={room.name} />
                </h3>
                {room.bed ? <p className="room__bed">{room.bed}</p> : null}
                {room.summary ? <p className="room__summary">{room.summary}</p> : null}
                <RoomRates room={room} />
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
    </ScrollFilm>
  );
}

/**
 * Mounts the WebGL light layer over the film while the chapter is near the screen (desktop with
 * motion only). It loads after the page is idle, draws only when the scroll or the size changes,
 * and on any failure (no WebGL, lost context, import error) removes itself: the film plays on.
 */
function InteriorLight({ on }: { on: boolean }) {
  const slot = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = slot.current;
    const root = el?.closest<HTMLElement>('.chapter');
    if (!on || !el || !root) return;
    let dead = false;
    let failed = false;
    let near = false;
    let starting = false;
    let frame = 0;
    let idle = 0;
    let fx: InteriorFx | null = null;
    let canvas: HTMLCanvasElement | null = null;

    const draw = () => {
      frame = 0;
      if (!fx) return;
      fx.resize(el.clientWidth, el.clientHeight);
      fx.render(getInteriorFx(), root.querySelector<HTMLCanvasElement>('[data-film-layer] canvas'));
    };
    const request = () => {
      if (!frame && fx) frame = window.requestAnimationFrame(draw);
    };
    const stop = () => {
      if (frame) window.cancelAnimationFrame(frame);
      frame = 0;
      canvas?.removeEventListener('webglcontextlost', onLost);
      canvas?.remove();
      canvas = null;
      fx?.dispose();
      fx = null;
    };
    function onLost(event: Event) {
      event.preventDefault();
      failed = true;
      stop();
    }
    const start = async () => {
      if (dead || failed || starting || fx || !near) return;
      starting = true;
      try {
        const { createInteriorFx } = await import('@/lib/interiorFx');
        if (dead || failed || fx || !near) return;
        const next = document.createElement('canvas');
        next.addEventListener('webglcontextlost', onLost);
        fx = createInteriorFx(next);
        canvas = next;
        el.appendChild(next);
        request();
      } catch {
        failed = true;
        stop();
      } finally {
        starting = false;
      }
    };
    const schedule = () => {
      const w = window as Window & { requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number };
      if (w.requestIdleCallback) idle = w.requestIdleCallback(() => void start(), { timeout: 2000 });
      else idle = window.setTimeout(() => void start(), 600);
    };

    const unsubscribe = onInteriorFx(request);
    const resize = new ResizeObserver(request);
    resize.observe(el);
    const unwatch = watchNear(
      root,
      () => {
        near = true;
        schedule();
      },
      () => {
        near = false;
        stop();
      },
      '60% 0px',
    );

    return () => {
      dead = true;
      const w = window as Window & { cancelIdleCallback?: (id: number) => void };
      if (w.cancelIdleCallback) w.cancelIdleCallback(idle);
      window.clearTimeout(idle);
      unsubscribe();
      resize.disconnect();
      unwatch();
      stop();
    };
  }, [on]);

  return <div ref={slot} className="interior__fx" aria-hidden="true" />;
}
