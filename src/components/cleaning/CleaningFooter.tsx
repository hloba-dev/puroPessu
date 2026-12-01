import Image from 'next/image';
import {getTranslations} from 'next-intl/server';
import type {Locale} from '@/i18n/routing';
import {getSettings} from '@/lib/data/public';
import {shortHour} from '@/lib/format';
import {localizedUrl} from '@/lib/seo';
import {realAddress, realBusinessId, telLink, waLink} from '@/lib/site';
import {IconArrow, IconClock, IconMail, IconPhone, IconWhatsApp} from '@/components/ui/icons';
import {CookieSettingsButton} from '@/components/layout/CookieBanner';

/** Footer of the cleaning site: contacts and the way to the main site (upholstery cleaning, privacy policy). */
export async function CleaningFooter({locale}: {locale: Locale}) {
  const [t, tf, settings] = await Promise.all([getTranslations('cleaning'), getTranslations('footer'), getSettings()]);
  const address = realAddress(settings.address);
  const businessId = realBusinessId(settings.yTunnus);
  const social = [
    {href: settings.social.facebook, label: 'Facebook'},
    {href: settings.social.instagram, label: 'Instagram'},
    {href: settings.social.googleReviews, label: tf('googleReviews')}
  ].filter((s) => s.href);
  const row = 'flex min-h-11 items-center gap-2.5 hover:text-teal-1 min-[701px]:min-h-0';

  return (
    <footer className="on-dark border-t border-hairline bg-bg">
      <div className="container-x grid gap-10 py-14 sm:grid-cols-2 lg:grid-cols-[1.3fr_1fr_1.1fr]">
        <div>
          <p className="flex items-center gap-3 text-xl font-bold">
            <Image src="/brand/logo-96.png" alt="" width={48} height={48} />
            <span>
              {settings.companyName} <span className="font-medium text-muted">{t('brand')}</span>
            </span>
          </p>
          <p className="mt-4 max-w-sm text-base text-muted">{t('footer.tagline')}</p>
          {social.length > 0 && (
            <ul className="mt-4 flex flex-wrap gap-4">
              {social.map((s) => (
                <li key={s.label}>
                  <a href={s.href} className="flex min-h-11 items-center text-base text-muted transition-colors hover:text-text min-[701px]:min-h-0" rel="noopener" target="_blank">
                    {s.label}
                  </a>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div>
          <h2 className="text-sm font-semibold uppercase tracking-widest text-white">{t('footer.mainSiteTitle')}</h2>
          <p className="mt-3 max-w-xs text-base text-muted min-[701px]:mt-4">{t('footer.mainSiteText')}</p>
          <a href={localizedUrl('/', locale)} className="mt-3 inline-flex min-h-11 items-center gap-2 font-medium text-teal-1 hover:text-white">
            {t('footer.mainSiteLink')} <IconArrow width={18} height={18} />
          </a>
        </div>

        <div>
          <h2 className="text-sm font-semibold uppercase tracking-widest text-white">{tf('contactTitle')}</h2>
          <ul className="mt-3 space-y-1 text-base min-[701px]:mt-4 min-[701px]:space-y-3">
            <li>
              <a href={telLink(settings.phone)} className={row}>
                <IconPhone className="text-teal-2" /> {settings.phone}
              </a>
            </li>
            <li>
              <a href={waLink(settings.whatsapp, t('sticky.waText'))} className={row} rel="noopener" target="_blank">
                <IconWhatsApp className="text-teal-2" /> WhatsApp
              </a>
            </li>
            <li>
              <a href={`mailto:${settings.email}`} className={row}>
                <IconMail className="text-teal-2" /> {settings.email}
              </a>
            </li>
            <li className="flex items-center gap-2.5 text-muted">
              <IconClock className="text-teal-2" /> {tf('hours', {from: shortHour(settings.openFrom), to: shortHour(settings.openTo)})}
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
                {tf('businessId')}: {businessId}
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
              <a href={localizedUrl('/tietosuoja', locale)} className="inline-flex min-h-11 items-center hover:text-text min-[701px]:min-h-0">
                {tf('links.privacy')}
              </a>
            </li>
            <li>
              <CookieSettingsButton className="inline-flex min-h-11 items-center hover:text-text min-[701px]:min-h-0">{tf('cookieSettings')}</CookieSettingsButton>
            </li>
          </ul>
        </div>
      </div>
    </footer>
  );
}
