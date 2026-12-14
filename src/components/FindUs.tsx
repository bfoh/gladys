'use client';

import { useEffect, useRef, useState } from 'react';
import { createDrive, FOCUS, FRAME, hourAt, paperAt, project, ramp, STEP_STOPS, STEPS } from '@/lib/drive/shot';
import { LazyPlayer, watchNear } from '@/lib/framePlayer';
import { loadGsap } from '@/lib/gsap';
import { contact, formatPhone, property } from '@/lib/property';
import { headerOffset, requestScrollRefresh, useSceneMode } from '@/lib/scene';
import { sequence } from '@/lib/sequences';
import { useReveal } from '@/lib/useReveal';
import { Arrow } from './Arrow';
import { Band } from './Band';
import { CopyButton } from './CopyButton';

/**
 * Names on the flat map, placed in per cent of the drawing. The towns and the main road are where
 * OpenStreetMap has them, Mamponteng's set a little clear of the first turning; scripts/build-map.mjs prints them.
 */
const LABELS = [
  { name: 'Mamponteng', kind: 'town', left: 22.5, top: 60.5 },
  { name: 'Dumanafo', kind: 'town', left: 85.3, top: 41.5 },
  { name: 'Dumanafo Road', kind: 'road', left: 37, top: 60 },
  { name: 'Ejura–Kumasi Road', kind: 'road', left: 32.6, top: 32.4, turn: -33 },
] as const;

const drive = createDrive();

/** Names over the film, in metres from the lodge's pin (x east, y up, z south). The lodge's comes back at the end of the drive. */
const SIGNS = [
  { name: 'The lodge', at: [8, 8.4, -17], kind: 'here' },
  { name: 'Ejura–Kumasi Road', at: [drive.path.at(430).x, 0, drive.path.at(430).z], kind: 'road' },
  { name: 'Mamponteng', at: [-1150, 0, -170], kind: 'town' },
  { name: 'Dumanafo Road', at: [drive.path.at(1250).x, 0, drive.path.at(1250).z], kind: 'road' },
] as const;

/** The way, as OpenStreetMap routes it (scripts/drive/town.mjs). `turn` numbers the junctions, here and on both maps. */
type Way = 'left' | 'right';
const DIRECTIONS: readonly { text: string; turn?: number; way?: Way }[] = [
  { text: 'Follow the Ejura–Kumasi Road to Mamponteng.' },
  { text: 'Turn right onto Dumanafo Road.', turn: 1, way: 'right' },
  { text: 'After 1.3 km, turn left.', turn: 2, way: 'left' },
  { text: 'After 130 m, turn left again. The lodge is on your right.', turn: 3, way: 'left' },
];

/** What the card over the film says on the way up to each turning, and then to the gate. */
const AHEAD: readonly { say: string; then: string; way: Way; turn?: number }[] = [
  { say: 'Turn right', then: 'onto Dumanafo Road', way: 'right', turn: 1 },
  { say: 'Turn left', then: 'off Dumanafo Road', way: 'left', turn: 2 },
  { say: 'Turn left again', then: 'into the lodge’s street', way: 'left', turn: 3 },
  { say: 'The lodge', then: 'on your right', way: 'right' },
];

/** The turnings on the flat map, in per cent of the drawing: it is 4 km wide and 2 km high about the pin. */
const TURNS = drive.path.junctions.map(([x, z], i) => ({ x, z, way: DIRECTIONS[i + 1].way!, left: 50 + x / 40, top: 50 + z / 20 }));

const metres = (m: number) => (m >= 950 ? `In ${(m / 1000).toFixed(1)} km` : m >= 18 ? `In ${Math.round(m / 10) * 10} m` : 'Now');

function TurnArrow({ way }: { way?: Way }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" style={way === 'left' ? { scale: '-1 1' } : undefined}>
      <path d={way ? 'M6 20v-7a4 4 0 0 1 4-4h9M14 4l5 5-5 5' : 'M12 20V4M6 10l6-6 6 6'} fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="square" />
    </svg>
  );
}

/**
 * 05 · Find us. The scroll drives a car from the Ejura–Kumasi Road to the lodge's gate, over the real streets,
 * while the afternoon turns to evening and the lamps come on. The film is made in Blender (scripts/drive); the
 * page hangs the turnings, the names and the distances over it, from the same camera (src/lib/drive/shot.ts).
 * The flat map stands in until the film is there, and stays, with the directions, where motion is off.
 */
