import type { Metadata } from 'next';
import { Arrow } from '@/components/Arrow';
import { property } from '@/lib/property';

export const metadata: Metadata = {
  title: `Page not found: ${property.name}`,
  description: `This page does not exist. Go back to the front of ${property.name}, or see the rooms and rates.`,
  robots: { index: false, follow: false },
};

export default function NotFound() {
  return (
    <main id="main" className="lost">
      <img
        className="lost__night"
        src="/media/stills/night-1280.webp"
        srcSet="/media/stills/night-640.webp 640w, /media/stills/night-1280.webp 1280w, /media/stills/night-1920.webp 1920w"
        sizes="100vw"
        width={1280}
        height={720}
        loading="lazy"
        alt="The lodge at night, its veranda and gate lamps lit."
      />
      <a className="lost__brand" href="/" aria-label={`${property.name}, home`}>
        <img src="/brand/optimized/logo-horizontal-492.webp" width={492} height={164} alt="" loading="lazy" />
      </a>
      <h1 className="display lost__title">This gate stays shut.</h1>
      <p className="lost__text">The page you asked for is not here. The lamps are on round the front.</p>
      <div className="lost__actions">
        <a className="btn btn--gold btn--large" href="/">
          Back to the front gate
          <Arrow />
        </a>
        <a className="text-link" href="/#rates">
          Rooms and rates
        </a>
      </div>
    </main>
  );
}
