import {CLEANING_URL} from '@/lib/cleaning/site';

export const dynamic = 'force-static';

/** Served as kotisiivous.puropesu.fi/robots.txt (the proxy rewrites it here). */
export function GET() {
  const body = ['User-agent: *', 'Allow: /', 'Disallow: /api/', '', `Host: ${CLEANING_URL}`, `Sitemap: ${CLEANING_URL}/sitemap.xml`, ''].join('\n');
  return new Response(body, {headers: {'Content-Type': 'text/plain; charset=utf-8'}});
}