export function FindUs() {
  const ref = useRef<HTMLElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const driveRef = useRef<HTMLDivElement>(null);
  const signs = useRef<(HTMLSpanElement | null)[]>([]);
  const marks = useRef<(HTMLSpanElement | null)[]>([]);
  const bars = useRef<(HTMLSpanElement | null)[]>([]);
  const cardRef = useRef<HTMLDivElement>(null);
  const distanceRef = useRef<HTMLSpanElement>(null);
  const [step, setStep] = useState(0);
  const [ahead, setAhead] = useState(0);
  const [lit, setLit] = useState(false);
  const mode = useSceneMode() ?? 'still';
  // Low: while the drive is held the section is five screens tall, so little of it ever shows at once.
  useReveal(ref, 0.1);

  useEffect(() => {
    const root = ref.current;
    const track = trackRef.current;
    const holder = driveRef.current;
    if (!root || !track || !holder || mode === 'still') return;

    let dead = false;
    let near = false;
    let ready = false;
    let player: LazyPlayer | null = null;
    let set: 'd' | 'm' | null = null;
    let [width, height] = [holder.clientWidth, holder.clientHeight];
    let paper = '';
    const state = { p: 0 };
    const focus = { x: FOCUS, y: 0.15 };
    const { path, travel } = drive;
    const gate = path.length - 15.5;
    const header = headerOffset();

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
      // A wide film loses height to the directions: from the sky side at the gate, from the ground side before it.
      if (set === 'd') focus.y = 0.15 + 0.5 * ramp(p, 0.82, 0.92);
      player?.setProgress(p);
      if (!ready || !set) return;

      const hour = hourAt(p);
      const colour = paperAt(hour);
      if (colour !== paper) root.style.setProperty('--ground', (paper = colour));
      setLit(hour.night >= 0.34);
      root.toggleAttribute('data-dusk', hour.night > 0.08 && hour.night < 0.34);

      // The overlays stand on the picture that is showing, so they are worked out for that frame, not for the
      // scroll between two of them. The picture is cut to cover the stage.
      const { width: w, height: h, count } = FRAME[set];
      const at = Math.round(p * (count - 1)) / (count - 1);
      const aspect = w / h;
      const shot = drive.shot(at, aspect);
      const across = Math.max(width, height * aspect);
      const down = across / aspect;
      const { x: fx, y: fy } = focus;
      const place = (el: HTMLElement | null, point: [number, number, number], seen: number) => {
        if (!el) return;
        const spot = seen > 0 ? project(shot, aspect, point) : null;
        el.style.opacity = spot ? seen.toFixed(3) : '0';
        if (!spot) return;
        const x = spot[0] * across + (width - across) * fx;
        // Never under the header.
        const y = Math.max(header + 44, spot[1] * down + (height - down) * fy);
        el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
        return y;
      };
      const opening = ramp(p, 0.035, 0.075) * (1 - ramp(p, 0.105, 0.14));
      SIGNS.forEach((sign, i) => place(signs.current[i], [...sign.at], sign.kind === 'here' ? Math.max(opening, ramp(p, 0.94, 0.975)) : opening));

      const travelled = travel(at);
      const next = path.turns.findIndex((s) => travelled < s + 9);
      const coming = next === -1 ? TURNS.length : next;
      TURNS.forEach(({ x, z }, i) => {
        const el = marks.current[i];
        const left = path.turns[i] - travelled;
        const close = i === coming ? ramp(p, 0.14, 0.17) * (1 - ramp(left, 330, 420)) : 0;
        // Passed: it goes as the car comes out of the turn.
        const going = left < 0 ? 1 - ramp(-left, 2, 9) : 1;
        const y = place(el, [x, 0, z], Math.max(opening, close * going));
        // The sign stands lower where the header would cut it off.
        if (y !== undefined) el?.style.setProperty('--stem', `${Math.round(Math.max(16, Math.min(92, y - header - 60)))}px`);
        el?.toggleAttribute('data-near', close > 0);
      });
      setAhead(coming);
      const card = cardRef.current;
      if (card) card.style.opacity = (ramp(p, 0.135, 0.165) * (1 - ramp(p, 0.93, 0.955))).toFixed(3);
      if (distanceRef.current) distanceRef.current.textContent = metres((path.turns[coming] ?? gate) - travelled);
    };

    /** Back to the flat map on ivory paper. */
    const daylight = () => {
      paper = '';
      root.style.removeProperty('--ground');
      delete root.dataset.drive;
      delete root.dataset.dusk;
      setLit(false);
    };
    /** The film comes in two shapes; a tablet turned on its side changes over. */
    const choose = () => {
      const want = mode === 'cinema' || width > height ? 'd' : 'm';
      if (set === want) return;
      player?.sleep();
      set = want;
      [focus.x, focus.y] = want === 'd' ? [FOCUS, 0.15] : [0.5, 0.45];
      const source = sequence('drive', want);
      if (!source) return;
      const canvas = document.createElement('canvas');
      holder.replaceChildren(canvas);
      player = new LazyPlayer(canvas, source, {
        focus,
        ...(want === 'd' ? { ahead: 12, maxCache: 24, prefetch: 40, keepBytes: 120 } : { ahead: 12, maxCache: 24, prefetch: 60, maxDpr: 1.5 }),
        onFirstDraw: () => {
          if (dead) return;
          ready = true;
          root.dataset.drive = 'film';
          show();
        },
      });
      player.setProgress(state.p);
      if (near) player.wake();
    };
    choose();

    const stopWatching = watchNear(
      root,
      () => {
        near = true;
        player?.wake();
      },
      () => {
        near = false;
        player?.sleep();
      },
    );
    const sized = new ResizeObserver(() => {
      [width, height] = [holder.clientWidth, holder.clientHeight];
      choose();
      show();
    });
    sized.observe(holder);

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
      player?.sleep();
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
        <div className="find__stage">
          <div className="find__map" aria-hidden="true">
            <div className="find__sheet">
              {/* Not lazy: Chrome never starts a lazy picture whose clip is shut, so the sheet opened with no streets on it. */}
              <img src="/media/map.svg" width={2000} height={1000} alt="" fetchPriority="low" decoding="async" />
              {TURNS.map(({ way, left, top }, i) => (
                <span key={left} className="find__spot" style={{ left: `${left}%`, top: `${top}%` }}>
                  <span className="find__badge">
                    {i + 1}
                    <TurnArrow way={way} />
                  </span>
                </span>
              ))}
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
            {TURNS.map(({ way }, i) => (
              <span
                key={i}
                className="find__sign find__mark"
                ref={(el) => {
                  marks.current[i] = el;
                }}
              >
                <span className="find__ring" />
                <span className="find__stem" />
                <span className="find__badge">
                  {i + 1}
                  <TurnArrow way={way} />
                </span>
              </span>
            ))}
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
            <div className="find__card" ref={cardRef}>
              <span className="find__card-arrow">
                <TurnArrow way={AHEAD[ahead].way} />
              </span>
              <span className="find__card-say">
                <span className="find__card-far" ref={distanceRef} />
                <strong>{AHEAD[ahead].say}</strong>
                <span>{AHEAD[ahead].then}</span>
              </span>
              {AHEAD[ahead].turn ? <span className="find__card-no">{AHEAD[ahead].turn}</span> : null}
            </div>
          </div>

          <div className="find__way">
            <h3 className="find__from" id="find-way">
              Coming from Kumasi
            </h3>
            <ol className="find__steps" aria-labelledby="find-way">
              {DIRECTIONS.map((line, i) => {
                const words = (
                  <>
                    <span className="find__badge" aria-hidden="true">
                      {line.turn}
                      <TurnArrow way={line.way} />
                    </span>
                    <span>{line.text}</span>
                  </>
                );
                return (
                  <li key={line.text} data-at={i === step ? 'now' : i < step ? 'done' : 'next'} aria-current={mode !== 'still' && i === step ? 'step' : undefined}>
                    <span className="find__bar" aria-hidden="true">
                      <span
                        ref={(el) => {
                          bars.current[i] = el;
                        }}
                      />
                    </span>
                    {mode === 'cinema' ? (
                      <button type="button" className="find__step" onClick={() => goTo(i)}>
                        {words}
                      </button>
                    ) : (
                      <p className="find__step">{words}</p>
                    )}
                  </li>
                );
              })}
            </ol>
          </div>

          <p className="find__credit">
            Map data ©{' '}
            <a href="https://www.openstreetmap.org/copyright" rel="noopener noreferrer">
              OpenStreetMap contributors
            </a>
            {mode === 'still' ? null : (
              <>
                . <span>Computer-made view; houses and trees are illustrative.</span>
              </>
            )}
          </p>
        </div>
      </div>
    </section>
  );
}
