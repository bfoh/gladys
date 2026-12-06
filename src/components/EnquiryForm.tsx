'use client';

import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import {
  emptyEnquiry,
  formatDate,
  LIMITS,
  mailtoHref,
  plural,
  summaryText,
  todayAtProperty,
  toSummary,
  validateEnquiry,
  whatsAppHref,
  type EnquiryErrors,
  type EnquirySummary,
  type EnquiryValues,
} from '@/lib/enquiry';
import { contact, isPreviewOnly, property, rooms } from '@/lib/property';
import { SELECT_ROOM_EVENT } from '@/lib/scene';
import { Arrow } from './Arrow';

/**
 * Honest enquiry form.
 *
 * What it can truthfully say depends on property-config.json:
 * - No destination, or mode "preview": validates, shows a summary and says
 *   plainly that nothing was sent. The visitor can copy the summary.
 * - WhatsApp / email configured (mode "live"): offers links that open a
 *   prepared message. Opening one is never reported as "sent".
 * - enquiryEndpoint configured (mode "live"): POSTs JSON and reports success
 *   only on a 2xx response; anything else is shown as a failure.
 * Form contents are never passed to analytics.
 */

type Phase =
  | { kind: 'editing' }
  | { kind: 'sending'; summary: EnquirySummary }
  | { kind: 'review'; summary: EnquirySummary; sendError?: string }
  | { kind: 'sent'; summary: EnquirySummary };

const FIELD_ORDER: (keyof EnquiryValues)[] = ['checkIn', 'checkOut', 'adults', 'children', 'room', 'name', 'contact', 'message'];

const FIELD_LABEL: Record<keyof EnquiryValues, string> = {
  checkIn: 'Check-in',
  checkOut: 'Check-out',
  adults: 'Adults',
  children: 'Children',
  room: 'Room',
  name: 'Your name',
  contact: 'Email or phone',
  message: 'Message',
};

const SEND_TIMEOUT_MS = 15_000;
const canSend = !isPreviewOnly && Boolean(contact.enquiryEndpoint);

async function copyText(text: string, fallbackSource: HTMLElement | null): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* fall through to the selection method */
  }
  try {
    if (!fallbackSource) return false;
    const selection = window.getSelection();
    const range = document.createRange();
    range.selectNodeContents(fallbackSource);
    selection?.removeAllRanges();
    selection?.addRange(range);
    const ok = document.execCommand('copy');
    selection?.removeAllRanges();
    return ok;
  } catch {
    return false;
  }
}

