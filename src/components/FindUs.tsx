'use client';

import { useEffect, useRef, useState } from 'react';
import type { Live } from '@/lib/drive/live';
import { createDrive, hourAt, paperAt, project, ramp, STEP_STOPS, STEPS, type Drive, type Town } from '@/lib/drive/shot';
import { LazyPlayer, watchNear } from '@/lib/framePlayer';
import { loadGsap } from '@/lib/gsap';
import { contact, formatPhone, property } from '@/lib/property';
import { requestScrollRefresh, useSceneMode } from '@/lib/scene';
import { sequence } from '@/lib/sequences';
import { useReveal } from '@/lib/useReveal';
import { Arrow } from './Arrow';
import { Band } from './Band';
import { CopyButton } from './CopyButton';

/**
 * Names on the flat map, placed in per cent of the drawing. The towns and the main road are where
 * OpenStreetMap has them; scripts/build-map.mjs prints the towns' positions.
 */
const LABELS = [
  { name: 'Mamponteng', kind: 'town', left: 27.5, top: 53.6 },
  { name: 'Dumanafo', kind: 'town', left: 85.3, top: 41.5 },
  { name: 'Dumanafo Road', kind: 'road', left: 47.5, top: 60 },
  { name: 'Ejura–Kumasi Road', kind: 'road', left: 32.6, top: 32.4, turn: -33 },
] as const;

/** Names over the model town, in its own metres from the lodge. The lodge's comes back at the end of the drive. */
const SIGNS = [
  { name: 'The lodge', at: [5, 17.5, -27], kind: 'here' },
  { name: 'Ejura–Kumasi Road', at: [-820, 0, -310], kind: 'road' },
  { name: 'Mamponteng', at: [-1290, 0, 160], kind: 'town' },
  { name: 'Dumanafo Road', at: [-850, 0, 150], kind: 'road' },
] as const;

/** The way, as OpenStreetMap routes it (scripts/drive/town.mjs). */
const DIRECTIONS = [
  'Follow the Ejura–Kumasi Road to Mamponteng.',
  'Turn right onto Dumanafo Road.',
  'After 1.3 km, turn left.',
  'Turn left again. The lodge is on your right.',
] as const;

/** The shape the drive's pictures were taken in (scripts/drive/render.mjs). */
const PICTURE = 1.6;
const FOCUS = 0.665;

let town: Promise<Town> | null = null;
const loadTown = () =>
  (town ??= fetch('/media/drive/town.json')
    .then((response) => {
      if (!response.ok) throw new Error(String(response.status));
      return response.json() as Promise<Town>;
    })
    .catch((error) => {
      town = null; // asked for again when the section is next near
      throw error;
    }));

/**
 * 05 · Find us. The scroll drives a car from the Ejura–Kumasi Road to the lodge's gate, over a model of the
 * real streets, while the afternoon turns to evening and the lamps come on. It is drawn live in three.js where
 * the browser can; a desktop that cannot plays pictures of the same scene. The flat map stands in until then,
 * and stays, with the directions written out, where motion is off.
 */
