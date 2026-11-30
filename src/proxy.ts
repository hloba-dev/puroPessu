import {NextResponse, type NextRequest} from 'next/server';
import createMiddleware from 'next-intl/middleware';
import {defaultLocale, locales, routing} from './i18n/routing';
import {CLEANING_BASE, isCleaningHost} from './lib/cleaning/site';
import {updateAuthSession} from './lib/supabase/proxy';

const handleI18n = createMiddleware(routing);

/**
 * The home cleaning site (kotisiivous.puropesu.fi): one page per language at `/`, `/ru`, `/en`.
 * Everything else on that host — the pages of the main site, /admin, /staff — is a 404.
 */
function cleaningSite(request: NextRequest) {
  const {pathname} = request.nextUrl;
  const rewrite = (path: string) => NextResponse.rewrite(new URL(path, request.url));

  if (pathname === '/robots.txt' || pathname === '/sitemap.xml') return rewrite(`${CLEANING_BASE}${pathname}`);

  const [first = '', ...rest] = pathname.split('/').filter(Boolean);
  const locale = locales.find((l) => l === first);
  if (rest.length === 0) {
    if (first === '') return rewrite(`${CLEANING_BASE}/${defaultLocale}`);
    // Finnish has no prefix: one URL per language
    if (locale === defaultLocale) {
      // built from the Host header: behind a proxy request.url may carry the internal host
      const home = request.nextUrl.clone();
      home.host = request.headers.get('host') ?? home.host;
      home.pathname = '/';
      return NextResponse.redirect(home, 308);
    }
    if (locale) return rewrite(`${CLEANING_BASE}/${locale}`);
  }
  // unknown URL: the not-found page of the cleaning site, in the language of the URL when it has one
  return rewrite(`${CLEANING_BASE}/${locale ?? defaultLocale}/404`);
}

export async function proxy(request: NextRequest) {
  if (isCleaningHost(request.headers.get('host'))) return cleaningSite(request);

  const {pathname} = request.nextUrl;
  // matched only for the sake of the cleaning host: the main site serves its own files as before
  if (pathname === '/robots.txt' || pathname === '/sitemap.xml') return NextResponse.next();
  if (pathname.startsWith('/admin')) return updateAuthSession(request, '/admin');
  // the worker area: /staff and everything under it (not a public page that merely starts with "staff")
  if (pathname === '/staff' || pathname.startsWith('/staff/')) return updateAuthSession(request, '/staff');
  // the internal routes of the cleaning site also end up here and get the usual 404 of the main site
  return handleI18n(request);
}

export const config = {
  matcher: [
    // Skip API routes, Next internals, generated OG images and anything with a file extension.
    '/((?!api|_next|_vercel|.*opengraph-image.*|.*\\..*).*)',
    // served per host: the cleaning subdomain has its own
    '/robots.txt',
    '/sitemap.xml',
    // files under the internal prefix of the cleaning site must not be reachable on the main domain
    '/kotisiivous/:path*'
  ]
};
