import type {Metadata} from 'next';
import Image from 'next/image';
import {getTranslations, setRequestLocale} from 'next-intl/server';
import type {Locale} from '@/i18n/routing';
import type {TitleText} from '@/content/types';
import {CLEANING_FORM_ANCHOR, cleaningAlternates, cleaningUrl} from '@/lib/cleaning/site';
import {CLEANING_EXAMPLE_AREAS, CLEANING_HOURLY_CENTS, CLEANING_NORMS, FIRST_CLEANING_DISCOUNT_PCT, estimateCleaning} from '@/lib/cleaning/pricing';
import {sofaFromCents} from '@/lib/booking/offers';
import {getActiveCatalog, getGallery, getReviews, getSettings} from '@/lib/data/public';
import {fill, formatEur, l10n, shortHour} from '@/lib/format';
import {getContent} from '@/content';
import {localizedUrl} from '@/lib/seo';
import {BRAND, realBusinessId, telLink} from '@/lib/site';
import {BeforeAfter} from '@/components/BeforeAfter';
import {ReviewsBlock} from '@/components/sections/ReviewsBlock';
import {CleaningForm} from '@/components/cleaning/CleaningForm';
import {CleaningQuickForm} from '@/components/cleaning/CleaningQuickForm';
import {CardGrid, CheckList} from '@/components/sections/blocks';
import {Faq, type FaqItem} from '@/components/sections/Faq';
import {SectionHeader} from '@/components/sections/SectionHeader';
import {GlowButton} from '@/components/ui/GlowButton';
import {IconArrow, IconPhone, IconPin} from '@/components/ui/icons';

export const revalidate = 300;

const HERO = {src: '/images/cleaning/hero.jpg', width: 1448, height: 1086};
const OG_IMAGE = {url: '/images/cleaning/og.jpg', width: 1200, height: 630};
/** Tax Administration page on the household deduction, the same link as on the price list of the main site. */
const VERO_URL = 'https://www.vero.fi/henkiloasiakkaat/vahennykset/kotitalousvahennys/';
// real jobs, cropped to the same 4:5 frame; the order matches `cleaning.results.items`
const RESULT_PHOTOS = ['oven', 'oven-door', 'sink', 'shower'];
const OG_LOCALE: Record<Locale, string> = {fi: 'fi_FI', ru: 'ru_RU', en: 'en_US'};

interface CleaningTypeCard {
  title: string;
  text: string;
  bullets: string[];
}

export async function generateMetadata({params}: PageProps<'/kotisiivous/[locale]'>): Promise<Metadata> {
  const {locale} = (await params) as {locale: Locale};
  const [t, settings] = await Promise.all([getTranslations({locale, namespace: 'cleaning'}), getSettings()]);
  const title = t('meta.title');
  const description = t('meta.description', {rate: formatEur(CLEANING_HOURLY_CENTS, locale), vat: settings.vatRegistered ? t('vat') : ''});
  const image = {...OG_IMAGE, alt: t('hero.imageAlt')};
  return {
    title: {absolute: title},
    description,
    alternates: cleaningAlternates(locale),
    openGraph: {type: 'website', url: cleaningUrl(locale), title, description, siteName: BRAND, locale: OG_LOCALE[locale], images: [image]},
    twitter: {card: 'summary_large_image', title, description, images: [image.url]}
  };
}

