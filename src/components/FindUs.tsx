'use client';

import { useRef } from 'react';
import { contact, formatPhone, property } from '@/lib/property';
import { useReveal } from '@/lib/useReveal';
import { Arrow } from './Arrow';
import { Band } from './Band';
import { CopyButton } from './CopyButton';

/**
 * Names on the map, placed in per cent of the drawing. The towns and the main road are where
 * OpenStreetMap has them; scripts/build-map.mjs prints the towns' positions.
 */
const LABELS = [
  { name: 'Mamponteng', kind: 'town', left: 27.5, top: 53.6 },
  { name: 'Dumanafo', kind: 'town', left: 85.3, top: 41.5 },
  { name: 'Dumanafo Road', kind: 'road', left: 47.5, top: 60 },
  { name: 'Ejura–Kumasi Road', kind: 'road', left: 32.6, top: 32.4, turn: -33 },
] as const;

/** Where the lodge is and how to reach it: a drawn map of the real streets with a lit lamp on the lodge. */
export function FindUs() {
  const ref = useRef<HTMLElement>(null);
  useReveal(ref, 0.3);
  if (!contact.address || !contact.city) return null;
  const town = [contact.city, contact.region, property.country].filter(Boolean).join(', ');

  return (
    <section id="find" className="find" ref={ref} aria-labelledby="find-title">
      <Band kind="scroll" />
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

      <div className="find__inner">
        <div className="find__copy">
          <h2 id="find-title" className="chapter__title find__title">
            {'Look for the\u00a0lamps.'}
          </h2>
          <address>
            <p className="find__address">
              {contact.address}
              <br />
              {town}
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
      <p className="find__credit">
        Map data ©{' '}
        <a href="https://www.openstreetmap.org/copyright" rel="noopener noreferrer">
          OpenStreetMap contributors
        </a>
      </p>
    </section>
  );
}
