import Image from 'next/image';
import {getLocale, getTranslations} from 'next-intl/server';
import {Link} from '@/i18n/navigation';
import type {Locale} from '@/i18n/routing';
import {cleaningUrl} from '@/lib/cleaning/site';
import type {StaticPathname} from '@/i18n/routing';
import {getActiveCatalog, getSettings} from '@/lib/data/public';
import {shortHour} from '@/lib/format';
import {realAddress, realBusinessId, telLink, waLink} from '@/lib/site';
import {IconClock, IconMail, IconPhone, IconWhatsApp} from '@/components/ui/icons';
import {CookieSettingsButton} from './CookieBanner';

export async function Footer() {
  const [locale, t, nav, settings, catalog] = await Promise.all([
    getLocale() as Promise<Locale>,
    getTranslations('footer'),
    getTranslations('nav'),
    getSettings(),
    getActiveCatalog()
  ]);
  const has = (slug: string) => catalog.categories.some((c) => c.slug === slug);

  const services: {href: StaticPathname; label: string}[] = [
    {href: '/sohvan-pesu', label: t('links.sofa')},
    {href: '/nahkasohvan-puhdistus', label: t('links.leather')},
    {href: '/patjan-pesu', label: t('links.mattress')},
    {href: '/hajunpoisto', label: t('links.odor')},
    ...(has('vehicles') ? [{href: '/auton-verhoilupesu' as const, label: t('links.car')}] : []),
    ...(has('boats') ? [{href: '/veneen-tekstiilit' as const, label: t('links.boat')}] : []),
    {href: '/yrityksille', label: nav('business')},
    {href: '/lahjakortti', label: t('links.giftCard')}
  ];
  const info: {href: StaticPathname; label: string}[] = [
    {href: '/hinnasto', label: nav('prices')},
    {href: '/varaa-aika', label: nav('book')},
    {href: '/tietoa-meista', label: nav('about')},
    {href: '/vinkit', label: nav('tips')},
    {href: '/vuokrapesuri-vai-ammattilainen', label: t('links.compare')},
    {href: '/hoitotuotteet', label: t('links.careProducts')},
    {href: '/yhteystiedot', label: nav('contact')}
  ];
  const social = [
    {href: settings.social.facebook, label: 'Facebook'},
    {href: settings.social.instagram, label: 'Instagram'},
    {href: settings.social.googleReviews, label: t('googleReviews')}
  ].filter((s) => s.href);

  // placeholders of a fresh install are never printed: the lines appear once real details are saved in /admin
  const address = realAddress(settings.address);
  const businessId = realBusinessId(settings.yTunnus);

  const linkCls = 'flex min-h-11 items-center text-base text-muted transition-colors hover:text-text min-[701px]:min-h-0';

  return (
    <footer className="on-dark border-t border-hairline bg-bg">
      <div className="container-x grid gap-10 py-14 sm:grid-cols-2 lg:grid-cols-[1.3fr_1fr_1fr_1.2fr]">
        <div>
          <Link href="/" className="flex items-center gap-3 text-xl font-bold">
            <Image src="/brand/logo-96.png" alt="" width={48} height={48} />
            {settings.companyName}
          </Link>
          <p className="mt-4 max-w-xs text-base text-muted">{t('tagline')}</p>
          {social.length > 0 && (
            <ul className="mt-4 flex flex-wrap gap-4">
              {social.map((s) => (
                <li key={s.label}>
                  <a href={s.href} className={linkCls} rel="noopener" target="_blank">
                    {s.label}
                  </a>
                </li>
              ))}
            </ul>
          )}
        </div>

        <nav aria-label={t('servicesTitle')}>
          <h2 className="text-sm font-semibold uppercase tracking-widest text-white">{t('servicesTitle')}</h2>
          <ul className="mt-3 min-[701px]:mt-4 min-[701px]:space-y-2.5">
            {services.map((l) => (
              <li key={l.href}>
                <Link href={l.href} className={linkCls}>
                  {l.label}
                </Link>
              </li>
            ))}
            {/* home cleaning is a separate site on its own subdomain */}
            <li>
              <a href={cleaningUrl(locale)} className={linkCls}>
                {t('links.cleaning')}
              </a>
            </li>
          </ul>
        </nav>

        <nav aria-label={t('infoTitle')}>
          <h2 className="text-sm font-semibold uppercase tracking-widest text-white">{t('infoTitle')}</h2>
          <ul className="mt-3 min-[701px]:mt-4 min-[701px]:space-y-2.5">
            {info.map((l) => (
              <li key={l.href}>
                <Link href={l.href} className={linkCls}>
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <div>
          <h2 className="text-sm font-semibold uppercase tracking-widest text-white">{t('contactTitle')}</h2>
          <ul className="mt-3 space-y-1 text-base min-[701px]:mt-4 min-[701px]:space-y-3">
            <li>
              <a href={telLink(settings.phone)} className="flex min-h-11 items-center gap-2.5 hover:text-teal-1 min-[701px]:min-h-0">
                <IconPhone className="text-teal-2" /> {settings.phone}
              </a>
            </li>
            <li>
              <a href={waLink(settings.whatsapp)} className="flex min-h-11 items-center gap-2.5 hover:text-teal-1 min-[701px]:min-h-0" rel="noopener" target="_blank">
                <IconWhatsApp className="text-teal-2" /> WhatsApp
              </a>
            </li>
            <li>
              <a href={`mailto:${settings.email}`} className="flex min-h-11 items-center gap-2.5 hover:text-teal-1 min-[701px]:min-h-0">
                <IconMail className="text-teal-2" /> {settings.email}
              </a>
            </li>
            <li className="flex items-center gap-2.5 text-muted">
              <IconClock className="text-teal-2" /> {t('hours', {from: shortHour(settings.openFrom), to: shortHour(settings.openTo)})}
            </li>
          </ul>
          <address className="mt-4 text-base not-italic text-muted">
            {settings.legalName}
            {address && (
              <>
                <br />
                {address}
              </>
            )}
            {businessId && (
              <>
                <br />
                {t('businessId')}: {businessId}
              </>
            )}
          </address>
        </div>
      </div>

      <div className="border-t border-hairline">
        <div className="container-x flex flex-wrap items-center justify-between gap-x-6 gap-y-3 py-5 text-sm text-muted">
          <p>
            © {new Date().getFullYear()} {settings.legalName}
          </p>
          <ul className="flex flex-wrap gap-x-6 gap-y-1">
            <li>
              <Link href="/tietosuoja" className="inline-flex min-h-11 items-center hover:text-text min-[701px]:min-h-0">
                {t('links.privacy')}
              </Link>
            </li>
            <li>
              <Link href="/tietojen-poisto" className="inline-flex min-h-11 items-center hover:text-text min-[701px]:min-h-0">
                {t('links.dataDeletion')}
              </Link>
            </li>
            <li>
              <CookieSettingsButton className="inline-flex min-h-11 items-center hover:text-text min-[701px]:min-h-0">{t('cookieSettings')}</CookieSettingsButton>
            </li>
          </ul>
        </div>
      </div>
    </footer>
  );
}
