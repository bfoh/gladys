#!/usr/bin/env node
// Publish-readiness check. Reads property-config.json and reports what is
// still missing. Exits 1 while anything blocking remains, so it can gate a deploy.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const path = fileURLToPath(new URL('../property-config.json', import.meta.url));
const config = JSON.parse(readFileSync(path, 'utf8'));

const has = (v) => typeof v === 'string' && v.trim() !== '';
const e164 = (v) => has(v) && /^\+[1-9]\d{6,14}$/.test(v.trim());
const url = (v) => {
  try {
    return has(v) && ['http:', 'https:'].includes(new URL(v).protocol);
  } catch {
    return false;
  }
};

const blocking = [];
const advisory = [];

if (config.name !== 'De Gladys Memorial Lodge') advisory.push(`name is "${config.name}" — check it matches the approved logo spelling.`);
if (config.mode !== 'live') blocking.push('mode is "preview": the form only previews an enquiry and the site asks search engines not to index it. Set "live" once a destination below is verified.');

const destinations = [];
if (has(config.whatsAppE164)) (e164(config.whatsAppE164) ? destinations : blocking).push(e164(config.whatsAppE164) ? 'WhatsApp' : 'whatsAppE164 is not in E.164 form (for example +233XXXXXXXXX).');
if (has(config.email)) (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(config.email.trim()) ? destinations : blocking).push(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(config.email.trim()) ? 'email' : 'email is not a valid address.');
if (has(config.enquiryEndpoint)) destinations.push('enquiry endpoint');
if (destinations.length === 0) blocking.push('No enquiry destination: set at least one of whatsAppE164, email or enquiryEndpoint (and test it end to end).');
if (has(config.enquiryEndpoint)) advisory.push('enquiryEndpoint is set: confirm the server validates input, rate-limits (429), returns 2xx only when the enquiry is stored or delivered, and has been tested with a real submission.');

const phones = Array.isArray(config.phonesE164) ? config.phonesE164 : [];
if (phones.some((p) => !e164(p))) blocking.push('phonesE164 has a number that is not in E.164 form.');
if (!phones.length && !has(config.whatsAppE164) && !has(config.email)) blocking.push('No contact detail (phone, WhatsApp or email) to show guests.');
if (!has(config.city) || !has(config.address)) blocking.push('Location incomplete: city and address are needed so guests can find the lodge.');
if (!url(config.canonicalOrigin)) blocking.push('canonicalOrigin missing: no canonical URL, absolute social image or sitemap is emitted, and robots.txt disallows crawling.');
if (!has(config.privacyCopyApproved)) blocking.push('privacyCopyApproved missing: the form collects a name and contact detail, so approved privacy wording is required.');
if (!has(config.policiesApproved)) advisory.push('policiesApproved missing: check-in/out times, cancellation and payment terms are not published.');
if (!url(config.mapUrl)) advisory.push('mapUrl missing: no "Open map" link.');
if (!config.coordinates) advisory.push('coordinates missing: structured data has no geo (it is never guessed).');
const rooms = Array.isArray(config.rooms) ? config.rooms : [];
if (rooms.length === 0) advisory.push('rooms is empty: the rooms chapter is hidden.');
const unpriced = rooms.filter((r) => !(r.rates ?? []).some((rate) => typeof rate.ghs === 'number' && rate.ghs > 0)).map((r) => r.name);
if (unpriced.length) advisory.push(`No nightly rate for: ${unpriced.join(', ')}. These show "Rate on request" until rates are set.`);
const unpictured = rooms.filter((r) => !r.still && !r.photo).map((r) => r.name);
if (unpictured.length) advisory.push(`No picture of: ${unpictured.join(', ')}. These appear only in the price list and the form, not in the tour.`);
const concept = rooms.filter((r) => r.concept).map((r) => r.name);
if (concept.length) blocking.push(`The rooms are shown as 3D renderings modelled on photographs, not as photographs (${concept.join(', ')}). Get the owner's written approval that each rendering is a fair picture of the room, then set concept to false (the pictures stay labelled "3D rendering"); or replace them with real room photos or footage.`);
const unconfirmed = rooms.filter((r) => !r.guests).map((r) => r.name);
if (unconfirmed.length) advisory.push(`Guest numbers not set for: ${unconfirmed.join(', ')}. Also confirm each room's bed description.`);
if (!has(config.renderingsApproved)) blocking.push('renderingsApproved missing: the aerial and evening views are AI renderings from one photograph. The owner must confirm they match the property (sides, rear, compound, lighting) or supply real drone footage; record who approved it and when.');
if (!Array.isArray(config.amenities) || config.amenities.length === 0) advisory.push('amenities is empty: none are claimed on the page.');
if (!config.history) advisory.push('history missing: nothing is said about the story behind the name.');
else if (!has(config.historyApproved)) advisory.push('historyApproved missing: the words about Gladys are the family\'s with the spelling tidied. Show them the wording, and ask whose name they want under it.');
if (has(config.bookingUrl) && !url(config.bookingUrl)) blocking.push('bookingUrl is not a valid http(s) URL.');
if (config.analyticsEnabled) advisory.push('analyticsEnabled is true, but no analytics is integrated. If you add it, never send form contents, and update the privacy copy.');
advisory.push('Manual: confirm commercial rights to the property photograph and logo, and owner sign-off on all copy.');

console.log(`\nPublish readiness — ${config.name}\n`);
if (destinations.length) console.log(`Enquiry destinations configured: ${destinations.join(', ')}\n`);
console.log(blocking.length ? `BLOCKING (${blocking.length})` : 'No blocking items.');
blocking.forEach((line) => console.log(`  ✗ ${line}`));
console.log(`\nTo review (${advisory.length})`);
advisory.forEach((line) => console.log(`  • ${line}`));
console.log(blocking.length ? '\nResult: NOT ready to publish.\n' : '\nResult: configuration is complete. Run the manual checks before publishing.\n');
process.exit(blocking.length ? 1 : 0);
