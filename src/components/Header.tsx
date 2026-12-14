'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { contact, formatPhone, placeName, property } from '@/lib/property';
import { Arrow } from './Arrow';
import { MotionToggle } from './MotionToggle';

// The desktop bar leaves #plan to the "Enquire about a stay" button beside it.
const NAV_LINKS = [
  { href: '#rooms', label: 'Rooms' },
  { href: '#rates', label: 'Rates' },
  { href: '#find', label: 'Find us' },
] as const;

const MENU_LINKS = [...NAV_LINKS, { href: '#plan', label: 'Plan your stay' }] as const;

/** Which header link each part of the page belongs to. */
const PLACES: Record<string, string> = {
  rooms: '#rooms',
  rates: '#rates',
  find: '#find',
  plan: '#plan',
};

const FOCUSABLE = 'a[href], button:not([disabled])';

export function Header() {
  const [compact, setCompact] = useState(false);
  const [open, setOpen] = useState(false);
  const [place, setPlace] = useState('');
  const headerRef = useRef<HTMLElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const restoreFocus = useRef(false);

  // Gently reduce the header once the page has moved.
  useEffect(() => {
    let frame = 0;
    const read = () => {
      frame = 0;
      setCompact(window.scrollY > 24);
    };
    const onScroll = () => {
      if (!frame) frame = window.requestAnimationFrame(read);
    };
    read();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, []);

  // Mark the section under the middle of the screen.
  useEffect(() => {
    const main = document.getElementById('main');
    if (!main) return;
    const here = new Set<string>();
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach(({ target, isIntersecting }) => (isIntersecting ? here.add(target.id) : here.delete(target.id)));
        const last = Array.from(main.children).filter((el) => here.has(el.id)).pop();
        setPlace(last ? (PLACES[last.id] ?? '') : '');
      },
      { rootMargin: '-45% 0px -55% 0px' },
    );
    Array.from(main.children).forEach((el) => {
      if (el.id) io.observe(el);
    });
    return () => io.disconnect();
  }, []);

  const close = useCallback((returnFocus: boolean) => {
    restoreFocus.current = returnFocus;
    setOpen(false);
  }, []);

  // While the menu is open: background inert, page scroll locked, focus kept inside, Escape closes.
  useEffect(() => {
    if (!open) {
      if (restoreFocus.current) {
        restoreFocus.current = false;
        toggleRef.current?.focus();
      }
      return;
    }
    const background = Array.from(document.querySelectorAll<HTMLElement>('[data-page-region]'));
    background.forEach((el) => {
      el.inert = true;
    });
    const previousOverflow = document.documentElement.style.overflow;
    document.documentElement.style.overflow = 'hidden';
    panelRef.current?.querySelector<HTMLElement>(FOCUSABLE)?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        close(true);
        return;
      }
      if (event.key !== 'Tab' || !headerRef.current) return;
      const items = Array.from(headerRef.current.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
        (el) => el.offsetParent !== null,
      );
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      if (event.shiftKey && active === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      }
    };
    const desktop = window.matchMedia('(min-width: 1024px)');
    const onDesktop = () => {
      if (desktop.matches) close(false);
    };
    document.addEventListener('keydown', onKeyDown);
    desktop.addEventListener('change', onDesktop);
    return () => {
      background.forEach((el) => {
        el.inert = false;
      });
      document.documentElement.style.overflow = previousOverflow;
      document.removeEventListener('keydown', onKeyDown);
      desktop.removeEventListener('change', onDesktop);
    };
  }, [open, close]);

  return (
    <header ref={headerRef} className={`site-header${compact ? ' is-compact' : ''}${open ? ' is-open' : ''}`}>
      <div className="site-header__bar">
        <a className="brand" href="#top" aria-label={`${property.name}, back to top`} onClick={() => close(false)}>
          <img
            src="/brand/optimized/logo-horizontal-492.webp"
            srcSet="/brand/optimized/logo-horizontal-246.webp 246w, /brand/optimized/logo-horizontal-492.webp 492w, /brand/optimized/logo-horizontal-738.webp 738w"
            sizes="(max-width: 1023px) 156px, 234px"
            width={492}
            height={164}
            alt=""
            decoding="async"
          />
        </a>

        <nav className="site-nav" aria-label="Primary">
          <ul>
            {NAV_LINKS.map((link) => (
              <li key={link.href}>
                <a href={link.href} aria-current={place === link.href ? 'true' : undefined}>
                  {link.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>

        <a className="btn btn--primary site-header__cta" href="#plan" onClick={() => close(false)}>
          <span className="site-header__cta-long">Enquire about a stay</span>
          <span className="site-header__cta-short" aria-hidden="true">
            Enquire
          </span>
          <Arrow />
        </a>

        <button
          ref={toggleRef}
          type="button"
          className="menu-toggle"
          aria-expanded={open}
          aria-controls="site-menu"
          onClick={() => (open ? close(true) : setOpen(true))}
        >
          <span className="menu-toggle__lines" aria-hidden="true" />
          <span className="visually-hidden">{open ? 'Close menu' : 'Open menu'}</span>
        </button>
      </div>

      <div id="site-menu" ref={panelRef} className="site-menu" hidden={!open}>
        <div className="site-menu__sheet">
        <nav aria-label="Menu">
          <ul>
            {MENU_LINKS.map((link) => (
              <li key={link.href}>
                <a href={link.href} aria-current={place === link.href ? 'true' : undefined} onClick={() => close(false)}>
                  {link.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <div className="site-menu__foot">
          <MotionToggle />
          <p>
            {property.name}, {placeName}
          </p>
          {contact.phone ? (
            <ul className="site-menu__reach">
              <li>
                <a href={`tel:${contact.phone}`}>
                  Call<span className="visually-hidden"> {formatPhone(contact.phone)}</span>
                </a>
              </li>
              {contact.whatsApp ? (
                <li>
                  <a href={`https://wa.me/${contact.whatsApp.slice(1)}`} target="_blank" rel="noopener noreferrer">
                    WhatsApp<span className="visually-hidden"> (opens in a new tab)</span>
                  </a>
                </li>
              ) : null}
              {contact.directionsUrl ? (
                <li>
                  <a href={contact.directionsUrl} target="_blank" rel="noopener noreferrer">
                    Directions<span className="visually-hidden"> in Google Maps (opens in a new tab)</span>
                  </a>
                </li>
              ) : null}
            </ul>
          ) : null}
        </div>
        </div>
      </div>
    </header>
  );
}
