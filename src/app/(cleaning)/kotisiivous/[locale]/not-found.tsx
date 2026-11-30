import NextLink from 'next/link';
import {getLocale, getTranslations} from 'next-intl/server';
import type {Locale} from '@/i18n/routing';
import {cleaningPath} from '@/lib/cleaning/site';
import {glowClass} from '@/components/ui/GlowButton';

export default async function CleaningNotFound() {
  const [t, locale] = await Promise.all([getTranslations('cleaning.notFound'), getLocale()]);

  return (
    <section className="container-x page-top section text-center">
      <p className="eyebrow">404</p>
      <h1 className="h2 mt-3">{t('title')}</h1>
      <p className="lead mx-auto mt-4">{t('text')}</p>
      <div className="mt-8 flex justify-center">
        <NextLink href={cleaningPath(locale as Locale)} className={glowClass({})}>
          {t('home')}
        </NextLink>
      </div>
    </section>
  );
}
