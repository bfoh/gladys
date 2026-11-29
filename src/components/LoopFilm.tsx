'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useMotion } from '@/lib/motion';

type Source = {
  src: string;
  poster: string;
  /** Optional WebP srcset (width descriptors) for the poster. */
  posterWebp?: string;
  width: number;
  height: number;
};

type Props = {
  desktop: Source;
  /** Portrait counterpart. Only one of the two videos is ever requested. */
  mobile?: Source;
  alt: string;
  /** Hero poster: load eagerly with high priority. */
  priority?: boolean;
  /** Sizes hint for the poster image. */
  sizes?: string;
  className?: string;
  /** Accessible name fragment, e.g. "opening film". */
  label: string;
};

type Status = 'poster' | 'loading' | 'playing' | 'paused' | 'blocked' | 'failed';

/** Portrait viewports get the portrait poster and clip; landscape gets the 16:9 pair. */
const PORTRAIT = '(orientation: portrait)';

function networkAllowsVideo(): boolean {
  const connection = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
  if (!connection) return true;
  if (connection.saveData) return false;
  return !['slow-2g', '2g'].includes(connection.effectiveType ?? '');
}

/**
 * Poster-first looping clip.
 * - The <video> has no src until playback is appropriate, so nothing is fetched early.
 * - Plays (muted, inline) while in view when motion is on and the network allows it: no data
 *   saver, no 2G. Phones included, as their scroll films already play as each chapter passes.
 * - Pauses offscreen and when the tab is hidden. A blocked autoplay keeps the poster and offers Play.
 */
export function LoopFilm({ desktop, mobile, alt, priority = false, sizes = '100vw', className = '', label }: Props) {
  const { ready, enabled } = useMotion();
  const wrapRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [status, setStatus] = useState<Status>('poster');
  const [shown, setShown] = useState(false);
  const [inView, setInView] = useState(false);
  const [pageVisible, setPageVisible] = useState(true);
  const [userChoice, setUserChoice] = useState<'play' | 'pause' | null>(null);
  const [autoAllowed, setAutoAllowed] = useState(false);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el || !('IntersectionObserver' in window)) return;
    const io = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting && entry.intersectionRatio >= 0.2), {
      threshold: [0, 0.2, 0.5],
    });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    const onVisibility = () => setPageVisible(document.visibilityState === 'visible');
    onVisibility();
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  useEffect(() => {
    if (ready) setAutoAllowed(enabled && networkAllowsVideo());
  }, [ready, enabled]);

  // Turning motion off is an instruction to stop, whatever was pressed before.
  useEffect(() => {
    if (ready && !enabled) setUserChoice(null);
  }, [ready, enabled]);

  const wantsPlayback = userChoice === 'play' || (userChoice === null && autoAllowed);
  const shouldPlay = wantsPlayback && inView && pageVisible && status !== 'failed';

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    if (!shouldPlay) {
      if (!video.paused) video.pause();
      return;
    }
    let cancelled = false;
    if (!video.getAttribute('src')) {
      const useMobile = Boolean(mobile) && window.matchMedia(PORTRAIT).matches;
      video.src = useMobile && mobile ? mobile.src : desktop.src;
      setStatus('loading');
    }
    const attempt = video.play();
    if (attempt && typeof attempt.then === 'function') {
      attempt.catch((error: unknown) => {
        if (cancelled) return;
        const name = error instanceof DOMException ? error.name : '';
        if (name === 'AbortError') return; // interrupted by our own pause()
        // Autoplay refused (or the source failed, handled by onError).
        setUserChoice(null);
        setAutoAllowed(false);
        setStatus((s) => (s === 'failed' ? s : 'blocked'));
      });
    }
    return () => {
      cancelled = true;
    };
  }, [shouldPlay, desktop.src, mobile]);

  const onToggle = useCallback(() => {
    setUserChoice(status === 'playing' || status === 'loading' ? 'pause' : 'play');
  }, [status]);

  const isPlaying = status === 'playing' || status === 'loading';

  return (
    <div ref={wrapRef} className={`film ${className}`} data-status={status}>
      <picture>
        {mobile?.posterWebp ? (
          <source
            media={PORTRAIT}
            type="image/webp"
            srcSet={mobile.posterWebp}
            sizes={sizes}
            width={mobile.width}
            height={mobile.height}
          />
        ) : null}
        {mobile ? <source media={PORTRAIT} srcSet={mobile.poster} width={mobile.width} height={mobile.height} /> : null}
        {desktop.posterWebp ? (
          <source type="image/webp" srcSet={desktop.posterWebp} sizes={sizes} width={desktop.width} height={desktop.height} />
        ) : null}
        <img
          className="film__poster"
          src={desktop.poster}
          width={desktop.width}
          height={desktop.height}
          alt={alt}
          sizes={sizes}
          loading={priority ? 'eager' : 'lazy'}
          fetchPriority={priority ? 'high' : 'auto'}
          decoding={priority ? 'sync' : 'async'}
        />
      </picture>
      <video
        ref={videoRef}
        className={`film__video${shown ? ' is-shown' : ''}`}
        muted
        loop
        playsInline
        preload="none"
        aria-hidden="true"
        tabIndex={-1}
        disablePictureInPicture
        onPlaying={() => {
          setShown(true);
          setStatus('playing');
        }}
        onPause={() => setStatus((s) => (s === 'playing' || s === 'loading' ? 'paused' : s))}
        onError={() => {
          setShown(false);
          setStatus('failed');
        }}
      />
      {status !== 'failed' ? (
        <button type="button" className="film__control" onClick={onToggle} aria-label={`${isPlaying ? 'Pause' : 'Play'} ${label}`}>
          <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true" focusable="false">
            {isPlaying ? <path d="M2 1h3v10H2zM7 1h3v10H7z" fill="currentColor" /> : <path d="M2 1l9 5-9 5z" fill="currentColor" />}
          </svg>
          <span>{isPlaying ? 'Pause' : 'Play'}</span>
        </button>
      ) : null}
    </div>
  );
}
