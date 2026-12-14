'use client';

import {useForm, useWatch} from 'react-hook-form';
import {zodResolver} from '@hookform/resolvers/zod';
import {useLocale, useTranslations} from 'next-intl';
import {sendCleaningAction} from '@/app/actions/forms';
import type {Locale} from '@/i18n/routing';
import {estimateCleaning} from '@/lib/cleaning/pricing';
import {CLEANING_FORM_ANCHOR} from '@/lib/cleaning/site';
import {pushDataLayer} from '@/lib/consent';
import {cleaningQuickFields, type CleaningFields} from '@/lib/cleaning/schema';
import {formatEur} from '@/lib/format';
import {localizedUrl} from '@/lib/seo';
import {Field} from '@/components/forms/Field';
import {FormFooter, FormSuccess, useFieldMessage, useFormSubmit} from '@/components/forms/shared';

/**
 * The callback request of the first screen: phone and floor area, nothing else. It is stored as a
 * regular cleaning without a name; everything else is asked on the call. The full form further down
 * the page stays for those who want to say more.
 */
export function CleaningQuickForm({title, lead}: {title: string; lead: string}) {
  const t = useTranslations('cleaning.form');
  const locale = useLocale() as Locale;
  const message = useFieldMessage();
  const form = useFormSubmit();
  const {
    register,
    handleSubmit,
    control,
    formState: {errors}
  } = useForm<CleaningFields>({
    resolver: zodResolver(cleaningQuickFields),
    defaultValues: {
      name: '',
      phone: '',
      email: '',
      cleaningType: 'regular',
      area: '',
      rooms: '',
      street: '',
      postalCode: '',
      city: '',
      preferredDate: '',
      notes: '',
      privacy: false
    },
    mode: 'onTouched'
  });

  const area = useWatch({control, name: 'area'});
  const estimate = /^\d{1,4}$/.test(area ?? '') ? estimateCleaning('regular', Number(area)) : null;

  return (
    <div className="glass p-5 sm:p-7" data-cleaning-quick>
      <h2 className="text-xl leading-snug font-bold text-balance">{title}</h2>
      {form.status === 'done' ? (
        <div className="mt-4">
          <FormSuccess>{t('success')}</FormSuccess>
        </div>
      ) : (
        <form
          noValidate
          onSubmit={handleSubmit((values) =>
            form.submit(async (meta) => {
              const result = await sendCleaningAction({...values, ...meta});
              // the same lead event as the full form; `form_variant` tells the two apart in Tag Manager
              if (result.ok) pushDataLayer('form_submit_success', {form_name: CLEANING_FORM_ANCHOR, form_variant: 'quick', cleaning_type: values.cleaningType});
              return result;
            })
          )}
          className="mt-4 space-y-4"
        >
          <div className="grid gap-4 min-[420px]:grid-cols-[1.4fr_1fr]">
            <Field label={t('phone')} error={message(errors.phone?.message)}>
              <input className="field" type="tel" autoComplete="tel" placeholder="+358 40 123 4567" {...register('phone')} />
            </Field>
            <Field label={t('area')} error={message(errors.area?.message)}>
              <input className="field" inputMode="numeric" maxLength={4} placeholder={t('areaPlaceholder')} {...register('area')} />
            </Field>
          </div>
          <p className="min-h-6 text-base font-semibold text-teal-1" aria-live="polite" data-cleaning-quick-estimate>
            {estimate
              ? t('quickEstimate', {hours: new Intl.NumberFormat(locale).format(estimate.hours), price: formatEur(estimate.cents, locale)})
              : lead}
          </p>
          <FormFooter
            form={form}
            privacy={register('privacy')}
            privacyError={message(errors.privacy?.message)}
            submitLabel={t('submit')}
            privacyUrl={localizedUrl('/tietosuoja', locale)}
          />
          <p className="text-sm">
            <a href={`#${CLEANING_FORM_ANCHOR}`} className="link inline-flex min-h-11 items-center">
              {t('quickMore')}
            </a>
          </p>
        </form>
      )}
    </div>
  );
}
