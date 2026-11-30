import Image from 'next/image';
import NextLink from 'next/link';
import {getTranslations} from 'next-intl/server';
import {locales, type Locale} from '@/i18n/routing';
import {CLEANING_FORM_ANCHOR, cleaningPath} from '@/lib/cleaning/site';
import {getSettings} from '@/lib/data/public';
import {telLink} from '@/lib/site';
import {GlowButton} from '@/components/ui/GlowButton';
import {IconPhone} from '@/components/ui/icons';
import styles from '@/components/layout/NavPill.module.css';

/** Header capsule of the cleaning site: brand, languages, phone and the callback button. No menu — it is one page. */
export async function CleaningHeader({locale}: {locale: Locale}) {
  const [t, nav, settings] = await Promise.all([getTranslations('cleaning'), getTranslations('nav'), getSettings()]);

  return (
    <header className={styles.wrap}>
      <div className={styles.pill}>
        <NextLink href={cleaningPath(locale)} className={styles.logo}>
          <Image src="/brand/logo-96.png" alt="" width={40} height={40} priority />
          <span>
            {settings.companyName}
            <span className="ml-2 hidden text-[15px] font-medium tracking-normal text-muted min-[480px]:inline">{t('brand')}</span>
          </span>
        </NextLink>

        <div className="ml-auto flex items-center gap-2 sm:gap-2.5">
          <nav aria-label={nav('language')}>
            <ul className="flex items-center gap-0.5 rounded-xl border border-hairline bg-text/4 p-0.5 text-[13px] font-semibold">
              {locales.map((l) => (
                <li key={l}>
                  <NextLink
                    href={cleaningPath(l)}
                    prefetch={false}
                    hrefLang={l}
                    lang={l}
                    aria-current={l === locale ? 'true' : undefined}
                    aria-label={nav(`lang.${l}`)}
                    className={`flex h-9 min-w-9 items-center justify-center rounded-[10px] px-2 uppercase tracking-wide transition-colors ${
                      l === locale ? 'bg-text/10 text-text' : 'text-muted hover:text-text'
                    }`}
                  >
                    {l}
                  </NextLink>
                </li>
              ))}
            </ul>
          </nav>
          <GlowButton
            externalHref={telLink(settings.phone)}
            variant="ghost"
            size="nav"
            className="gap-2 px-3 tabular-nums md:pr-4"
            aria-label={`${t('call')}: ${settings.phone}`}
          >
            <IconPhone width={18} height={18} className="shrink-0 text-teal-2" />
            <span className="hidden md:inline">{settings.phone}</span>
          </GlowButton>
          {/* phones have the same button in the bottom bar */}
          <span className="max-[700px]:hidden">
            <GlowButton externalHref={`#${CLEANING_FORM_ANCHOR}`} size="nav">
              {t('cta')}
            </GlowButton>
          </span>
        </div>
      </div>
    </header>
  );
}
