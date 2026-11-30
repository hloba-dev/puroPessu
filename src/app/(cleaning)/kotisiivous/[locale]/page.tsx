import type {Metadata} from 'next';
import Image from 'next/image';
import {getTranslations, setRequestLocale} from 'next-intl/server';
import type {Locale} from '@/i18n/routing';
import type {TitleText} from '@/content/types';
import {CLEANING_FORM_ANCHOR, cleaningAlternates, cleaningUrl} from '@/lib/cleaning/site';
import {getSettings} from '@/lib/data/public';
import {shortHour} from '@/lib/format';
import {BRAND, telLink} from '@/lib/site';
import {CleaningForm} from '@/components/cleaning/CleaningForm';
import {CardGrid, CheckList} from '@/components/sections/blocks';
import {Faq, type FaqItem} from '@/components/sections/Faq';
import {SectionHeader} from '@/components/sections/SectionHeader';
import {GlowButton} from '@/components/ui/GlowButton';
import {IconArrow, IconPhone, IconPin} from '@/components/ui/icons';

export const revalidate = 300;

/** Discount on the first cleaning shown on the coupon; 0 hides it. */
const FIRST_CLEANING_DISCOUNT_PCT = 10;
const HERO = {src: '/images/cleaning/hero.jpg', width: 1448, height: 1086};
const OG_IMAGE = {url: '/images/cleaning/og.jpg', width: 1200, height: 630};
const OG_LOCALE: Record<Locale, string> = {fi: 'fi_FI', ru: 'ru_RU', en: 'en_US'};

interface CleaningTypeCard {
  title: string;
  text: string;
  bullets: string[];
}

export async function generateMetadata({params}: PageProps<'/kotisiivous/[locale]'>): Promise<Metadata> {
  const {locale} = (await params) as {locale: Locale};
  const t = await getTranslations({locale, namespace: 'cleaning'});
  const title = t('meta.title');
  const description = t('meta.description');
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
  const [t, settings] = await Promise.all([getTranslations('cleaning'), getSettings()]);
  const hours = {from: shortHour(settings.openFrom), to: shortHour(settings.openTo)};

  return (
    <>
      <section className="page-top pb-14">
        <div className="container-x grid gap-10 lg:grid-cols-[1.05fr_0.95fr] lg:items-center">
          <div className="min-w-0">
            <p className="inline-flex min-h-9 items-center rounded-xl border border-hairline bg-surface px-4 py-1.5 text-sm font-medium text-teal-1">
              {t('hero.badge')}
            </p>
            <h1 className="mt-5 text-[clamp(28px,4.4vw,50px)] leading-[1.08] font-black tracking-tight text-balance lg:hyphens-manual">{t('hero.title')}</h1>
            <p className="lead mt-5">{t('hero.intro')}</p>
            {/* first-cleaning discount: the same coupon as on the main site, leading to the form */}
            <a
              href={`#${CLEANING_FORM_ANCHOR}`}
              data-first-cleaning-offer
              className="group mt-8 inline-flex max-w-full items-stretch overflow-hidden rounded-2xl border border-accent/40 bg-surface shadow-[var(--shadow-card)] transition hover:-translate-y-0.5 hover:border-accent"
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
              <GlowButton externalHref={`#${CLEANING_FORM_ANCHOR}`}>{t('cta')}</GlowButton>
              <GlowButton externalHref={telLink(settings.phone)} variant="ghost" className="gap-2 tabular-nums">
                <IconPhone width={18} height={18} className="text-teal-2" /> {settings.phone}
              </GlowButton>
            </div>
            <CheckList items={t.raw('hero.points') as string[]} className="mt-8 text-base text-text" />
          </div>
          <Image
            src={HERO.src}
            width={HERO.width}
            height={HERO.height}
            alt={t('hero.imageAlt')}
            priority
            sizes="(min-width: 1024px) 560px, 100vw"
            className="h-auto w-full rounded-[28px] border border-hairline object-cover shadow-[var(--shadow-card)]"
          />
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
                <CheckList items={item.bullets} className="mt-5 text-base text-text" />
              </article>
            ))}
          </div>
          <p className="mt-6 text-base text-muted">{t('types.note')}</p>
        </div>
      </section>

      <section className="section" aria-labelledby="cleaning-areas">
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

      <section className="section bg-surface-2" aria-labelledby="cleaning-steps">
        <div className="container-x">
          <SectionHeader id="cleaning-steps" title={t('steps.title')} />
          <div className="mt-10">
            <CardGrid items={t.raw('steps.items') as TitleText[]} columns={3} numbered />
          </div>
        </div>
      </section>

      <section id={CLEANING_FORM_ANCHOR} className="section scroll-mt-24" aria-labelledby="cleaning-form">
        <div className="container-x max-w-3xl">
          <SectionHeader id="cleaning-form" title={t('form.title')} lead={t('form.lead', hours)} />
          <div className="mt-8">
            <CleaningForm />
          </div>
        </div>
      </section>

      <section className="section bg-surface-2" aria-labelledby="cleaning-faq">
        <div className="container-x max-w-4xl">
          <SectionHeader id="cleaning-faq" title={t('faq.title')} />
          <div className="mt-8">
            <Faq items={t.raw('faq.items') as FaqItem[]} />
          </div>
        </div>
      </section>
    </>
  );
}
