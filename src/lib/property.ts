import raw from '@config';

/**
 * Single source of business data. Edit /property-config.json — nothing else
 * in the codebase should hard-code a phone number, address, price or claim.
 * Unknown values stay null and the matching UI stays hidden.
 */
export type Room = {
  id: string;
  name: string;
  bed: string;
  summary: string;
  /** Maximum guests, once the lodge confirms it. */
  guests: number | null;
  /** Nightly rate in Ghana cedis, once the lodge confirms it. Null shows "Rate on request". */
  rateGHS: number | null;
  /** Frame sequence under /media/seq. */
  film: string;
  /** True while the film is a concept rather than the lodge's own room. */
  concept: boolean;
};

export type PropertyConfig = {
  name: string;
  country: string;
  timezone: string;
  mode: 'preview' | 'live';
  city: string | null;
  address: string | null;
  coordinates: { latitude: number; longitude: number } | null;
  phoneE164: string | null;
  whatsAppE164: string | null;
  email: string | null;
  bookingUrl: string | null;
  enquiryEndpoint: string | null;
  canonicalOrigin: string | null;
  mapUrl: string | null;
  rooms: Room[];
  /** Who approved the AI aerial and evening views as a fair picture of the property, and when. */
  renderingsApproved: string | null;
  amenities: unknown[];
  testimonials: unknown[];
  historyApproved: string | null;
  policiesApproved: string | null;
  privacyCopyApproved: string | null;
  analyticsEnabled: boolean;
};

export const property = raw as PropertyConfig;

const E164 = /^\+[1-9]\d{6,14}$/;

function clean(value: string | null): string | null {
  const v = value?.trim();
  return v ? v : null;
}

function httpUrl(value: string | null): string | null {
  const v = clean(value);
  if (!v) return null;
  try {
    const u = new URL(v);
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.toString() : null;
  } catch {
    return null;
  }
}

/** Contact routes that are safe to render. Malformed values are treated as missing. */
export const contact = {
  phone: clean(property.phoneE164) && E164.test(property.phoneE164!.trim()) ? property.phoneE164!.trim() : null,
  whatsApp:
    clean(property.whatsAppE164) && E164.test(property.whatsAppE164!.trim()) ? property.whatsAppE164!.trim() : null,
  email: clean(property.email) && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(property.email!.trim()) ? property.email!.trim() : null,
  bookingUrl: httpUrl(property.bookingUrl),
  mapUrl: httpUrl(property.mapUrl),
  /** Same-origin path ("/api/enquiry") or absolute https URL. */
  enquiryEndpoint: (() => {
    const v = clean(property.enquiryEndpoint);
    if (!v) return null;
    if (v.startsWith('/') && !v.startsWith('//')) return v;
    return httpUrl(v);
  })(),
  city: clean(property.city),
  address: clean(property.address),
};

export const canonicalOrigin: string | null = (() => {
  const v = httpUrl(property.canonicalOrigin);
  return v ? new URL(v).origin : null;
})();

/** True while no real enquiry destination exists. The form then only previews. */
export const isPreviewOnly =
  property.mode !== 'live' || (!contact.whatsApp && !contact.email && !contact.enquiryEndpoint);

export const rooms: Room[] = (property.rooms ?? []).filter((r) => r && r.id && r.name);

/** "GH₵ 1,200" when a rate is configured, otherwise null. */
export function formatRate(rate: number | null): string | null {
  if (typeof rate !== 'number' || !Number.isFinite(rate) || rate <= 0) return null;
  return `GH₵ ${new Intl.NumberFormat('en-GH', { maximumFractionDigits: 0 }).format(rate)}`;
}

export const hasContactDetails = Boolean(contact.phone || contact.whatsApp || contact.email || contact.address || contact.city);
