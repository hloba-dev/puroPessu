import {getTranslations} from 'next-intl/server';
import type {Locale} from '@/i18n/routing';
import {formatDate} from '@/lib/format';
import type {Review, Settings} from '@/lib/types';
import {IconStar} from '@/components/ui/icons';
import {SectionHeader} from './SectionHeader';

/** Only real, published reviews are rendered; with none (and no Google link) the whole section is omitted. */
export async function ReviewsBlock({reviews, settings, locale}: {reviews: Review[]; settings: Settings; locale: Locale}) {
  const googleUrl = settings.social.googleReviews;
  if (reviews.length === 0 && !googleUrl) return null;
  const t = await getTranslations('reviews');
  // reviews in the visitor's language first
  const sorted = [...reviews].sort((a, b) => Number(b.locale === locale) - Number(a.locale === locale)).slice(0, 4);

  return (
    <section className="section">
      <div className="container-x">
        <SectionHeader eyebrow={t('eyebrow')} title={t('title')} />
        {/* the average of the published reviews themselves, never a number typed in by hand */}
        {reviews.length > 0 && (
          <p className="mt-4 flex items-center gap-2 text-lg font-semibold" data-reviews-summary>
            <IconStar width={20} height={20} className="text-star" />
            {t('summary', {
              rating: new Intl.NumberFormat(locale, {minimumFractionDigits: 1, maximumFractionDigits: 1}).format(
                reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length
              ),
              count: reviews.length
            })}
          </p>
        )}
        {sorted.length > 0 && (
          <ul className="mt-10 grid gap-5 md:grid-cols-2">
            {sorted.map((review) => (
              <li key={review.id} className="glass p-6">
                <p className="flex gap-0.5 text-star" role="img" aria-label={t('rating', {rating: review.rating})}>
                  {Array.from({length: review.rating}, (_, i) => (
                    <IconStar key={i} width={18} height={18} />
                  ))}
                </p>
                <blockquote className="mt-3 text-text" lang={review.locale}>
                  {review.text}
                </blockquote>
                <p className="mt-4 text-sm text-muted">
                  {review.author} · {formatDate(review.date, locale, {month: 'long', year: 'numeric'})}
                </p>
              </li>
            ))}
          </ul>
        )}
        {googleUrl && (
          <p className="mt-8">
            <a href={googleUrl} className="link py-2" rel="noopener" target="_blank">
              {t('google')}
            </a>
          </p>
        )}
      </div>
    </section>
  );
}
