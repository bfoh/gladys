# Facts needed before launch

The site states as fact only the name De Gladys Memorial Lodge, that it is a lodge, and where it is. The owner gave the location, the GhanaPost GPS address and three phone numbers on 2026-12-13; the map pin comes from looking that address up on ghanapostgps.com, and Google Maps lists the lodge at the same spot. It also names four room categories with the nightly rates the owner gave on 2026-12-13, and shows three of them (Standard, Executive, Twin/Family Room) as 3D renderings awaiting the owner's confirmation. Deluxe has no picture yet. Everything else below is unknown and is neither shown nor guessed.

Each item goes into `property-config.json`. Run `npm run check:launch` to see what is still missing.

## Required to go live

| Needed from the owner | Config field | Until then |
| --- | --- | --- |
| How enquiries should arrive, and who answers them: a WhatsApp number, an email address, or a booking/enquiry service | `whatsAppE164`, `email`, `enquiryEndpoint`, then `mode: "live"` | The form only previews; nothing is sent |
| The website's domain | `canonicalOrigin` | No canonical URL, social image or sitemap; search engines are asked to stay out |
| Approved privacy wording for the form (what is collected, who sees it, how long it is kept) | `privacyCopyApproved` | No privacy note under the form |
| Confirmation that the photograph and logo may be published commercially | — | — |
| Sign-off on all wording, including the headlines, which are creative proposals rather than facts | — | — |
| Confirmation that the AI aerial and evening views fairly show the property (sides, rear, compound, lighting), or real drone footage to replace them | `renderingsApproved` (who approved, and when) | The launch check blocks |
| The owner's approval that each room's 3D rendering is a fair picture of it (or real photos or video to replace it) | `rooms[].concept: false` | The rooms are shown as a walk-through labelled "3D rendering" and the launch check blocks |

## Needed for a fuller site

| Needed | Config field | Note |
| --- | --- | --- |
| Which phone number is on WhatsApp | `whatsAppE164` | Lets the form open a ready WhatsApp message |
| When to drop the third number (+233 59 993 1932) | `phonesE164` | The owner said it will go in future; delete it from the list and it leaves the whole site |
| Check-in and check-out times, cancellation and payment terms, accessibility details | `policiesApproved` | A display section still has to be built |
| Each room's bed description and a sentence or two about it, how many guests each sleeps; a photo of the Deluxe room | `rooms[].bed`, `summary`, `guests`, `still` | Rates are in (per night, tax included). Deluxe appears only in the price list and the form |
| The facilities that actually exist | `amenities` | None are claimed today |
| Whether the story behind the name may be told, and the approved wording | `historyApproved` | The page says nothing about "Memorial" |
| Guest testimonials with permission | `testimonials` | No reviews, ratings or awards appear |

## Photography

The largest improvement available is real photography, not more animation. Every image on the site comes from one exterior photo, and all the moving footage is AI-generated from it. Most useful next: one strong picture per room type, a bathroom, the entrance or reception, and a short steady exterior video. A higher-resolution exterior shot would also sharpen the close views.

## Before publishing

1. Fill in the config and run `npm run check:launch` until it reports no blocking items.
2. Send a real test enquiry through each configured route and confirm it arrives.
3. If an enquiry endpoint is used, confirm it validates input, rate-limits and only answers 2xx when the enquiry is stored or delivered.
4. Re-run performance checks on the real host, and test on an iPhone, an Android phone and Safari on a Mac.