export default async function CleaningPage({params}: PageProps<'/kotisiivous/[locale]'>) {
  const {locale} = (await params) as {locale: Locale};
  setRequestLocale(locale);
  const [t, tb, settings, catalog, gallery, reviews, content] = await Promise.all([
    getTranslations('cleaning'),
    getTranslations('beforeAfter'),
    getSettings(),
    getActiveCatalog(),
    getGallery(),
    getReviews(),
    getContent(locale)
  ]);
  // the household deduction is shown by the same switch as on the main site (/admin → Настройки)
  const deduction = settings.showDeduction ? content.pricing.deduction : null;
  const hours = {from: shortHour(settings.openFrom), to: shortHour(settings.openTo)};
  const rate = formatEur(CLEANING_HOURLY_CENTS, locale);
  const num = (value: number) => new Intl.NumberFormat(locale).format(value);
  // one set of values for every raw (non-ICU) string of the page
  // "incl. VAT" next to the rate only once the company is registered for VAT (/admin → Настройки)
  const vat = settings.vatRegistered ? t('vat') : '';
  const exampleEstimate = estimateCleaning('regular', CLEANING_EXAMPLE_AREAS[0])!;
  const vars = {...hours, rate, vat, example: formatEur(exampleEstimate.cents, locale)};
  const priceTypes = Object.keys(CLEANING_NORMS) as (keyof typeof CLEANING_NORMS)[];
  // upholstery cleaning of the main site: a real before/after pair and the prices of the catalog
  const sofaPhoto = gallery.find((g) => g.isFeatured && g.serviceSlug === 'sofas') ?? gallery.find((g) => g.isFeatured) ?? gallery[0];
  const sofaFrom = sofaFromCents(catalog);
  const mattressFrom = catalog.services.find((s) => s.slug === 'bed-single')?.priceCents;

  return (
    <>
      <section className="page-top pb-14">
        {/* phones: headline → form → the rest; wide screens: the text on the left, the photo and the form on the right */}
        <div className="container-x grid gap-x-10 gap-y-7 lg:grid-cols-[1.05fr_0.95fr]">
          <div className="min-w-0 lg:self-end">
            <p className="inline-flex min-h-9 items-center rounded-xl border border-hairline bg-surface px-4 py-1.5 text-sm font-medium text-teal-1">
              {t('hero.badge')}
            </p>
            <h1 className="mt-5 text-[clamp(28px,4.4vw,50px)] leading-[1.08] font-black tracking-tight text-balance lg:hyphens-manual">{t('hero.title')}</h1>
            <p className="lead mt-5">{t('hero.intro')}</p>
          </div>
          <div className="min-w-0 lg:col-start-1 lg:row-start-2">
            <CheckList items={(t.raw('hero.points') as string[]).map((point) => fill(point, vars))} className="text-base text-text" />
            {/* first-cleaning discount: the same coupon as on the main site, leading to the form */}
            <a
              href={`#${CLEANING_FORM_ANCHOR}`}
              data-first-cleaning-offer
              className="group mt-7 inline-flex max-w-full items-stretch overflow-hidden rounded-2xl border border-accent/40 bg-surface shadow-[var(--shadow-card)] transition hover:-translate-y-0.5 hover:border-accent"
            >
              <strong className="flex shrink-0 items-center border-r-2 border-dashed border-surface bg-accent px-[18px] text-[28px] leading-none font-black whitespace-nowrap text-white max-[420px]:px-3.5 max-[420px]:text-[24px]">
                {t('offer.pct', {pct: FIRST_CLEANING_DISCOUNT_PCT})}
              </strong>
              <span className="flex min-w-0 flex-col justify-center gap-0.5 py-2.5 pr-2 pl-4">
                <span className="text-[17px] leading-tight font-bold">{t('offer.title')}</span>
                <span className="text-sm leading-snug text-muted">{t('offer.note')}</span>
              </span>
              <IconArrow width={18} height={18} className="mr-4 ml-2 shrink-0 self-center text-accent transition-transform group-hover:translate-x-0.5 max-[420px]:hidden" />
            </a>
            <div className="mt-4 flex flex-wrap gap-3">
              <GlowButton externalHref={telLink(settings.phone)} variant="ghost" className="gap-2 tabular-nums">
                <IconPhone width={18} height={18} className="text-teal-2" /> {settings.phone}
              </GlowButton>
            </div>
          </div>
          {/* the request itself is on the first screen: phone and floor area. On phones it comes right
              after the text; on wide screens it overlaps the lower edge of the photo */}
          <div className="min-w-0 max-lg:row-start-2 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:self-center">
            <Image
              src={HERO.src}
              width={HERO.width}
              height={HERO.height}
              alt={t('hero.imageAlt')}
              priority
              sizes="(min-width: 1024px) 560px, 100vw"
              className="hidden aspect-[16/10] w-full rounded-[28px] border border-hairline object-cover shadow-[var(--shadow-card)] lg:block"
            />
            <div className="relative lg:mx-6 lg:-mt-24">
              <CleaningQuickForm title={t('form.quickTitle')} lead={t('form.quickLead', hours)} />
            </div>
          </div>
        </div>
      </section>

      <section className="section bg-surface-2" aria-labelledby="cleaning-types">
        <div className="container-x">
          <SectionHeader id="cleaning-types" eyebrow={t('types.eyebrow')} title={t('types.title')} lead={t('types.lead')} />
          <div className="mt-10 grid gap-6 md:grid-cols-3">
            {(t.raw('types.items') as CleaningTypeCard[]).map((item) => (
              <article key={item.title} className="glass p-7">
                <h3 className="h3">{item.title}</h3>
                <p className="mt-3 text-muted">{item.text}</p>
                <p className="mt-5 text-sm font-semibold tracking-wide text-teal-1 uppercase">{t('types.included')}</p>
                <CheckList items={item.bullets} className="mt-3 text-base text-text" />
              </article>
            ))}
          </div>
          <p className="mt-6 text-base text-muted">{t('types.note')}</p>
        </div>
      </section>

      {/* our own jobs. The two shots of a pair are taken from different angles, so they stand side by side
          instead of under the draggable divider used for upholstery */}
      <section className="section" aria-labelledby="cleaning-results" data-cleaning-results>
        <div className="container-x">
          <SectionHeader id="cleaning-results" eyebrow={t('results.eyebrow')} title={t('results.title')} lead={t('results.lead')} />
          <ul className="mt-10 grid gap-5 sm:grid-cols-2 lg:gap-6">
            {(t.raw('results.items') as string[]).map((caption, index) => (
              <li key={caption}>
                <figure className="glass overflow-hidden">
                  <div className="grid grid-cols-2 gap-0.5 bg-surface">
                    {(['before', 'after'] as const).map((side) => (
                      <div key={side} className="relative">
                        <Image
                          src={`/images/cleaning/results/${RESULT_PHOTOS[index]}-${side}.jpg`}
                          width={800}
                          height={1000}
                          alt={`${caption}: ${tb(side).toLowerCase()}`}
                          sizes="(min-width: 1024px) 280px, (min-width: 640px) 24vw, 46vw"
                          className="aspect-[4/5] w-full object-cover"
                        />
                        <span
                          className={`absolute top-3 left-3 rounded-lg px-2.5 py-1 text-xs font-bold tracking-wide text-white uppercase ${
                            side === 'before' ? 'bg-black/65' : 'bg-teal-3'
                          }`}
                        >
                          {tb(side)}
                        </span>
                      </div>
                    ))}
                  </div>
                  <figcaption className="px-5 py-4 text-[17px] font-semibold">{caption}</figcaption>
                </figure>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* indicative prices: the hourly rate and what it means for a home of a given size */}
      <section id="hinnat" className="section scroll-mt-24 border-t border-hairline" aria-labelledby="cleaning-prices">
        <div className="container-x grid gap-10 lg:grid-cols-[0.8fr_1.2fr] lg:items-start">
          <div className="min-w-0">
            <SectionHeader id="cleaning-prices" eyebrow={t('prices.eyebrow')} title={t('prices.title')} lead={t('prices.lead')} />
            <p className="mt-7 flex flex-wrap items-baseline gap-x-3 gap-y-1" data-cleaning-rate>
              <span className="text-[44px] leading-none font-black tracking-tight text-accent">{rate}</span>
              <span className="text-lg font-medium text-muted">{t('prices.rateLabel', {vat})}</span>
            </p>
            {/* what the hourly rate means in euros for a real home */}
            <p className="mt-4 max-w-[46ch] text-base text-muted" data-cleaning-rate-example>
              {t('prices.rateExample', {hours: num(exampleEstimate.hours), example: vars.example})}
            </p>
            <div className="mt-7">
              <GlowButton externalHref={`#${CLEANING_FORM_ANCHOR}`}>{t('prices.cta')}</GlowButton>
            </div>
          </div>
          {/* min-w-0: the wide table scrolls inside its own box instead of stretching the column */}
          <div className="min-w-0">
            <div className="overflow-x-auto rounded-[20px] border border-hairline bg-surface" tabIndex={0} role="region" aria-label={t('prices.tableCaption')}>
              <table className="w-full min-w-[520px] border-collapse text-left text-base">
                <caption className="p-4 text-left text-lg font-semibold">{t('prices.tableCaption')}</caption>
                <thead>
                  <tr className="border-t border-hairline text-sm text-muted">
                    <th scope="col" className="p-4 font-semibold">
                      {t('prices.colArea')}
                    </th>
                    {priceTypes.map((type) => (
                      <th key={type} scope="col" className="p-4 text-right font-semibold">
                        {t(`form.types.${type}`)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {CLEANING_EXAMPLE_AREAS.map((area) => (
                    <tr key={area} className="border-t border-hairline">
                      <th scope="row" className="p-4 font-medium whitespace-nowrap">
                        {t('prices.rowArea', {area})}
                      </th>
                      {priceTypes.map((type) => {
                        const estimate = estimateCleaning(type, area)!;
                        return (
                          <td key={type} className="p-4 text-right whitespace-nowrap">
                            <span className="font-semibold text-teal-1">{t('prices.cell', {price: formatEur(estimate.cents, locale)})}</span>
                            <span className="block text-sm text-muted">{t('prices.hours', {hours: num(estimate.hours)})}</span>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-4 text-sm text-muted">{t('prices.note', {rate, pct: FIRST_CLEANING_DISCOUNT_PCT})}</p>
          </div>
        </div>
      </section>

      {/* household tax deduction: the copy of the main site's price list, shown by the same switch */}
      {deduction && (
        <section className="section border-t border-hairline" aria-labelledby="cleaning-deduction" data-cleaning-deduction>
          <div className="container-x">
            <SectionHeader id="cleaning-deduction" title={deduction.title} lead={deduction.lead} />
            {/* the placeholder ID of a fresh install is not a claim we can make */}
            {realBusinessId(settings.yTunnus) && (
              <p className="mt-4 max-w-3xl text-base text-muted">{fill(deduction.registered, {company: settings.legalName, yTunnus: settings.yTunnus})}</p>
            )}
            <div className="mt-10">
              <CardGrid items={deduction.items} />
            </div>
            <p className="mt-6 text-base text-muted">
              {deduction.note}{' '}
              <a href={VERO_URL} className="link" rel="noopener" target="_blank">
                {deduction.linkLabel}
              </a>
            </p>
          </div>
        </section>
      )}

      {/* why us */}
      <section className="section bg-surface-2" aria-labelledby="cleaning-why">
        <div className="container-x">
          <SectionHeader id="cleaning-why" title={t('why.title')} />
          <div className="mt-10">
            <CardGrid
              items={(t.raw('why.items') as TitleText[]).map((item) => ({title: fill(item.title, vars), text: fill(item.text, vars)}))}
              columns={4}
            />
          </div>
        </div>
      </section>

      {/* upholstery cleaning in the same visit: a real before/after pair, prices and the way to the main site */}
      {sofaPhoto && (
        <section className="section" aria-labelledby="cleaning-upholstery">
          <div className="container-x grid gap-10 lg:grid-cols-[0.9fr_1.1fr] lg:items-center">
            <div className="mx-auto w-full max-w-[520px] lg:mx-0">
              <BeforeAfter
                before={sofaPhoto.beforeUrl}
                after={sofaPhoto.afterUrl}
                caption={l10n(sofaPhoto.caption, locale)}
                sizes="(min-width: 1024px) 480px, 92vw"
              />
            </div>
            <div>
              <SectionHeader id="cleaning-upholstery" eyebrow={t('upholstery.eyebrow')} title={t('upholstery.title')} lead={t('upholstery.text')} />
              <CheckList
                items={[
                  sofaFrom > 0 && t('upholstery.sofa', {price: formatEur(sofaFrom, locale)}),
                  mattressFrom !== undefined && t('upholstery.mattress', {price: formatEur(mattressFrom, locale)})
                ].filter((item): item is string => Boolean(item))}
                className="mt-6 text-lg font-semibold text-text"
              />
              <div className="mt-7 flex flex-wrap gap-3">
                <GlowButton externalHref={localizedUrl('/', locale)}>
                  {t('upholstery.cta')} <IconArrow width={18} height={18} />
                </GlowButton>
                <GlowButton externalHref={localizedUrl('/hinnasto', locale)} variant="ghost">
                  {t('upholstery.prices')}
                </GlowButton>
              </div>
            </div>
          </div>
        </section>
      )}

      <section className="section bg-surface-2" aria-labelledby="cleaning-areas">
        <div className="container-x">
          <SectionHeader id="cleaning-areas" title={t('areas.title')} lead={t('areas.lead')} />
          <ul className="mt-8 flex flex-wrap gap-3">
            {(t.raw('areas.items') as string[]).map((area) => (
              <li key={area} className="glass flex min-h-12 items-center gap-2.5 rounded-2xl px-5 text-[17px] font-semibold">
                <IconPin width={18} height={18} className="shrink-0 text-teal-2" />
                {area}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="section" aria-labelledby="cleaning-steps">
        <div className="container-x">
          <SectionHeader id="cleaning-steps" title={t('steps.title')} />
          <div className="mt-10">
            <CardGrid items={t.raw('steps.items') as TitleText[]} columns={3} numbered />
          </div>
        </div>
      </section>

      <section id={CLEANING_FORM_ANCHOR} className="section scroll-mt-24 bg-surface-2" aria-labelledby="cleaning-form">
        <div className="container-x max-w-3xl">
          <SectionHeader id="cleaning-form" title={t('form.title')} lead={t('form.lead', hours)} />
          <div className="mt-8">
            <CleaningForm vatRegistered={settings.vatRegistered} />
          </div>
        </div>
      </section>

      <ReviewsBlock reviews={reviews} settings={settings} locale={locale} />

      <section className="section bg-surface-2" aria-labelledby="cleaning-faq">
        <div className="container-x max-w-4xl">
          <SectionHeader id="cleaning-faq" title={t('faq.title')} />
          <div className="mt-8">
            <Faq items={(t.raw('faq.items') as FaqItem[]).map((item) => ({q: item.q, a: fill(item.a, vars)}))} />
          </div>
        </div>
      </section>
    </>
  );
}
