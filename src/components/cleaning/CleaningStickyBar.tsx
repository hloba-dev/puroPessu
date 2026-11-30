import {getTranslations} from 'next-intl/server';
import {CLEANING_FORM_ANCHOR} from '@/lib/cleaning/site';
import {getSettings} from '@/lib/data/public';
import {telLink, waLink} from '@/lib/site';
import {IconPhone, IconWhatsApp} from '@/components/ui/icons';
import styles from '@/components/layout/StickyBar.module.css';

/** Mobile bottom bar (WhatsApp · call · callback form) and the floating WhatsApp button on larger screens. */
export async function CleaningStickyBar() {
  const [t, ts, settings] = await Promise.all([getTranslations('cleaning'), getTranslations('sticky'), getSettings()]);
  const wa = waLink(settings.whatsapp, t('sticky.waText'));

  return (
    <>
      <nav aria-label={ts('label')} className={styles.bar} data-sticky-bar>
        <a href={wa} className={styles.item} rel="noopener" target="_blank">
          <IconWhatsApp width={22} height={22} className="text-whatsapp" />
          WhatsApp
        </a>
        <a href={telLink(settings.phone)} className={styles.item}>
          <IconPhone width={22} height={22} className="text-teal-2" />
          {t('call')}
        </a>
        <a href={`#${CLEANING_FORM_ANCHOR}`} className={`${styles.item} ${styles.primary}`}>
          <IconPhone width={22} height={22} />
          <span>
            {t('sticky.cta')}
            <small>{t('sticky.ctaSmall')}</small>
          </span>
        </a>
      </nav>

      <a href={wa} className={styles.fab} rel="noopener" target="_blank" aria-label={ts('waLabel')} data-wa-fab>
        <IconWhatsApp width={28} height={28} />
      </a>
    </>
  );
}
