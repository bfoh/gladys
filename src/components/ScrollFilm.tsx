'use client';

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { LazyPlayer, watchNear, type FramePlayerOptions } from '@/lib/framePlayer';
import { EASE, loadGsap, wave } from '@/lib/gsap';
import { reportHeroProgress, requestScrollRefresh, useSceneMode, whenSealOpens } from '@/lib/scene';
import { sequence } from '@/lib/sequences';

type Gsap = Awaited<ReturnType<typeof loadGsap>>['gsap'];
export type Timeline = ReturnType<Gsap['timeline']>;
type Targets = Element | Element[] | NodeListOf<Element>;
type Vars = Record<string, unknown>;
export type BuildContext = {
  gsap: Gsap;
  q: (selector: string) => Element[];
  root: HTMLElement;
  /**
   * tl.fromTo that applies the starting state to every target at once. (A staggered fromTo
   * in a scrubbed timeline only pre-renders its first target.)
   */
  fromTo: (targets: Targets, from: Vars, to: Vars, at: number) => void;
  /**
   * A block of chapter copy arriving as one wave: the eyebrow fades in place with the first
   * line, the display lines rise through their masks, and the text follows a short way.
   * The gaps shrink (0.04, then 0.03), so it never reads as a metronome. `pace` scales the
   * whole wave (phones use 0.6: their timeline also covers the stage arriving and leaving).
   */
  copyIn: (scope: string, at: number, pace?: number) => void;
  /**
   * Where the stage is held, as fractions of the timeline. Desktop: the whole timeline.
   * Phones: the timeline starts as the chapter enters the screen, so the arrival comes first
   * and the hold runs from `start` to the end. Nothing moves once the hold ends: the next
   * chapter only starts once this one has finished.
   */
  pin: { start: number; end: number };
  /** Where each segment's film runs on this timeline (0–1), in the order of `segments`. Null: not played here. */
  spans: readonly ({ from: number; to: number } | null)[];
};

export type FilmSegment = {
  /** Folder under /media/seq. */
  clip: string;
  /** Where on the chapter's timeline (0–1) the clip starts and finishes. */
  from: number;
  to: number;
  /** Fade this layer in over this much of the timeline from `from`. 0 leaves the reveal to the chapter. */
  fade?: number;
  /** Clip for upright phones (pass mode only). */
  portrait?: string;
  /** The portrait clip was filmed the other way: play it last frame first. */
  portraitReverse?: boolean;
  /** Desktop only. On phones the remaining clips are stretched over the whole pass. */
  cinemaOnly?: boolean;
  /** Crop focus, 0–1 on each axis. */
  focus?: { x: number; y: number };
  /**
   * Scroll to film. Given how far through the segment the scroll is (0–1), returns how far
   * through the clip to show (0–1). Without it the clip plays evenly. Lets a long clip hurry
   * through its walking and rest on its holds.
   */
  map?: (progress: number, set: 'd' | 'm') => number;
  /** Loading for a clip that is much longer or denser than the rest: on desktop, and on upright phones. */
  loading?: Pick<FramePlayerOptions, 'ahead' | 'behind' | 'maxCache' | 'concurrency' | 'prefetch'>;
  loadingPass?: Pick<FramePlayerOptions, 'ahead' | 'behind' | 'maxCache' | 'concurrency' | 'prefetch'>;
};

export type Poster = {
  src: string;
  srcSet?: string;
  /** Upright phones and tablets. */
  portraitSrc?: string;
  alt: string;
  priority?: boolean;
};

type Props = {
  id?: string;
  className?: string;
  labelledBy?: string;
  /** Where a jump to this chapter lands, as a share of its hold: far enough in that its words are up. */
  land?: number;
  /** Extra scroll while the stage is pinned on desktop, in vh. */
  length: number;
  /** Desktop: the last frame stays put while the next section slides up over it (.chapter[data-covered] in chapters.css). */
  covered?: boolean;
  /** Extra scroll while pinned on phones. 0: the film plays as the chapter passes. */
  passLength?: number;
  segments: readonly FilmSegment[];
  poster: Poster;
  /** Chapter choreography on the shared timeline (desktop). Positions are fractions of the chapter. */
  build?: (tl: Timeline, ctx: BuildContext) => void;
  /**
   * Phone choreography. Needs `passLength`: the stage is held while the film plays and this
   * timeline runs, scrubbed, from the chapter entering the screen to the end of the hold.
   */
  buildPass?: (tl: Timeline, ctx: BuildContext) => void;
  /** Opening shot: load this many frames first and report them to the seal. */
  warm?: number;
  /** Rendered behind the film (page colour layers). */
  backdrop?: ReactNode;
  /** Drawn on the picture itself: it keeps the film's box and is clipped with it. */
  onPicture?: ReactNode;
  /** Overlays: copy, scrims, frames. */
  children?: ReactNode;
};

