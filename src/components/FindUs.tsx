'use client';

import { useEffect, useRef, useState } from 'react';
import { createDrive, FOCUS, FRAME, paperAt, project, ramp, type Drive } from '@/lib/drive/shot';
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

/** The road is the same for both films; the wide one has a camera and a pace of its own. */
const drive = createDrive('m');
let wide: Drive | null = null;
const driveOf = (set: 'd' | 'm') => (set === 'm' ? drive : (wide ??= createDrive('d')));

const [TURN_ONE] = drive.path.turns;
/** A point beside the road: metres along the way, and metres to the left of the car's line. */
const beside = (s: number, left: number): [number, number, number] => {
  const { x, z, heading } = drive.path.at(s);
  return [x + Math.sin(heading) * left, 0, z - Math.cos(heading) * left];
};
/** Names over the film, in metres from the lodge's pin (x east, y up, z south), each with the stretch it shows on. */
const SIGNS = [
  { name: 'The lodge', at: [4.5, 11, -14], kind: 'here', from: Infinity, to: Infinity },
  { name: 'Ejura–Kumasi Road', at: beside(drive.start + 74, 9), kind: 'road', from: drive.start + 8, to: drive.start + 62 },
  { name: 'Dumanafo Road', at: beside(TURN_ONE + 104, 8), kind: 'road', from: TURN_ONE + 30, to: TURN_ONE + 92 },
] as const;