export function EnquiryForm() {
  const uid = useId();
  const id = (name: string) => `${uid}-${name}`;
  const [values, setValues] = useState<EnquiryValues>(emptyEnquiry);
  const [errors, setErrors] = useState<EnquiryErrors>({});
  const [phase, setPhase] = useState<Phase>({ kind: 'editing' });
  const [today, setToday] = useState<string | undefined>(undefined);
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'failed'>('idle');
  const errorSummaryRef = useRef<HTMLDivElement>(null);
  const resultRef = useRef<HTMLDivElement>(null);
  const summaryTextRef = useRef<HTMLPreElement>(null);
  const firstFieldRef = useRef<HTMLInputElement>(null);
  const focusTarget = useRef<'errors' | 'result' | 'form' | null>(null);

  // Date limits depend on "now", so they are set after mount to keep server and client HTML identical.
  useEffect(() => setToday(todayAtProperty()), []);

  // "Enquire about this room" in the rooms chapter pre-selects the room here.
  const [picked, setPicked] = useState(0);
  useEffect(() => {
    const onPick = (event: Event) => {
      const id = (event as CustomEvent<string>).detail;
      if (!rooms.some((r) => r.id === id)) return;
      setValues((v) => ({ ...v, room: id }));
      setPhase((p) => (p.kind === 'review' ? { kind: 'editing' } : p));
      setPicked((n) => n + 1);
    };
    window.addEventListener(SELECT_ROOM_EVENT, onPick);
    return () => window.removeEventListener(SELECT_ROOM_EVENT, onPick);
  }, []);

  useEffect(() => {
    const target = focusTarget.current;
    focusTarget.current = null;
    if (target === 'errors') errorSummaryRef.current?.focus();
    else if (target === 'result') resultRef.current?.focus();
    else if (target === 'form') firstFieldRef.current?.focus();
  }, [phase, errors]);

  const set = (name: keyof EnquiryValues) => (event: { target: { value: string } }) => {
    const value = event.target.value;
    setValues((v) => ({ ...v, [name]: value }));
    // Clear a field's error as soon as it is edited; it is re-checked on submit.
    setErrors((e) => {
      if (!e[name]) return e;
      const next = { ...e };
      delete next[name];
      return next;
    });
  };

  const send = async (summary: EnquirySummary) => {
    if (!contact.enquiryEndpoint) return;
    setPhase({ kind: 'sending', summary });
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), SEND_TIMEOUT_MS);
    try {
      const response = await fetch(contact.enquiryEndpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ ...summary, property: property.name, timezone: property.timezone }),
        signal: controller.signal,
      });
      focusTarget.current = 'result';
      if (response.ok) setPhase({ kind: 'sent', summary });
      else
        setPhase({
          kind: 'review',
          summary,
          sendError:
            response.status === 429
              ? 'Too many enquiries were sent from this connection. Wait a few minutes and try again.'
              : `The enquiry service did not accept it (error ${response.status}).`,
        });
    } catch (error) {
      focusTarget.current = 'result';
      const timedOut = error instanceof DOMException && error.name === 'AbortError';
      setPhase({
        kind: 'review',
        summary,
        sendError: timedOut
          ? 'The enquiry service took too long to respond.'
          : 'The enquiry service could not be reached. Check your connection.',
      });
    } finally {
      window.clearTimeout(timer);
    }
  };

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (phase.kind === 'sending') return;
    const found = validateEnquiry(values);
    setErrors(found);
    if (Object.keys(found).length > 0) {
      focusTarget.current = 'errors';
      return;
    }
    const summary = toSummary(values);
    setCopyState('idle');
    if (canSend) {
      void send(summary);
    } else {
      focusTarget.current = 'result';
      setPhase({ kind: 'review', summary });
    }
  };

  const errorList = FIELD_ORDER.filter((name) => errors[name]);
  const describedBy = (name: keyof EnquiryValues, hint?: string) =>
    [hint, errors[name] ? id(`${name}-error`) : undefined].filter(Boolean).join(' ') || undefined;

  const fieldError = (name: keyof EnquiryValues) =>
    errors[name] ? (
      <p className="field__error" id={id(`${name}-error`)}>
        {errors[name]}
      </p>
    ) : null;

  /* ---------- Result states ---------- */

  if (phase.kind === 'review' || phase.kind === 'sent') {
    const { summary } = phase;
    const text = summaryText(summary);
    const sent = phase.kind === 'sent';
    const sendError = phase.kind === 'review' ? phase.sendError : undefined;
    const drafts = !isPreviewOnly && (contact.whatsApp || contact.email);

    let heading: string;
    let explanation: string;
    if (sent) {
      heading = 'Enquiry sent';
      explanation =
        'The lodge’s enquiry service accepted your details. This is a request, not a confirmed booking.';
    } else if (sendError) {
      heading = 'Your enquiry was not sent';
      explanation = `${sendError} Your details are below — nothing has been lost.`;
    } else if (isPreviewOnly) {
      heading = 'Preview — no enquiry has been sent';
      explanation =
        'This site is not yet connected to the lodge, so your details have not gone anywhere. You can copy the summary to keep or share it yourself.';
    } else {
      heading = 'Not sent yet';
      explanation = 'Check the summary, then choose how to send it. Nothing is sent until you send it in that app.';
    }

    return (
      <div
        className={`enquiry-result${sent ? ' is-sent' : ''}${sendError ? ' is-error' : ''}`}
        ref={resultRef}
        tabIndex={-1}
        role="group"
        aria-labelledby={id('result-title')}
      >
        <p className="enquiry-result__status" id={id('result-title')} role={sendError ? 'alert' : 'status'}>
          {heading}
        </p>
        <p className="enquiry-result__explain">{explanation}</p>

        <dl className="enquiry-result__list">
          <div>
            <dt>Check-in</dt>
            <dd>{formatDate(summary.checkIn)}</dd>
          </div>
          <div>
            <dt>Check-out</dt>
            <dd>
              {formatDate(summary.checkOut)} <span className="muted">({plural(summary.nights, 'night', 'nights')})</span>
            </dd>
          </div>
          <div>
            <dt>Guests</dt>
            <dd>
              {plural(summary.adults, 'adult', 'adults')}
              {summary.children ? `, ${plural(summary.children, 'child', 'children')}` : ''}
            </dd>
          </div>
          <div>
            <dt>Name</dt>
            <dd>{summary.name}</dd>
          </div>
          <div>
            <dt>{summary.contactKind === 'email' ? 'Email' : 'Phone'}</dt>
            <dd>{summary.contact}</dd>
          </div>
          {summary.room ? (
            <div>
              <dt>Room</dt>
              <dd>{summary.room}</dd>
            </div>
          ) : null}
          {summary.message ? (
            <div>
              <dt>Message</dt>
              <dd className="enquiry-result__message">{summary.message}</dd>
            </div>
          ) : null}
        </dl>
        <pre className="visually-hidden" ref={summaryTextRef} aria-hidden="true">
          {text}
        </pre>

        <div className="enquiry-result__actions">
          {sendError && canSend ? (
            <button type="button" className="btn btn--primary" onClick={() => void send(summary)}>
              Try sending again
              <Arrow />
            </button>
          ) : null}
          {!sent && drafts && contact.whatsApp ? (
            <a className="btn btn--primary" href={whatsAppHref(contact.whatsApp, text)} target="_blank" rel="noopener noreferrer">
              Open WhatsApp with this message
              <Arrow />
            </a>
          ) : null}
          {!sent && drafts && contact.email ? (
            <a className="btn btn--outline" href={mailtoHref(contact.email, text)}>
              Open an email with this message
            </a>
          ) : null}
          <button
            type="button"
            className="btn btn--outline"
            onClick={async () => setCopyState((await copyText(text, summaryTextRef.current)) ? 'copied' : 'failed')}
          >
            Copy summary
          </button>
          {!sent ? (
            <button
              type="button"
              className="text-link"
              onClick={() => {
                focusTarget.current = 'form';
                setPhase({ kind: 'editing' });
              }}
            >
              Edit details
            </button>
          ) : null}
        </div>
        <p className="enquiry-result__copy" role="status" aria-live="polite">
          {copyState === 'copied' ? 'Summary copied.' : ''}
          {copyState === 'failed' ? 'Copying was blocked by the browser. Select the details above and copy them manually.' : ''}
        </p>
        {!sent && drafts ? (
          <p className="enquiry-result__note">
            WhatsApp and email links open a prepared draft on your device. This page cannot tell whether you sent it.
          </p>
        ) : null}
      </div>
    );
  }

  /* ---------- Editing ---------- */

  const sending = phase.kind === 'sending';

  return (
    <form className="enquiry" noValidate onSubmit={onSubmit} aria-describedby={id('form-note')}>
      {errorList.length > 0 ? (
        <div className="enquiry__errors" role="alert" tabIndex={-1} ref={errorSummaryRef} aria-labelledby={id('errors-title')}>
          <p id={id('errors-title')}>
            {errorList.length === 1 ? 'Fix 1 field to continue' : `Fix ${errorList.length} fields to continue`}
          </p>
          <ul>
            {errorList.map((name) => (
              <li key={name}>
                <a href={`#${id(name)}`}>
                  {FIELD_LABEL[name]}: {errors[name]}
                </a>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <fieldset className="enquiry__group">
        <legend>Dates</legend>
        <div className="enquiry__row">
          <div className="field">
            <label htmlFor={id('checkIn')}>Check-in</label>
            <input
              ref={firstFieldRef}
              id={id('checkIn')}
              name="checkIn"
              type="date"
              required
              min={today}
              value={values.checkIn}
              onChange={set('checkIn')}
              aria-invalid={errors.checkIn ? true : undefined}
              aria-describedby={describedBy('checkIn')}
            />
            {fieldError('checkIn')}
          </div>
          <div className="field">
            <label htmlFor={id('checkOut')}>Check-out</label>
            <input
              id={id('checkOut')}
              name="checkOut"
              type="date"
              required
              min={values.checkIn || today}
              value={values.checkOut}
              onChange={set('checkOut')}
              aria-invalid={errors.checkOut ? true : undefined}
              aria-describedby={describedBy('checkOut')}
            />
            {fieldError('checkOut')}
          </div>
        </div>
      </fieldset>

      <fieldset className="enquiry__group">
        <legend>{rooms.length > 0 ? 'Guests and room' : 'Guests'}</legend>
        <div className="enquiry__row">
          <div className="field">
            <label htmlFor={id('adults')}>Adults</label>
            <input
              id={id('adults')}
              name="adults"
              type="number"
              inputMode="numeric"
              required
              min={1}
              max={LIMITS.maxAdults}
              step={1}
              value={values.adults}
              onChange={set('adults')}
              aria-invalid={errors.adults ? true : undefined}
              aria-describedby={describedBy('adults')}
            />
            {fieldError('adults')}
          </div>
          <div className="field">
            <label htmlFor={id('children')}>
              Children <span className="field__optional">optional</span>
            </label>
            <input
              id={id('children')}
              name="children"
              type="number"
              inputMode="numeric"
              min={0}
              max={LIMITS.maxChildren}
              step={1}
              value={values.children}
              onChange={set('children')}
              aria-invalid={errors.children ? true : undefined}
              aria-describedby={describedBy('children')}
            />
            {fieldError('children')}
          </div>
        </div>
        {rooms.length > 0 ? (
          <div className="field" data-picked={picked > 0 ? picked % 2 : undefined}>
            <label htmlFor={id('room')}>
              Room <span className="field__optional">optional</span>
            </label>
            <select
              id={id('room')}
              name="room"
              value={values.room}
              onChange={set('room')}
              aria-invalid={errors.room ? true : undefined}
              aria-describedby={describedBy('room')}
            >
              <option value="">No preference</option>
              {rooms.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.bed ? `${r.name} · ${r.bed.toLowerCase()}` : r.name}
                </option>
              ))}
            </select>
            {fieldError('room')}
          </div>
        ) : null}
      </fieldset>

      <fieldset className="enquiry__group">
        <legend>Your details</legend>
        <div className="field">
          <label htmlFor={id('name')}>Your name</label>
          <input
            id={id('name')}
            name="name"
            type="text"
            autoComplete="name"
            required
            maxLength={LIMITS.maxName}
            value={values.name}
            onChange={set('name')}
            aria-invalid={errors.name ? true : undefined}
            aria-describedby={describedBy('name')}
          />
          {fieldError('name')}
        </div>
        <div className="field">
          <label htmlFor={id('contact')}>Email or phone</label>
          <input
            id={id('contact')}
            name="contact"
            type="text"
            inputMode="email"
            autoComplete="email"
            autoCapitalize="none"
            spellCheck={false}
            required
            value={values.contact}
            onChange={set('contact')}
            aria-invalid={errors.contact ? true : undefined}
            aria-describedby={describedBy('contact', id('contact-hint'))}
          />
          <p className="field__hint" id={id('contact-hint')}>
            Include the country code with a phone number.
          </p>
          {fieldError('contact')}
        </div>
        <div className="field">
          <label htmlFor={id('message')}>
            Message <span className="field__optional">optional</span>
          </label>
          <textarea
            id={id('message')}
            name="message"
            rows={3}
            maxLength={LIMITS.maxMessage}
            value={values.message}
            onChange={set('message')}
            aria-invalid={errors.message ? true : undefined}
            aria-describedby={describedBy('message')}
          />
          {fieldError('message')}
        </div>
      </fieldset>

      <div className="enquiry__submit">
        <button type="submit" className="btn btn--primary btn--large" disabled={sending}>
          {sending ? 'Sending…' : canSend ? 'Send enquiry' : 'Review enquiry'}
          <Arrow />
        </button>
        <p className="enquiry__note" id={id('form-note')}>
          {isPreviewOnly
            ? 'Preview site: reviewing your enquiry does not send it. Dates are a request, not live availability.'
            : 'Dates are a request, not live availability. Nothing is booked or charged here.'}
        </p>
        {property.privacyCopyApproved ? <p className="enquiry__note">{property.privacyCopyApproved}</p> : null}
      </div>
      <p className="visually-hidden" role="status" aria-live="polite">
        {sending ? 'Sending your enquiry.' : ''}
      </p>
    </form>
  );
}