/** An upright phone: the only screen that plays the phone frame sets (they are cropped and sized for it). */
const PHONE_QUERY = '(max-width: 767px) and (orientation: portrait)';
const UPRIGHT_QUERY = '(orientation: portrait)';

/** Follows a media query. False until the client has read it. */
function useMedia(query: string): boolean {
  const [matches, setMatches] = useState(false);
  useEffect(() => {
    const media = window.matchMedia(query);
    const read = () => setMatches(media.matches);
    read();
    media.addEventListener('change', read);
    return () => media.removeEventListener('change', read);
  }, [query]);
  return matches;
}

/**
 * How much of a clip a touch device keeps decoded. Phones have little memory and three chapters
 * can be awake at once, so the windows are small; the phone frames are small too, which is what
 * lets a phone look this far ahead. Tablets and sideways phones play the desktop frames, which
 * are over twice the size, so they keep fewer.
 */
const TOUCH_LOADING = {
  m: { ahead: 12, behind: 4, maxCache: 24, prefetch: Infinity, maxDpr: 1.25 },
  d: { ahead: 8, behind: 3, maxCache: 16, prefetch: 40, keepBytes: 120 },
} as const;
/** Desktop: while the page rests, fetch this many frames past the decoded window; keep at most this many as bytes. */
const DESKTOP_LOADING = { prefetch: 48, keepBytes: 200 } as const;

/**
 * One chapter of the scroll film.
 *
 * still  (motion off, data saver, before hydration): the poster and the copy, in normal flow.
 * pass   (phones, touch tablets): the lighter frame set plays as the chapter passes; copy rises in once.
 * cinema (desktop, fine pointer): the stage pins with CSS sticky and one scrubbed timeline drives
 *        the frames and the chapter's own choreography. Scrolling back plays it backwards.
 * Frames load only while the chapter is near the screen.
 */
