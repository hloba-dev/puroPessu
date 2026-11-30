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
import {IconPhone} from '@/components/ui/icons';

export const revalidate = 300;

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
            <p className="inline-flex min-h-9 items-center rounded-xl border border-hairline bg-surface px-4 text-sm font-medium text-teal-1">
              {t('hero.badge')}
            </p>
            <h1 className="mt-5 text-[clamp(28px,4.4vw,50px)] leading-[1.08] font-black tracking-tight text-balance lg:hyphens-manual">{t('hero.title')}</h1>
            <p className="lead mt-5">{t('hero.intro')}</p>
            <div className="mt-8 flex flex-wrap gap-3">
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
            <CleaningForm />
          </div>
        </div>
      </section>

      <section className="section" aria-labelledby="cleaning-faq">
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
