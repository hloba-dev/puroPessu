import type {MetadataRoute} from 'next';
import {locales} from '@/i18n/routing';
import {cleaningAlternates, cleaningUrl} from '@/lib/cleaning/site';

/** Served as kotisiivous.puropesu.fi/sitemap.xml (the proxy rewrites it here): one page per language. */
export default function sitemap(): MetadataRoute.Sitemap {
  const lastModified = new Date();
  return locales.map((locale) => ({
    url: cleaningUrl(locale),
    lastModified,
    changeFrequency: 'monthly',
    priority: 1,
    alternates: {languages: cleaningAlternates(locale).languages}
  }));
}