export function ScrollFilm({
  id,
  className = '',
  labelledBy,
  land = 0,
  length,
  covered = false,
  passLength = 0,
  segments,
  poster,
  build,
  buildPass,
  warm,
  backdrop,
  onPicture,
  children,
}: Props) {
  const ref = useRef<HTMLElement>(null);
  const mode = useSceneMode();
  const phone = useMedia(PHONE_QUERY);
  const portrait = useMedia(UPRIGHT_QUERY);

  useEffect(() => {
    const root = ref.current;
    if (!root || mode === null) return;
    if (mode === 'still') {
      if (warm) reportHeroProgress(1);
      return;
    }

    let dead = false;
    const cleanups: (() => void)[] = [];
    // Upright phones play the phone sets. Tablets, and phones on their side, play the desktop sets:
    // the phone sets are upright crops, and would be stretched across a wide screen.
    const set = mode === 'pass' && phone ? 'm' : 'd';
    const layers = Array.from(root.querySelectorAll<HTMLElement>('[data-film-layer]'));
    const active = segments.map((s) => mode === 'cinema' || !s.cinemaOnly);
    const used = segments.filter((_, i) => active[i]);
    const lo = Math.min(...used.map((s) => s.from));
    const hi = Math.max(...used.map((s) => s.to));
    const firstActive = active.indexOf(true);
    // Phones with their own choreography: one timeline from the arrival to the end of the hold.
    const phoneFilm = mode === 'pass' && passLength > 0 && Boolean(buildPass);
    const pin = { start: 0, end: 1 };
    if (phoneFilm) {
      // The timeline starts as the chapter enters the screen (or at the top of the page, for
      // the opening chapter, which is already in place: its hold is the whole timeline).
      const top = root.getBoundingClientRect().top + window.scrollY;
      const from = Math.max(0, top - window.innerHeight);
      const to = top + root.offsetHeight - window.innerHeight;
      pin.start = Math.min(0.6, (top - from) / (to - from || 1));
    }
    // The film starts halfway through the arrival and has finished when the hold ends.
    const span = phoneFilm ? [pin.start / 2, 1] : [0, 1];
    const remap = (t: number) =>
      mode === 'cinema' ? t : span[0] + ((t - lo) / (hi - lo || 1)) * (span[1] - span[0]);

    // The frame set each clip really plays from (a clip without a phone set falls back to desktop).
    const played: ('d' | 'm' | undefined)[] = [];
    const players = segments.map((s, i) => {
      const layer = layers[i];
      if (!layer) return null;
      if (!active[i]) {
        layer.hidden = true;
        return null;
      }
      const upright = mode === 'pass' && portrait && Boolean(s.portrait);
      const clip = upright && s.portrait ? s.portrait : s.clip;
      const found = sequence(clip, set);
      const source = found && upright && s.portraitReverse ? { ...found, reverse: true } : found;
      const canvas = layer.querySelector('canvas');
      if (!source || !canvas) return null;
      played[i] = source.set;
      const isWarm = Boolean(warm) && i === firstActive;
      return new LazyPlayer(canvas, source, {
        ...(mode === 'cinema'
          ? { ...DESKTOP_LOADING, ...s.loading }
          : source.set === 'm'
            ? { ...TOUCH_LOADING.m, ...s.loadingPass }
            : TOUCH_LOADING.d),
        focus: s.focus,
        warm: isWarm ? warm : undefined,
        onWarmProgress: isWarm ? reportHeroProgress : undefined,
        onFirstDraw: () => canvas.classList.add('is-live'),
      });
    });
    if (warm && !players[firstActive]) reportHeroProgress(1);

    cleanups.push(
      watchNear(
        root,
        () => {
          root.dataset.near = '';
          players.forEach((p) => p?.wake());
        },
        () => {
          delete root.dataset.near;
          players.forEach((p) => p?.sleep());
        },
      ),
      () => players.forEach((p) => p?.sleep()),
      () =>
        layers.forEach((l) => {
          l.hidden = false;
        }),
    );

    // Phones without their own choreography: the copy rises in once, as the chapter arrives.
    if (mode === 'pass' && !phoneFilm) {
      root.dataset.reveal = 'armed';
      const io = new IntersectionObserver(
        ([entry]) => {
          if (!entry.isIntersecting) return;
          root.dataset.reveal = 'in';
          io.disconnect();
        },
        { threshold: 0.25 },
      );
      // Under the opening seal the copy waits, so its wave plays where it can be seen.
      const stopWaiting = whenSealOpens(() => io.observe(root));
      cleanups.push(() => {
        stopWaiting();
        io.disconnect();
        delete root.dataset.reveal;
      });
    }

    // Links that only appear partway through a held chapter: tabbing to one brings the page there.
    const onFocus = (event: FocusEvent) => {
      const target = event.target as HTMLElement;
      const at = parseFloat(target.closest<HTMLElement>('[data-focus-at]')?.dataset.focusAt ?? '');
      const held = root.offsetHeight - window.innerHeight;
      if (!Number.isFinite(at) || held < 40 || !target.matches(':focus-visible')) return;
      window.scrollTo({ top: root.getBoundingClientRect().top + window.scrollY + at * held, behavior: 'instant' });
    };
    root.addEventListener('focusin', onFocus);
    cleanups.push(() => {
      root.removeEventListener('focusin', onFocus);
      delete root.dataset.near;
    });

    void loadGsap().then(({ gsap }) => {
      if (dead) return;
      const pinned = (mode === 'cinema' || passLength > 0) && !phoneFilm;
      const ctx = gsap.context(() => {
        const tl = gsap.timeline({
          defaults: { ease: 'none' },
          scrollTrigger: {
            trigger: root,
            start: pinned ? 'top top' : phoneFilm ? 'clamp(top bottom)' : 'top bottom',
            // Covered: the film is over one screen before the stage lets go.
            end: mode === 'cinema' && covered ? () => `bottom ${2 * window.innerHeight}px` : pinned || phoneFilm ? 'bottom bottom' : 'bottom top',
            // A little catch-up on phones smooths the copy and masks the 6fps frame steps.
            scrub: mode === 'cinema' ? 0.6 : phoneFilm ? 0.3 : true,
            invalidateOnRefresh: true,
          },
        });
        // Fixed length, so every position below reads as a fraction of the chapter.
        tl.set({}, {}, 1);
        const spans = segments.map((s, i) => (active[i] ? { from: remap(s.from), to: remap(s.to) } : null));
        segments.forEach((s, i) => {
          const span = spans[i];
          if (!span) return;
          const { from, to } = span;
          const state = { p: 0 };
          const { map } = s;
          const show = () => players[i]?.setProgress(map ? map(state.p, played[i] ?? set) : state.p);
          tl.to(state, { p: 1, duration: Math.max(0.001, to - from), onUpdate: show }, from);
          const fade = s.fade ?? 0.06;
          if (i !== firstActive && fade > 0) tl.fromTo(layers[i], { opacity: 0 }, { opacity: 1, duration: fade }, from);
        });
        const choreography = mode === 'cinema' ? build : phoneFilm ? buildPass : undefined;
        if (choreography) {
          const fromTo: BuildContext['fromTo'] = (targets, from, to, at) => {
            gsap.set(targets, from);
            tl.fromTo(targets, from, { ...to, immediateRender: false }, at);
          };
          const q = gsap.utils.selector(root);
          const copyIn: BuildContext['copyIn'] = (scope, at, pace = 1) => {
            const lines = q(`${scope} .rise > span`);
            const starts = wave(lines.length + 1, 0.04 * pace);
            const eyebrow = q(`${scope} .eyebrow`);
            const text = q(`${scope} .chapter__text`);
            if (eyebrow.length) fromTo(eyebrow, { opacity: 0 }, { opacity: 1, duration: 0.08 * pace }, at);
            lines.forEach((line, i) =>
              fromTo(line, { yPercent: 140 }, { yPercent: 0, duration: 0.14 * pace, ease: EASE.arrive }, at + starts[i]),
            );
            if (text.length) {
              fromTo(
                text,
                { opacity: 0, y: 12 },
                { opacity: 1, y: 0, duration: 0.1 * pace, ease: EASE.ui },
                at + starts[lines.length],
              );
            }
          };
          choreography(tl, { gsap, q, root, fromTo, copyIn, pin, spans });
        }
      }, root);
      root.dataset.ready = 'true';
      if (phoneFilm) root.dataset.phoneFilm = '';
      cleanups.push(() => {
        ctx.revert();
        delete root.dataset.ready;
        delete root.dataset.phoneFilm;
      });
      requestScrollRefresh();
    });

    return () => {
      dead = true;
      cleanups.forEach((fn) => fn());
      requestScrollRefresh();
    };
  }, [mode, phone, portrait, segments, build, buildPass, warm, passLength, covered]);

  const style = { '--len': `${length}vh`, '--pass-len': `${passLength}vh` } as CSSProperties;

  return (
    <section
      ref={ref}
      id={id}
      className={`chapter ${className}`}
      data-mode={mode ?? 'still'}
      data-land={land}
      data-covered={covered ? '' : undefined}
      data-pinned={passLength > 0 ? '' : undefined}
      aria-labelledby={labelledBy}
      style={style}
    >
      <div className="chapter__stage">
        {backdrop}
        <div className="chapter__media">
          <picture>
            {poster.portraitSrc ? (
              <source media="(orientation: portrait) and (max-width: 1023px)" srcSet={poster.portraitSrc} />
            ) : null}
            <img
              className="chapter__poster"
              src={poster.src}
              srcSet={poster.srcSet}
              sizes="100vw"
              width={1280}
              height={720}
              alt={poster.alt}
              loading={poster.priority ? 'eager' : 'lazy'}
              fetchPriority={poster.priority ? 'high' : 'auto'}
              decoding="async"
            />
          </picture>
          {segments.map((s, i) => (
            <div className="chapter__layer" data-film-layer={i} key={s.clip}>
              <canvas aria-hidden="true" />
            </div>
          ))}
          {onPicture}
        </div>
        {children}
      </div>
    </section>
  );
}

/** A line of display type that rises through a mask. */
export function Line({ children }: { children: ReactNode }) {
  return (
    <span className="rise">
      <span>{children}</span>
    </span>
  );
}

/**
 * Phones: the frame opens from a smaller clip as the stage arrives (the lead), and the
 * picture settles from a slow push-in across the arrival and the hold, fast at first and
 * barely moving by the end, which also hides the steps between the 6fps phone frames.
 */
export function arrive({ fromTo, q, pin }: BuildContext, clip = 'inset(14% 7% 14% 7%)'): void {
  fromTo(q('.chapter__media'), { clipPath: clip }, { clipPath: 'inset(0% 0% 0% 0%)', duration: pin.start - 0.02, ease: EASE.mask }, 0.02);
  fromTo(q('.chapter__poster, .chapter__layer'), { scale: 1.24 }, { scale: 1, duration: pin.end, ease: 'power2.out' }, 0);
}

/** Responsive still from /media/stills. */
export function still(name: string): { src: string; srcSet: string } {
  return {
    src: `/media/stills/${name}-1280.webp`,
    srcSet: `/media/stills/${name}-640.webp 640w, /media/stills/${name}-1280.webp 1280w`,
  };
}
