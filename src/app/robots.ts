import type { MetadataRoute } from 'next';
import { canonicalOrigin, isPreviewOnly } from '@/lib/property';

export default function robots(): MetadataRoute.Robots {
  // Until a real domain and a live enquiry route exist, ask crawlers to stay out.
  if (!canonicalOrigin || isPreviewOnly) return { rules: [{ userAgent: '*', disallow: '/' }] };
  return { rules: [{ userAgent: '*', allow: '/' }], sitemap: `${canonicalOrigin}/sitemap.xml` };
}
