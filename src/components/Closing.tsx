'use client';

import { useRef } from 'react';
import { contact, formatPhone, hasContactDetails, isPreviewOnly, property } from '@/lib/property';
import { useReveal } from '@/lib/useReveal';
import { Arrow } from './Arrow';
import { Band } from './Band';
import { MotionToggle } from './MotionToggle';

/** The name the page opened with, to close on. Letters rise from the middle of the word outwards. */
const NAME = 'GLADYS'.split('');

const LINKS = [
  { href: '#rooms', label: 'Rooms' },
  { href: '#rates', label: 'Rates' },
  { href: '#gate', label: 'The gate' },
  { href: '#find', label: 'Find us' },
  { href: '#plan', label: 'Plan your stay' },
  { href: '#top', label: 'Back to top' },
] as const;

export function Closing() {
  const name = useRef<HTMLDivElement>(null);
  useReveal(name, 0.3);
  const year = new Date().getFullYear();
  return (
    <footer className="closing" data-page-region>
      <Band />
      <div className="closing__inner">
        <div className="closing__lead">
          <img
            className="closing__g"
            src="/brand/optimized/logo-symbol-320.webp"
            srcSet="/brand/optimized/logo-symbol-160.webp 160w, /brand/optimized/logo-symbol-320.webp 320w"
            sizes="(max-width: 767px) 64px, 88px"
            width={320}
            height={320}
            alt=""
            loading="lazy"
            decoding="async"
          />
          <p className="display closing__title">
            {/* The display face sets W and w with a wide gap after them; these pull the next letter in. */}
            <span className="kern-w">W</span>e look for<span className="kern-w">w</span>ard to{' '}
            <span className="kern-w">w</span>elcoming you.
          </p>
          <p className="closing__action">
            <a className="btn btn--gold btn--large" href="#plan">
              Plan your stay
              <Arrow />
            </a>
          </p>
        </div>

        <div className="closing__cells">
          {hasContactDetails && (contact.address || contact.city) ? (
            <div className="closing__cell">
              <h2 className="closing__label">Visit</h2>
              <address>
                {contact.address ? <p>{contact.address}</p> : null}
                <p>{[contact.city, contact.region, property.country].filter(Boolean).join(', ')}</p>
              </address>
              {contact.directionsUrl ? (
                <p className="closing__row">
                  <a href={contact.directionsUrl} target="_blank" rel="noopener noreferrer">
                    Get directions<span className="visually-hidden"> in Google Maps (opens in a new tab)</span>
                  </a>
                </p>
              ) : null}
            </div>
          ) : null}
          {contact.phones.length || contact.email ? (
            <div className="closing__cell">
              <h2 className="closing__label">Call</h2>
              <address>
                <ul>
                  {contact.phones.map((phone) => (
                    <li className="closing__row" key={phone}>
                      <a href={`tel:${phone}`}>{formatPhone(phone)}</a>
                      {phone === contact.whatsApp ? (
                        <a href={`https://wa.me/${phone.slice(1)}`} target="_blank" rel="noopener noreferrer">
                          WhatsApp<span className="visually-hidden"> (opens in a new tab)</span>
                        </a>
                      ) : null}
                    </li>
                  ))}
                  {contact.email ? (
                    <li className="closing__row">
                      <a href={`mailto:${contact.email}`}>{contact.email}</a>
                    </li>
                  ) : null}
                </ul>
              </address>
            </div>
          ) : null}
          <nav className="closing__cell" aria-label="Footer">
            <h2 className="closing__label">Explore</h2>
            <ul className="closing__links">
              {LINKS.map((link) => (
                <li className="closing__row" key={link.href}>
                  <a href={link.href}>{link.label}</a>
                </li>
              ))}
            </ul>
          </nav>
        </div>

        <div className="closing__name" ref={name} aria-hidden="true">
          {NAME.map((letter, i) => (
            <span className="closing__letter" key={i}>
              <span style={{ '--from-middle': Math.abs(i - (NAME.length - 1) / 2) - 0.5 } as React.CSSProperties}>{letter}</span>
            </span>
          ))}
        </div>

        <div className="closing__foot">
          <div>
            <p className="closing__legal">
              © {year} {property.name}, {property.country}.
              {isPreviewOnly ? ' Preview site: the enquiry form does not send yet.' : ''}
            </p>
            <p className="closing__legal">
              Aerial and evening views are digital renderings made from a photograph of the lodge. The walk through
              the rooms is a 3D rendering modelled on photographs of them, and the room pictures come from it; the
              Deluxe is a photograph.
            </p>
          </div>
          <MotionToggle className="motion-toggle--on-dark" />
        </div>
      </div>
    </footer>
  );
}
