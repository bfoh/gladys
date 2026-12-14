import type { Metadata, Viewport } from 'next';
import localFont from 'next/font/local';
import type { ReactNode } from 'react';
import { bootScript } from '@/lib/boot';
import { MotionProvider } from '@/lib/motion';
import { canonicalOrigin, isPreviewOnly, placeName, property } from '@/lib/property';
import './globals.css';
import './chapters.css';
import './awards.css';
import './gate.css';
import './find.css';
import './ornament.css';
import './gladys.css';

// Self-hosted, latin subset, variable. Licences: src/fonts/OFL-*.txt
const display = localFont({
  src: '../fonts/bodoni-moda-latin-opsz-normal.woff2',
  weight: '400 900',
  style: 'normal',
  display: 'swap',
  variable: '--font-display-face',
  fallback: ['Didot', 'Bodoni MT', 'Georgia', 'serif'],
});
const body = localFont({
  src: '../fonts/manrope-latin-wght-normal.woff2',
  weight: '200 800',
  style: 'normal',
  display: 'swap',
  variable: '--font-body-face',
  fallback: ['system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
});

const title = `${property.name}, ${placeName}`;
const description = `${property.name} is a lodge in ${placeName}. Fly in over the roof, see the rooms and send an enquiry about your stay.`;

/**
 * Where the share image's absolute address comes from. No guessed domain: the confirmed one, else
 * the address the host reports for this deployment, else there is no share image.
 */
const host = process.env.VERCEL_PROJECT_PRODUCTION_URL;
const origin = canonicalOrigin ?? (host ? `https://${host}` : null);
const image = {
  url: '/media/og.jpg',
  width: 1200,
  height: 630,
  alt: `The ${property.name} logo beside the lodge at night, its gate lamps lit.`,
};

export const metadata: Metadata = {
  title,
  description,
  ...(origin ? { metadataBase: new URL(origin) } : {}),
  // The canonical address appears only once canonicalOrigin is configured.
  ...(canonicalOrigin ? { alternates: { canonical: '/' } } : {}),
  openGraph: {
    type: 'website',
    title,
    description,
    siteName: property.name,
    locale: 'en_GH',
    ...(origin ? { url: '/', images: [image] } : {}),
  },
  twitter: {
    card: origin ? 'summary_large_image' : 'summary',
    title,
    description,
    ...(origin ? { images: [image.url] } : {}),
  },
  // A preview build must not be indexed.
  robots: isPreviewOnly || !canonicalOrigin ? { index: false, follow: false } : { index: true, follow: true },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#f5efe6',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${body.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: bootScript }} />
      </head>
      <body>
        <MotionProvider>{children}</MotionProvider>
      </body>
    </html>
  );
}
