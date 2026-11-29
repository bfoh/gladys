import type { MetadataRoute } from 'next';
import { canonicalOrigin } from '@/lib/property';

export default function sitemap(): MetadataRoute.Sitemap {
  // No guessed domain: the sitemap stays empty until canonicalOrigin is configured.
  if (!canonicalOrigin) return [];
  return [{ url: `${canonicalOrigin}/`, changeFrequency: 'monthly', priority: 1 }];
}
