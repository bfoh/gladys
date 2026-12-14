import raw from '@config';

/**
 * Single source of business data. Edit /property-config.json — nothing else
 * in the codebase should hard-code a phone number, address, price or claim.
 * Unknown values stay null and the matching UI stays hidden.
 */
export type RoomRate = {
  /** Unique within the room; used by the enquiry form. */
  id: string;
  /** What sets this rate apart, in the lodge's words ("With A.C."). Null when the room has one plain rate. */
  label: string | null;
  /** Nightly rate in Ghana cedis, tax included. */
  ghs: number;
};

export type Room = {
  id: string;
  name: string;
  /** Bed description, once the lodge confirms it. Null leaves it out. */
  bed: string | null;
  /** One or two sentences about the room, once the lodge approves them. Null leaves them out. */
  summary: string | null;
  /** Maximum guests, once the lodge confirms it. */
  guests: number | null;
  /** Nightly rates, as the lodge gave them. Empty shows "Rate on request". */
  rates: RoomRate[];
  /**
   * Picture under /media/stills (<still>-640.webp and -1280.webp), shown where the film does not
   * play. Null: the film does not visit this room, so it is left out of the tour and appears only in
   * the price list and the enquiry form. The price list's own pictures of the room come from
   * scripts/prepare-rooms.mjs; a room with neither a still nor a photo stands behind a shut arch.
   */
  still: string | null;
  /** True when the price list's pictures of the room are cut from a photograph, not from the 3D rendering. */
  photo?: boolean;
  /**
   * True until the owner has approved the room's 3D rendering as a fair picture of it. Blocks
   * launch (scripts/launch-check.mjs). The picture is labelled "3D rendering" either way.
   */
  concept: boolean;
};

export type PropertyConfig = {
  name: string;
  country: string;
  timezone: string;
  mode: 'preview' | 'live';
  city: string | null;
  region: string | null;
  /** Street and landmark, in the owner's words. */
  address: string | null;
  /** GhanaPost GPS address, from the plate on the lodge's wall. */
  digitalAddress: string | null;
  coordinates: { latitude: number; longitude: number } | null;
  /** Numbers to call, the main one first. Remove one here and it goes from the whole site. */
  phonesE164: string[];
  whatsAppE164: string | null;
  email: string | null;
  bookingUrl: string | null;
  enquiryEndpoint: string | null;
  canonicalOrigin: string | null;
  /** The lodge's own Google Maps listing, and directions to it. */
  mapUrl: string | null;
  directionsUrl: string | null;
  rooms: Room[];
  /** Who approved the AI aerial and evening views as a fair picture of the property, and when. */
  renderingsApproved: string | null;
  amenities: unknown[];
  testimonials: unknown[];
  /** What the lodge's family says of Gladys: their words, with the spelling tidied. Null leaves the section out. */
  history: { lead: string; more: string; by: string } | null;
  /** Who agreed to the tidied wording, and when. */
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
const phones = (property.phonesE164 ?? []).map((v) => v.trim()).filter((v) => E164.test(v));

export const contact = {
  phones,
  /** The number to show where there is room for one. */
  phone: phones[0] ?? null,
  whatsApp:
    clean(property.whatsAppE164) && E164.test(property.whatsAppE164!.trim()) ? property.whatsAppE164!.trim() : null,
  email: clean(property.email) && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(property.email!.trim()) ? property.email!.trim() : null,
  bookingUrl: httpUrl(property.bookingUrl),
  mapUrl: httpUrl(property.mapUrl),
  directionsUrl: httpUrl(property.directionsUrl),
  /** Same-origin path ("/api/enquiry") or absolute https URL. */
  enquiryEndpoint: (() => {
    const v = clean(property.enquiryEndpoint);
    if (!v) return null;
    if (v.startsWith('/') && !v.startsWith('//')) return v;
    return httpUrl(v);
  })(),
  city: clean(property.city),
  region: clean(property.region),
  address: clean(property.address),
  digitalAddress: clean(property.digitalAddress),
};

/** "+233205046301" as "+233 20 504 6301". Other countries' numbers are left as they are. */
export function formatPhone(e164: string): string {
  return e164.replace(/^\+233(\d{2})(\d{3})(\d{4})$/, '+233 $1 $2 $3');
}

/** "Mamponteng, Ghana", or the country alone until the town is known. */
export const placeName = [contact.city, property.country].filter(Boolean).join(', ');

export const canonicalOrigin: string | null = (() => {
  const v = httpUrl(property.canonicalOrigin);
  return v ? new URL(v).origin : null;
})();

/** True while no real enquiry destination exists. The form then only previews. */
export const isPreviewOnly =
  property.mode !== 'live' || (!contact.whatsApp && !contact.email && !contact.enquiryEndpoint);

/** Every room, in the order the film visits them. Rates that are not a positive number are dropped. */
export const rooms: Room[] = (property.rooms ?? [])
  .filter((r) => r && r.id && r.name)
  .map((r) => ({ ...r, rates: (r.rates ?? []).filter((rate) => formatRate(rate.ghs) !== null) }));

/** The rooms that have a picture: the ones the tour shows. */
export const tourRooms = rooms.filter((r): r is Room & { still: string } => Boolean(r.still));

/** Whether the price list has a picture of the room, rendered or real. */
export const isPictured = (room: Room) => Boolean(room.still || room.photo);

const lowestRate = (room: Room) => Math.min(...room.rates.map((rate) => rate.ghs));
/** For the price list and the form: lowest rate first, rooms without a rate last. */
export const roomsByRate: Room[] = [...rooms]
  .sort((a, b) => (lowestRate(a) === lowestRate(b) ? 0 : lowestRate(a) - lowestRate(b)))
  .map((r) => ({ ...r, rates: [...r.rates].sort((a, b) => a.ghs - b.ghs) }));

export type RoomChoice = { value: string; label: string; rate: string | null };
/** The enquiry form's value for one rate of a room. The room's id alone means the room at any rate. */
export const choiceValue = (room: Room, rate: RoomRate) => (room.rates.length > 1 ? `${room.id}:${rate.id}` : room.id);
/** What the enquiry form offers: each room, and each of its rates where it has several. */
export const roomChoices: RoomChoice[] = roomsByRate.flatMap((room) => {
  const each = room.rates.map((rate) => ({
    value: choiceValue(room, rate),
    label: rate.label ? `${room.name}, ${rate.label.charAt(0).toLowerCase()}${rate.label.slice(1)}` : room.name,
    rate: formatRate(rate.ghs),
  }));
  if (each.length === 1) return each;
  return [{ value: room.id, label: each.length ? `${room.name}, either option` : room.name, rate: null }, ...each];
});

/** "GH₵ 1,200" when a rate is configured, otherwise null. */
export function formatRate(rate: number | null): string | null {
  if (typeof rate !== 'number' || !Number.isFinite(rate) || rate <= 0) return null;
  return `GH₵ ${new Intl.NumberFormat('en-GH', { maximumFractionDigits: 0 }).format(rate)}`;
}

export const hasContactDetails = Boolean(contact.phone || contact.whatsApp || contact.email || contact.address || contact.city);
