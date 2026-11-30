import {defaultLocale, locales, type Locale} from '@/i18n/routing';

/**
 * The home cleaning site lives in the same app and is served only on its own subdomain.
 * `src/proxy.ts` rewrites that host to the routes under CLEANING_BASE; on the main domain
 * those routes are not reachable.
 */
export const CLEANING_URL = (process.env.NEXT_PUBLIC_CLEANING_URL ?? 'https://kotisiivous.puropesu.fi').replace(/\/$/, '');

/** Internal route prefix of the cleaning pages (never visible in a URL). */
export const CLEANING_BASE = '/kotisiivous';

/** Anchor of the callback form on the page. */
export const CLEANING_FORM_ANCHOR = 'soittopyynto';

const CLEANING_HOSTNAME = new URL(CLEANING_URL).hostname;

/**
 * `kotisiivous.puropesu.fi` in production; `kotisiivous.localhost:3000` in development
 * (browsers resolve *.localhost to this machine without any setup).
 */
export function isCleaningHost(host: string | null | undefined) {
  if (!host) return false;
  const hostname = host.toLowerCase().replace(/:\d+$/, '');
  return hostname === CLEANING_HOSTNAME || hostname === 'kotisiivous.localhost';
}

/** Public path of the page in a language: `/` for Finnish, `/ru`, `/en`. */
export function cleaningPath(locale: Locale) {
  return locale === defaultLocale ? '/' : `/${locale}`;
}

/** Absolute URL of the page in a language. */
export function cleaningUrl(locale: Locale) {
  return locale === defaultLocale ? CLEANING_URL : `${CLEANING_URL}/${locale}`;
}

export function cleaningAlternates(locale: Locale) {
  const languages: Record<string, string> = {};
  for (const l of locales) languages[l] = cleaningUrl(l);
  languages['x-default'] = cleaningUrl(defaultLocale);
  return {canonical: cleaningUrl(locale), languages};
}
