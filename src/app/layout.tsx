import type { Metadata, Viewport } from 'next';
import localFont from 'next/font/local';
import type { ReactNode } from 'react';
import { bootScript } from '@/lib/boot';
import { MotionProvider } from '@/lib/motion';
import { canonicalOrigin, isPreviewOnly, property } from '@/lib/property';
import './globals.css';
import './chapters.css';
import './polish.css';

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

const title = `${property.name} — ${property.country}`;
const description = `${property.name} is a lodge in ${property.country}. Fly in over the roof, see the rooms and send an enquiry about your stay.`;

export const metadata: Metadata = {
  title,
  description,
  // No guessed domain: canonical and absolute social image URLs appear only once canonicalOrigin is configured.
  ...(canonicalOrigin
    ? {
        metadataBase: new URL(canonicalOrigin),
        alternates: { canonical: '/' },
        openGraph: {
          type: 'website',
          title,
          description,
          url: '/',
          siteName: property.name,
          locale: 'en_GH',
          images: [
            {
              url: '/media/hero-desktop.jpg',
              width: 1920,
              height: 1080,
              alt: `${property.name} seen from outside its gate, beneath a wide sky.`,
            },
          ],
        },
        twitter: { card: 'summary_large_image', title, description, images: ['/media/hero-desktop.jpg'] },
      }
    : {
        openGraph: { type: 'website', title, description, siteName: property.name, locale: 'en_GH' },
        twitter: { card: 'summary', title, description },
      }),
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
