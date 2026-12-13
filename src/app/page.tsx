import { AboveItAll } from '@/components/chapters/AboveItAll';
import { AngleStrip } from '@/components/chapters/AngleStrip';
import { CraftedInGold } from '@/components/chapters/CraftedInGold';
import { Descent } from '@/components/chapters/Descent';
import { Evening } from '@/components/chapters/Evening';
import { EveryAngle } from '@/components/chapters/EveryAngle';
import { Interior } from '@/components/chapters/Interior';
import { Closing } from '@/components/Closing';
import { GateJump } from '@/components/GateJump';
import { Header } from '@/components/Header';
import { PlanYourStay } from '@/components/PlanYourStay';
import { Rates } from '@/components/Rates';
import { RibbonLayer } from '@/components/RibbonLayer';
import { Seal } from '@/components/Seal';
import { HERO_POSTER } from '@/lib/hero';
import { canonicalOrigin, contact, property, rooms } from '@/lib/property';

/** Lodging structured data, limited to confirmed fields. No geo, ratings or offers. */
function structuredData() {
  const data: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'LodgingBusiness',
    name: property.name,
    address: {
      '@type': 'PostalAddress',
      addressCountry: 'GH',
      ...(contact.city ? { addressLocality: contact.city } : {}),
      ...(contact.address ? { streetAddress: contact.address } : {}),
    },
  };
  const prices = rooms.flatMap((room) => room.rates.map((rate) => rate.ghs));
  if (prices.length) data.priceRange = `GHS ${Math.min(...prices)}-${Math.max(...prices)} per night`;
  if (canonicalOrigin) {
    data.url = `${canonicalOrigin}/`;
    data.image = `${canonicalOrigin}/media/og.jpg`;
  }
  if (contact.phone) data.telephone = contact.phone;
  if (contact.email) data.email = contact.email;
  return JSON.stringify(data).replace(/</g, '\\u003c');
}

export default function HomePage() {
  return (
    <>
      <link
        rel="preload"
        as="image"
        type="image/webp"
        href={HERO_POSTER.landscape}
        media="(orientation: landscape), (min-width: 1024px)"
        fetchPriority="high"
      />
      <link
        rel="preload"
        as="image"
        type="image/webp"
        href={HERO_POSTER.portrait}
        media="(orientation: portrait) and (max-width: 1023px)"
        fetchPriority="high"
      />
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <span id="top" />
      <Seal />
      <Header />
      <main id="main" data-page-region tabIndex={-1}>
        <Descent />
        <Evening />
        <Interior />
        <Rates />
        <EveryAngle />
        <AboveItAll />
        <AngleStrip />
        <CraftedInGold />
        <PlanYourStay />
      </main>
      <Closing />
      <GateJump />
      <RibbonLayer />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: structuredData() }} />
    </>
  );
}
