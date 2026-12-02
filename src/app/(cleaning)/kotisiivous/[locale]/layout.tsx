import type {Metadata, Viewport} from 'next';
import {notFound} from 'next/navigation';
import {NextIntlClientProvider, hasLocale, type AbstractIntlMessages} from 'next-intl';
import {getMessages, getTranslations, setRequestLocale} from 'next-intl/server';
import {routing} from '@/i18n/routing';
import {CLEANING_HOURLY_CENTS} from '@/lib/cleaning/pricing';
import {CLEANING_URL} from '@/lib/cleaning/site';
import {getSettings} from '@/lib/data/public';
import {formatEur} from '@/lib/format';
import {fontFamilies, fontVariables} from '@/app/fonts';
import {CleaningFooter} from '@/components/cleaning/CleaningFooter';
import {CleaningHeader} from '@/components/cleaning/CleaningHeader';
import {CleaningStickyBar} from '@/components/cleaning/CleaningStickyBar';
import {BackToTop} from '@/components/layout/BackToTop';
import {CookieBanner} from '@/components/layout/CookieBanner';
import {GoogleTagManager, GoogleTagManagerNoScript} from '@/components/layout/GoogleTagManager';
import {consentDefaultScript} from '@/lib/consent';
import {localizedUrl} from '@/lib/seo';
import '@/app/globals.css';

/**
 * Root layout of the home cleaning site. It is served only on its own subdomain:
 * `src/proxy.ts` rewrites kotisiivous.puropesu.fi to these routes and keeps them off the main domain.
 */

export function generateStaticParams() {
  return routing.locales.map((locale) => ({locale}));
}

export const viewport: Viewport = {
  themeColor: '#faf7f2',
  colorScheme: 'light'
};

export async function generateMetadata({params}: LayoutProps<'/kotisiivous/[locale]'>): Promise<Metadata> {
  const {locale} = await params;
  if (!hasLocale(routing.locales, locale)) return {};
  const [t, tv, settings] = await Promise.all([
    getTranslations({locale, namespace: 'cleaning.meta'}),
    getTranslations({locale, namespace: 'cleaning'}),
    getSettings()
  ]);
  return {
    metadataBase: new URL(CLEANING_URL),
    title: t('title'),
    description: t('description', {rate: formatEur(CLEANING_HOURLY_CENTS, locale), vat: settings.vatRegistered ? tv('vat') : ''}),
    applicationName: 'Puro',
    formatDetection: {telephone: false}
  };
}

export default async function CleaningLayout({children, params}: LayoutProps<'/kotisiivous/[locale]'>) {
  const {locale} = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);

  const [messages, t] = await Promise.all([getMessages(), getTranslations('common')]);
  // UI strings of the client components: the shared form pieces and the callback form
  const cleaning = messages.cleaning as AbstractIntlMessages;
  const clientMessages = {forms: messages.forms, beforeAfter: messages.beforeAfter, cookie: messages.cookie, cleaning: {form: cleaning.form, vat: cleaning.vat}} as AbstractIntlMessages;

  return (
    <html lang={locale} className={fontVariables} style={fontFamilies} data-scroll-behavior="smooth" suppressHydrationWarning>
      {/* the same container as on the main site: Consent Mode defaults first, then Tag Manager; its tags fire
          only by the visitor's choice in the cookie banner. Triggers tell the sites apart by Page Hostname */}
      <head>
        <script dangerouslySetInnerHTML={{__html: consentDefaultScript}} />
        <GoogleTagManager />
      </head>
      <body>
        <GoogleTagManagerNoScript />
        <NextIntlClientProvider messages={clientMessages}>
          <a href="#content" className="skip-link">
            {t('skip')}
          </a>
          <CleaningHeader locale={locale} />
          <main id="content" tabIndex={-1} className="outline-none">
            {children}
          </main>
          <CleaningFooter locale={locale} />
          <CleaningStickyBar />
          <BackToTop label={t('backToTop')} />
          <CookieBanner privacyUrl={localizedUrl('/tietosuoja', locale)} />
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
