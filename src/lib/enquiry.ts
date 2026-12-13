import { property, roomChoices } from './property';

export type EnquiryValues = {
  checkIn: string;
  checkOut: string;
  adults: string;
  children: string;
  /** A value from `roomChoices` (a room, or one of its rates), or '' for no preference. */
  room: string;
  name: string;
  contact: string;
  message: string;
};

export type EnquiryErrors = Partial<Record<keyof EnquiryValues, string>>;

export const emptyEnquiry: EnquiryValues = {
  checkIn: '',
  checkOut: '',
  adults: '2',
  children: '',
  room: '',
  name: '',
  contact: '',
  message: '',
};

export const LIMITS = { maxAdults: 30, maxChildren: 20, maxMessage: 1000, maxName: 120, maxNights: 365 } as const;

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Today's calendar date at the property, as YYYY-MM-DD. */
export function todayAtProperty(now: Date = new Date(), timeZone: string = property.timezone): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  return `${get('year')}-${get('month')}-${get('day')}`;
}

function isRealDate(value: string): boolean {
  if (!ISO_DATE.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

export function nightsBetween(checkIn: string, checkOut: string): number {
  const a = Date.parse(`${checkIn}T00:00:00Z`);
  const b = Date.parse(`${checkOut}T00:00:00Z`);
  return Math.round((b - a) / 86_400_000);
}

function wholeNumber(value: string): number | null {
  const v = value.trim();
  if (!/^\d{1,3}$/.test(v)) return null;
  return Number(v);
}

export function contactKind(value: string): 'email' | 'phone' | null {
  const v = value.trim();
  if (/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) return 'email';
  const digits = v.replace(/[\s().-]/g, '');
  if (/^\+?\d{7,15}$/.test(digits)) return 'phone';
  return null;
}

export function validateEnquiry(values: EnquiryValues, today: string = todayAtProperty()): EnquiryErrors {
  const errors: EnquiryErrors = {};

  if (!values.checkIn) errors.checkIn = 'Choose a check-in date.';
  else if (!isRealDate(values.checkIn)) errors.checkIn = 'Enter check-in as a valid date.';
  else if (values.checkIn < today) errors.checkIn = 'Check-in is in the past. Choose today or a later date (Ghana time).';

  if (!values.checkOut) errors.checkOut = 'Choose a check-out date.';
  else if (!isRealDate(values.checkOut)) errors.checkOut = 'Enter check-out as a valid date.';
  else if (!errors.checkIn && values.checkIn) {
    const nights = nightsBetween(values.checkIn, values.checkOut);
    if (nights < 1) errors.checkOut = 'Check-out must be after check-in.';
    else if (nights > LIMITS.maxNights) errors.checkOut = 'Choose a stay of one year or less.';
  }

  const adults = wholeNumber(values.adults);
  if (values.adults.trim() === '') errors.adults = 'Enter the number of adults.';
  else if (adults === null || adults < 1) errors.adults = 'Enter at least 1 adult, as a whole number.';
  else if (adults > LIMITS.maxAdults) errors.adults = `Enter ${LIMITS.maxAdults} adults or fewer, or describe a larger group in the message.`;

  if (values.children.trim() !== '') {
    const children = wholeNumber(values.children);
    if (children === null) errors.children = 'Enter children as a whole number, or leave it empty.';
    else if (children > LIMITS.maxChildren) errors.children = `Enter ${LIMITS.maxChildren} children or fewer.`;
  }

  if (values.room && !roomChoices.some((c) => c.value === values.room)) errors.room = 'Choose a room from the list, or no preference.';

  const name = values.name.trim();
  if (!name) errors.name = 'Enter your name.';
  else if (name.length > LIMITS.maxName) errors.name = `Keep your name under ${LIMITS.maxName} characters.`;

  if (!values.contact.trim()) errors.contact = 'Enter an email address or phone number.';
  else if (!contactKind(values.contact))
    errors.contact = 'Enter a valid email address, or a phone number with country code (for example +233 …).';

  if (values.message.length > LIMITS.maxMessage) errors.message = `Keep the message under ${LIMITS.maxMessage} characters.`;

  return errors;
}

export type EnquirySummary = {
  checkIn: string;
  checkOut: string;
  nights: number;
  adults: number;
  children: number;
  /** Room, option and nightly rate as offered ("Standard, with A.C. (GH₵ 250 per night)"), or null for no preference. */
  room: string | null;
  name: string;
  contact: string;
  contactKind: 'email' | 'phone';
  message: string;
};

function roomText(value: string): string | null {
  const choice = roomChoices.find((c) => c.value === value);
  if (!choice) return null;
  return choice.rate ? `${choice.label} (${choice.rate} per night)` : choice.label;
}

export function toSummary(values: EnquiryValues): EnquirySummary {
  return {
    checkIn: values.checkIn,
    checkOut: values.checkOut,
    nights: nightsBetween(values.checkIn, values.checkOut),
    adults: Number(values.adults.trim()),
    children: values.children.trim() === '' ? 0 : Number(values.children.trim()),
    room: roomText(values.room),
    name: values.name.trim().replace(/\s+/g, ' '),
    contact: values.contact.trim(),
    contactKind: contactKind(values.contact) ?? 'email',
    message: values.message.trim(),
  };
}

export function formatDate(iso: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'UTC',
    weekday: 'short',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date(`${iso}T00:00:00Z`));
}

export function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

export function summaryText(s: EnquirySummary): string {
  const lines = [
    `Stay enquiry — ${property.name}`,
    `Check-in: ${formatDate(s.checkIn)}`,
    `Check-out: ${formatDate(s.checkOut)} (${plural(s.nights, 'night', 'nights')})`,
    `Guests: ${plural(s.adults, 'adult', 'adults')}${s.children ? `, ${plural(s.children, 'child', 'children')}` : ''}`,
    ...(s.room ? [`Room: ${s.room}`] : []),
    `Name: ${s.name}`,
    `${s.contactKind === 'email' ? 'Email' : 'Phone'}: ${s.contact}`,
  ];
  if (s.message) lines.push(`Message: ${s.message}`);
  return lines.join('\n');
}

/** wa.me link with the summary pre-filled. Opening it does not send anything. */
export function whatsAppHref(e164: string, text: string): string {
  return `https://wa.me/${e164.replace(/\D/g, '')}?text=${encodeURIComponent(text)}`;
}

/** mailto link with the summary pre-filled. Opening it does not send anything. */
export function mailtoHref(email: string, text: string): string {
  const subject = `Stay enquiry — ${property.name}`;
  return `mailto:${email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(text)}`;
}
