import type {NextRequest} from 'next/server';
import createMiddleware from 'next-intl/middleware';
import {routing} from './i18n/routing';
import {updateAuthSession} from './lib/supabase/proxy';

const handleI18n = createMiddleware(routing);

export async function proxy(request: NextRequest) {
  const {pathname} = request.nextUrl;
  if (pathname.startsWith('/admin')) return updateAuthSession(request, '/admin');
  // the worker area: /staff and everything under it (not a public page that merely starts with "staff")
  if (pathname === '/staff' || pathname.startsWith('/staff/')) return updateAuthSession(request, '/staff');
  return handleI18n(request);
}

export const config = {
  // Skip API routes, Next internals, generated OG images and anything with a file extension.
  matcher: ['/((?!api|_next|_vercel|.*opengraph-image.*|.*\\..*).*)']
};