/** The small map on the card: the whole way to scale, drawn from the line the car drives. 5 m to a unit. */
const CHART = (() => {
  const { path, start } = drive;
  const points: string[] = [];
  for (let s = start; s < path.gate; s += 12) points.push(`${(path.at(s).x / 5).toFixed(1)} ${(path.at(s).z / 5).toFixed(1)}`);
  points.push(`${(path.at(path.gate).x / 5).toFixed(1)} ${(path.at(path.gate).z / 5).toFixed(1)}`);
  const badges = [[0, -17], [4, 14], [17, -2]];
  return {
    way: `M${points.join('L')}`,
    // Each number stands a little off its turning, clear of the line.
    turns: path.junctions.map(([x, z], i) => ({ x: x / 5, y: z / 5, bx: x / 5 + badges[i][0], by: z / 5 + badges[i][1] })),
  };
})();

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
  const dotRef = useRef<SVGGElement>(null);
  const doneRef = useRef<SVGPathElement>(null);
  const [step, setStep] = useState(0);
  const [ahead, setAhead] = useState(0);
  const [lit, setLit] = useState(false);
  const mode = useSceneMode() ?? 'still';
  const film = useRef<Drive>(drive);
  // Low: while the drive is held the section is seven screens tall, so little of it ever shows at once.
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
    const focus = { x: FOCUS, y: 0.5 };
    const { path, start } = drive;
    const { gate } = path;
    let { travel, begins, still } = drive;
    let atHome = 1;
    const header = headerOffset();
    /** Where the card stands on the stage. */
    const box = { left: 0, right: 0, bottom: 0 };
    const measure = () => {
      const card = cardRef.current;
      [width, height] = [holder.clientWidth, holder.clientHeight];
      if (!card) return;
      box.left = card.offsetLeft;
      box.right = card.offsetLeft + card.offsetWidth;
      box.bottom = card.offsetTop + card.offsetHeight;
    };
    measure();

    /**
     * The wide film loses height to the header and the directions, more on a short screen. What is cut is chosen so
     * that the car keeps its place between them, and at the end the gate.
     */
    const crop = (p: number) => {
      const seen = height / (Math.max(width, height * 1.6) / 1.6);
      if (seen > 0.995) return 0.5;
      const road = ramp(p, 0, 36 / (FRAME.d.count - 1));
      const home = ramp(p, atHome, still);
      const car = 0.53 + 0.11 * road - (0.56 + 0.1 * road) * seen;
      const top = car + (0.7 - 0.85 * seen - car) * home;
      return Math.min(1, Math.max(0, top / (1 - seen)));
    };

    const show = () => {
      const { p } = state;
      if (set === 'd') focus.y = crop(p);
      begins.forEach((from, i) => {
        const bar = bars.current[i];
        const t = Math.min(1, Math.max(0, (p - from) / ((begins[i + 1] ?? still) - from)));
        if (bar) bar.style.transform = `scaleX(${t.toFixed(4)})`;
      });
      let now = 0;
      while (now < begins.length - 1 && p >= begins[now + 1]) now += 1;
      setStep(now);
      player?.setProgress(p);
      if (!ready || !set) return;

      const hour = film.current.hour(p);
      const colour = paperAt(hour);
      if (colour !== paper) root.style.setProperty('--ground', (paper = colour));
      setLit(hour.night >= 0.34);
      root.toggleAttribute('data-dusk', hour.night > 0.08 && hour.night < 0.34);

      // The overlays stand on the picture that is showing, so they are worked out for that frame, not for the
      // scroll between two of them. The picture is cut to cover the stage.
      const { width: w, height: h, count } = FRAME[set];
      const at = Math.round(p * (count - 1)) / (count - 1);
      const aspect = w / h;
      const shot = film.current.shot(at, aspect);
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
        return [x, y];
      };
      const travelled = travel(at);
      SIGNS.forEach(({ at: spot, kind, from, to }, i) =>
        place(signs.current[i], [...spot], kind === 'here' ? ramp(p, still + (1 - still) * 0.55, still + (1 - still) * 0.8) : ramp(travelled, from, from + 14) * (1 - ramp(travelled, to - 12, to))),
      );
      const next = path.turns.findIndex((s) => travelled < s + 9);
      const coming = next === -1 ? TURNS.length : next;
      TURNS.forEach(({ x, z }, i) => {
        const el = marks.current[i];
        const left = path.turns[i] - travelled;
        const close = i === coming ? 1 - ramp(left, 74, 98) : 0;
        // Passed: it goes as the car comes out of the turn.
        const going = left < 0 ? 1 - ramp(-left, 2, 9) : 1;
        const spot = place(el, [x, 0, z], close * going);
        if (el && spot) {
          // Under the header or the card the sign has a shorter post, then stands a little nearer than its turning.
          const top = spot[0] > box.left - 48 && spot[0] < box.right + 48 ? box.bottom : header;
          const room = spot[1] - top - 60;
          el.style.setProperty('--stem', `${Math.round(Math.max(16, Math.min(92, room)))}px`);
          if (room < 16) {
            el.style.transform = `translate(${spot[0].toFixed(1)}px, ${(spot[1] + Math.min(64, 16 - room)).toFixed(1)}px)`;
            el.style.opacity = (close * going * ramp(room, -70, -48)).toFixed(3);
          }
        }
        el?.toggleAttribute('data-near', close > 0);
      });
      setAhead(coming);
      const card = cardRef.current;
      if (card) card.style.opacity = (1 - ramp(p, still, still + 0.03)).toFixed(3);
      if (distanceRef.current) distanceRef.current.textContent = metres((path.turns[coming] ?? gate) - travelled);
      const here = path.at(travelled);
      dotRef.current?.setAttribute('transform', `translate(${(here.x / 5).toFixed(2)} ${(here.z / 5).toFixed(2)})`);
      doneRef.current?.setAttribute('stroke-dashoffset', (1 - Math.min(1, Math.max(0, (travelled - start) / (gate - start)))).toFixed(4));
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
      film.current = driveOf(want);
      ({ travel, begins, still } = film.current);
      atHome = film.current.when(gate - 60);
      [focus.x, focus.y] = want === 'd' ? [FOCUS, crop(state.p)] : [0.5, 0.5];
      const source = sequence('drive', want);
      if (!source) return;
      const canvas = document.createElement('canvas');
      holder.replaceChildren(canvas);
      player = new LazyPlayer(canvas, source, {
        focus,
        adaptive: true,
        ...(want === 'd' ? { ahead: 14, behind: 4, maxCache: 21, concurrency: 5, prefetch: 90, keepBytes: 260 } : { ahead: 16, maxCache: 26, concurrency: 5, prefetch: 90, maxDpr: 1.5 }),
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
      measure();
      choose();
      show();
    });
    sized.observe(holder);

    let undo = () => {};
    void loadGsap().then(({ gsap, ScrollTrigger }) => {
      if (dead) return;
      // The film follows the scroll as a car follows the road: on a spring that never overshoots. It gathers way and
      // slows down by itself, so a wheel's hard clicks and a finger's flicks both come out as one even glide.
      let want = 0;
      let speed = 0;
      const lag = mode === 'cinema' ? 0.34 : 0.2;
      const follow = (_: number, delta: number) => {
        const dt = Math.min(0.05, delta / 1000);
        const k = 2 / lag;
        const decay = 1 / (1 + k * dt + 0.48 * (k * dt) ** 2 + 0.235 * (k * dt) ** 3);
        const gap = state.p - want;
        const pull = (speed + k * gap) * dt;
        speed = (speed - k * pull) * decay;
        state.p = want + (gap + pull) * decay;
        if (Math.abs(state.p - want) < 0.00005 && Math.abs(speed) < 0.0005) {
          state.p = want;
          speed = 0;
          gsap.ticker.remove(follow);
          moving = false;
        }
        show();
      };
      let moving = false;
      const trigger = ScrollTrigger.create({
        trigger: track,
        start: 'top top',
        end: 'bottom bottom',
        onUpdate: ({ progress }) => {
          want = progress;
          if (!moving) gsap.ticker.add(follow);
          moving = true;
        },
        onRefresh: ({ progress }) => {
          // Arriving part-way down the page: be there at once, rather than driving the whole way to catch up.
          if (moving) return;
          want = state.p = progress;
          show();
        },
      });
      undo = () => {
        gsap.ticker.remove(follow);
        trigger.kill();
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
    window.scrollTo({ top: track.getBoundingClientRect().top + window.scrollY + film.current.stops[i] * held, behavior: 'smooth' });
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
              <svg className="find__chart" viewBox="-292 -22 324 78">
                <path className="find__chart-way" d={CHART.way} />
                <path className="find__chart-done" d={CHART.way} pathLength={1} strokeDasharray="1 1" strokeDashoffset={1} ref={doneRef} />
                {CHART.turns.map(({ x, y, bx, by }, i) => (
                  <g key={x} className="find__chart-turn" data-now={AHEAD[ahead].turn === i + 1 ? '' : undefined}>
                    <circle cx={x} cy={y} r={3.2} />
                    <rect x={bx - 8} y={by - 8} width={16} height={16} />
                    <text x={bx} y={by + 4.4}>
                      {i + 1}
                    </text>
                  </g>
                ))}
                <g ref={dotRef}>
                  <circle className="find__chart-car" r={5.5} />
                </g>
              </svg>
            </div>
          </div>

          <div className="find__way">
            <div className="find__head">
              <h3 className="find__from" id="find-way">
                Coming from Kumasi
              </h3>
              {/* Small screens: the button above has scrolled away by now, and this is where directions are being read. */}
              {contact.directionsUrl ? (
                <a className="btn btn--primary find__google" href={contact.directionsUrl} target="_blank" rel="noopener noreferrer">
                  Directions on Google
                  <span className="visually-hidden"> Maps (opens in a new tab)</span>
                </a>
              ) : null}
            </div>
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
