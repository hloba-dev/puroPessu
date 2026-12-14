import {getTranslations} from 'next-intl/server';
import type {Locale} from '@/i18n/routing';
import {formatDate} from '@/lib/format';
import type {Review, Settings} from '@/lib/types';
import {GlowButton} from '@/components/ui/GlowButton';
import {IconStar} from '@/components/ui/icons';
import {SectionHeader} from './SectionHeader';

/** What the review section and the rating markup may show: reviews copied from Google, and only once the Google link is set in /admin. */
export function shownReviews(reviews: Review[], settings: Settings): Review[] {
  return settings.social.googleReviews ? reviews.filter((review) => review.source === 'google') : [];
}

/**
 * The section exists only once the link to the company's Google reviews is saved in /admin → Настройки.
 * It then shows the published reviews whose source is Google and the way to read and write them there;
 * until the first one is published it asks customers for a review on Google. Reviews are never written by us.
 */
export async function ReviewsBlock({reviews: all, settings, locale}: {reviews: Review[]; settings: Settings; locale: Locale}) {
  const googleUrl = settings.social.googleReviews;
  if (!googleUrl) return null;
  const reviews = shownReviews(all, settings);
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
        {reviews.length === 0 ? (
          <div className="glass mt-8 grid gap-6 p-6 sm:p-8 lg:grid-cols-[1fr_auto] lg:items-center" data-reviews-empty>
            <div>
              <p className="flex gap-1 text-star/40" aria-hidden="true">
                {Array.from({length: 5}, (_, i) => (
                  <IconStar key={i} width={22} height={22} />
                ))}
              </p>
              <h3 className="mt-3 text-xl font-semibold">{t('emptyTitle')}</h3>
              <p className="mt-2 max-w-[62ch] text-base text-muted">{t('emptyText')}</p>
            </div>
            <GlowButton externalHref={googleUrl} variant="ghost" rel="noopener" target="_blank">
              <IconStar width={18} height={18} /> {t('leaveGoogle')}
            </GlowButton>
          </div>
        ) : (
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