export function FindUs() {
  const ref = useRef<HTMLElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const driveRef = useRef<HTMLDivElement>(null);
  const signs = useRef<(HTMLSpanElement | null)[]>([]);
  const bars = useRef<(HTMLSpanElement | null)[]>([]);
  /** Phones without usable WebGL have no pictures to fall back on: they keep the map. */
  const [flat, setFlat] = useState(false);
  const [step, setStep] = useState(0);
  const [lit, setLit] = useState(false);
  const scene = useSceneMode();
  const mode = scene === null || (flat && scene === 'pass') ? 'still' : scene;
  // Low: while the drive is held the section is five screens tall, so little of it ever shows at once.
  useReveal(ref, 0.1);

  useEffect(() => {
    const root = ref.current;
    const track = trackRef.current;
    const stage = stageRef.current;
    const holder = driveRef.current;
    if (!root || !track || !stage || !holder || mode === 'still') return;

    let dead = false;
    let near = false;
    let starting = false;
    let ready = false;
    let losses = 0;
    let live: Live | null = null;
    let pictures: LazyPlayer | null = null;
    let drive: Drive | null = null;
    let [width, height] = [stage.clientWidth, stage.clientHeight];
    let paper = '';
    const state = { p: 0 };

    const show = () => {
      const { p } = state;
      STEPS.forEach((from, i) => {
        const bar = bars.current[i];
        const t = Math.min(1, Math.max(0, (p - from) / ((STEPS[i + 1] ?? 0.96) - from)));
        if (bar) bar.style.transform = `scaleX(${t.toFixed(4)})`;
      });
      let now = 0;
      while (now < STEPS.length - 1 && p >= STEPS[now + 1]) now += 1;
      setStep(now);
      live?.show(p);
      pictures?.setProgress(p);
      if (!ready) return;

      const hour = hourAt(p);
      const colour = paperAt(hour);
      if (colour !== paper) root.style.setProperty('--ground', (paper = colour));
      setLit(hour.night >= 0.46);
      root.toggleAttribute('data-dusk', hour.night > 0.1 && hour.night < 0.46);

      if (!drive) return;
      // Pictures are cut to cover the stage; live, the scene is drawn in the stage's own shape.
      const aspect = live ? width / height : PICTURE;
      const shot = drive.shot(p, aspect);
      const across = live ? width : Math.max(width, height * PICTURE);
      const down = across / aspect;
      const opening = 1 - ramp(p, 0.105, 0.15);
      SIGNS.forEach((sign, i) => {
        const el = signs.current[i];
        if (!el) return;
        const seen = sign.kind === 'here' ? Math.max(opening, ramp(p, 0.93, 0.97)) : opening;
        const at = seen > 0 ? project(shot, aspect, [...sign.at]) : null;
        el.style.opacity = at ? seen.toFixed(3) : '0';
        if (!at) return;
        const x = at[0] * across + (width - across) * FOCUS;
        // Never under the header.
        const y = Math.max(104, at[1] * down + (height - down) * 0.5);
        el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
      });
    };

    /** Back to the flat map on ivory paper. */
    const daylight = () => {
      paper = '';
      root.style.removeProperty('--ground');
      delete root.dataset.drive;
      delete root.dataset.dusk;
      setLit(false);
    };
    const arrived = () => {
      if (dead) return;
      ready = true;
      root.dataset.drive = live ? 'live' : 'pictures';
      show();
    };
    /** A canvas that has lost its context, or never had one, is no use for anything else: each try gets its own. */
    const fresh = () => {
      const canvas = document.createElement('canvas');
      holder.replaceChildren(canvas);
      return canvas;
    };
    const start = async () => {
      if (starting || live || pictures) return;
      starting = true;
      try {
        const data = await loadTown();
        drive ??= createDrive(data, mode === 'cinema');
        const { startLive } = await import('@/lib/drive/live');
        if (dead) return;
        const font = getComputedStyle(document.body).fontFamily;
        await document.fonts?.load(`650 40px ${font}`).catch(() => {});
        const made =
          losses < 2
            ? await startLive(fresh(), data, drive, {
                light: mode === 'pass',
                font,
                onLost: () => {
                  losses += 1;
                  live?.dispose();
                  live = null;
                  ready = false;
                  daylight();
                  if (near) void start();
                },
              })
            : null;
        if (dead) return made?.dispose();
        live = made;
      } catch {
        // No town (offline), or the scene would not build: the pictures need neither.
      } finally {
        starting = false;
      }
      if (dead) return;
      if (live) return arrived();
      if (mode === 'pass') return setFlat(true);
      const source = sequence('drive', 'd');
      if (!source) return;
      pictures = new LazyPlayer(fresh(), source, { focus: { x: FOCUS, y: 0.5 }, ahead: 14, maxCache: 34, prefetch: 60, keepBytes: 200, onFirstDraw: arrived });
      pictures.setProgress(state.p);
      if (near) pictures.wake();
    };

    const stopWatching = watchNear(
      root,
      () => {
        near = true;
        pictures?.wake();
        void start();
      },
      () => {
        near = false;
        pictures?.sleep();
      },
    );
    const sized = new ResizeObserver(() => {
      [width, height] = [stage.clientWidth, stage.clientHeight];
      show();
    });
    sized.observe(stage);

    let undo = () => {};
    void loadGsap().then(({ gsap }) => {
      if (dead) return;
      const tween = gsap.to(state, {
        p: 1,
        ease: 'none',
        onUpdate: show,
        scrollTrigger: { trigger: track, start: 'top top', end: 'bottom bottom', scrub: mode === 'cinema' ? 0.6 : 0.35 },
      });
      undo = () => {
        tween.scrollTrigger?.kill();
        tween.kill();
      };
      requestScrollRefresh();
    });

    return () => {
      dead = true;
      undo();
      stopWatching();
      sized.disconnect();
      pictures?.sleep();
      live?.dispose();
      holder.replaceChildren();
      daylight();
      requestScrollRefresh();
    };
  }, [mode]);

  const goTo = (i: number) => {
    const track = trackRef.current;
    if (!track) return;
    const held = track.offsetHeight - window.innerHeight;
    window.scrollTo({ top: track.getBoundingClientRect().top + window.scrollY + STEP_STOPS[i] * held, behavior: 'smooth' });
  };

  if (!contact.address || !contact.city) return null;
  const place = [contact.city, contact.region, property.country].filter(Boolean).join(', ');

  return (
    <section id="find" className="find" ref={ref} data-mode={mode} data-lit={lit ? '' : undefined} aria-labelledby="find-title">
      <Band />
      <div className="find__inner">
        <div className="find__copy">
          <h2 id="find-title" className="chapter__title find__title">
            {'Look for the lamps.'}
          </h2>
          <address>
            <p className="find__address">
              {contact.address}
              <br />
              {place}
            </p>
            {contact.digitalAddress ? (
              <p className="find__code">
                <span>
                  GhanaPost GPS <strong>{contact.digitalAddress}</strong>
                </span>
                <CopyButton text={contact.digitalAddress} label={`Copy the GhanaPost GPS address, ${contact.digitalAddress}`} />
              </p>
            ) : null}
            {contact.directionsUrl ? (
              <p className="find__actions">
                <a className="btn btn--primary btn--large" href={contact.directionsUrl} target="_blank" rel="noopener noreferrer">
                  Get directions
                  <span className="visually-hidden"> in Google Maps (opens in a new tab)</span>
                  <Arrow />
                </a>
                {contact.mapUrl ? (
                  <a className="text-link" href={contact.mapUrl} target="_blank" rel="noopener noreferrer">
                    View on Google Maps
                    <span className="visually-hidden"> (opens in a new tab)</span>
                  </a>
                ) : null}
              </p>
            ) : null}
            {contact.phones.length ? (
              <ul className="find__phones" aria-label="Call the lodge">
                {contact.phones.map((phone) => (
                  <li key={phone}>
                    <a href={`tel:${phone}`}>{formatPhone(phone)}</a>
                    {phone === contact.whatsApp ? (
                      <a className="find__chat" href={`https://wa.me/${phone.slice(1)}`} target="_blank" rel="noopener noreferrer">
                        WhatsApp<span className="visually-hidden"> (opens in a new tab)</span>
                      </a>
                    ) : null}
                  </li>
                ))}
              </ul>
            ) : null}
          </address>
        </div>
      </div>

      <div className="find__track" ref={trackRef}>
        <div className="find__stage" ref={stageRef}>
          <div className="find__map" aria-hidden="true">
            <div className="find__sheet">
              {/* Not lazy: Chrome never starts a lazy picture whose clip is shut, so the sheet opened with no streets on it. */}
              <img src="/media/map.svg" width={2000} height={1000} alt="" fetchPriority="low" decoding="async" />
              {LABELS.map((label) => (
                <span
                  key={label.name}
                  className={`find__name find__name--${label.kind}`}
                  style={{ left: `${label.left}%`, top: `${label.top}%`, rotate: 'turn' in label ? `${label.turn}deg` : undefined }}
                >
                  {label.name}
                </span>
              ))}
            </div>
            <div className="find__pin">
              <svg viewBox="-60 -92 120 120" width="150" height="150">
                <defs>
                  <radialGradient id="find-glow">
                    <stop offset="0" stopColor="#f0a93c" stopOpacity="0.7" />
                    <stop offset="0.45" stopColor="#f0a93c" stopOpacity="0.2" />
                    <stop offset="1" stopColor="#f0a93c" stopOpacity="0" />
                  </radialGradient>
                  <radialGradient id="find-egg" cx="0.5" cy="0.62" r="0.62">
                    <stop offset="0" stopColor="#ffe3a3" />
                    <stop offset="0.5" stopColor="#f6b64c" />
                    <stop offset="1" stopColor="#c9822a" />
                  </radialGradient>
                </defs>
                <circle className="find__glow" cy="-22" r="58" fill="url(#find-glow)" />
                <ellipse cy="0" rx="11" ry="4" fill="#32131c" opacity="0.25" />
                <path d="M-8 -5h16l-2 5h-12z" fill="#32131c" />
                <path d="M0 -42C9 -42 15 -28 15 -19C15 -10 9 -5 0 -5S-15 -10 -15 -19C-15 -28 -9 -42 0 -42Z" fill="url(#find-egg)" stroke="#8a5a1c" strokeWidth="0.8" />
                <path d="M-8 -30C-10 -25 -10.500 -20 -9.500 -15" fill="none" stroke="#fff6df" strokeWidth="1.6" strokeLinecap="round" opacity="0.8" />
              </svg>
              <span className="find__here">The lodge</span>
            </div>
          </div>

          <div className="find__drive" aria-hidden="true">
            <div className="find__scene" ref={driveRef} />
            {SIGNS.map((sign, i) => (
              <span
                key={sign.name}
                className="find__sign"
                ref={(el) => {
                  signs.current[i] = el;
                }}
              >
                <span className={`find__sign-text find__sign-text--${sign.kind}`}>{sign.name}</span>
              </span>
            ))}
          </div>

          <div className="find__way">
            <h3 className="find__from" id="find-way">
              Coming from Kumasi
            </h3>
            <ol className="find__steps" aria-labelledby="find-way">
              {DIRECTIONS.map((text, i) => (
                <li key={text} data-at={i === step ? 'now' : i < step ? 'done' : 'next'} aria-current={mode !== 'still' && i === step ? 'step' : undefined}>
                  <span className="find__bar" aria-hidden="true">
                    <span
                      ref={(el) => {
                        bars.current[i] = el;
                      }}
                    />
                  </span>
                  {mode === 'cinema' ? (
                    <button type="button" className="find__step" onClick={() => goTo(i)}>
                      {text}
                    </button>
                  ) : (
                    <p className="find__step">{text}</p>
                  )}
                </li>
              ))}
            </ol>
          </div>

          <p className="find__credit">
            Map data ©{' '}
            <a href="https://www.openstreetmap.org/copyright" rel="noopener noreferrer">
              OpenStreetMap contributors
            </a>
            {mode === 'still' ? null : (
              <>
                .<span className="find__note"> Houses and trees partly illustrative.</span> Not to scale.
              </>
            )}
          </p>
        </div>
      </div>
    </section>
  );
}
