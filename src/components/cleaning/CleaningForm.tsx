'use client';

import {useEffect, useState} from 'react';
import {useForm, useWatch} from 'react-hook-form';
import {zodResolver} from '@hookform/resolvers/zod';
import {useLocale, useTranslations} from 'next-intl';
import {sendCleaningAction} from '@/app/actions/forms';
import type {Locale} from '@/i18n/routing';
import {CLEANING_HOURLY_CENTS, estimateCleaning} from '@/lib/cleaning/pricing';
import {CLEANING_FORM_ANCHOR} from '@/lib/cleaning/site';
import {pushDataLayer} from '@/lib/consent';
import {CLEANING_TYPES, cleaningFields, type CleaningFields} from '@/lib/cleaning/schema';
import {formatEur} from '@/lib/format';
import {localizedUrl} from '@/lib/seo';
import {Field} from '@/components/forms/Field';
import {FormFooter, FormSuccess, useFieldMessage, useFormSubmit} from '@/components/forms/shared';

/**
 * Callback request of the cleaning site. Four fields are enough to call back with a price: name, phone,
 * type of cleaning and floor area; the indicative price follows the last two as they are typed.
 * Postal code, date and comment are optional and stay folded until asked for; the address is agreed on the call.
 */
export function CleaningForm({vatRegistered = false}: {vatRegistered?: boolean}) {
  const t = useTranslations('cleaning.form');
  const tc = useTranslations('cleaning');
  const tf = useTranslations('forms');
  const locale = useLocale() as Locale;
  const message = useFieldMessage();
  const form = useFormSubmit();
  const {
    register,
    handleSubmit,
    control,
    setValue,
    formState: {errors}
  } = useForm<CleaningFields>({
    resolver: zodResolver(cleaningFields),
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

  const [cleaningType, area, postalCode] = useWatch({control, name: ['cleaningType', 'area', 'postalCode']});
  const [more, setMore] = useState(false);
  const [lookup, setLookup] = useState<{postal: string; city: string} | null>(null);

  // the town is read from the postal code, so nobody has to type it
  useEffect(() => {
    if (!/^\d{5}$/.test(postalCode ?? '')) {
      setValue('city', '');
      return;
    }
    const controller = new AbortController();
    fetch(`/api/travel?postal=${postalCode}`, {signal: controller.signal})
      .then((res) => res.json())
      .then((quote: {municipality?: string}) => {
        const city = quote.municipality ?? '';
        setLookup({postal: postalCode, city});
        setValue('city', city);
      })
      // the lookup is a convenience: the address is agreed on the call anyway
      .catch(() => {});
    return () => controller.abort();
  }, [postalCode, setValue]);

  const found = lookup !== null && lookup.postal === postalCode ? lookup : null;
  const estimate = /^\d{1,4}$/.test(area ?? '') ? estimateCleaning(cleaningType, Number(area)) : null;
  const rate = formatEur(CLEANING_HOURLY_CENTS, locale);
  const optionalOpen = more || Boolean(errors.postalCode || errors.preferredDate || errors.notes);

  if (form.status === 'done') return <FormSuccess>{t('success')}</FormSuccess>;

  return (
    <form
      noValidate
      onSubmit={handleSubmit((values) =>
        form.submit(async (meta) => {
          const result = await sendCleaningAction({...values, ...meta});
          // Tag Manager "Custom Event" trigger of the lead conversion: pushed only once the server has
          // stored the request, never on a click or a failed validation
          if (result.ok) pushDataLayer('form_submit_success', {form_name: CLEANING_FORM_ANCHOR, cleaning_type: values.cleaningType});
          return result;
        })
      )}
      className="glass space-y-7 p-6 sm:p-9"
    >
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label={t('name')} error={message(errors.name?.message)}>
          <input className="field" autoComplete="name" autoCapitalize="words" {...register('name')} />
        </Field>
        <Field label={t('phone')} error={message(errors.phone?.message)}>
          <input className="field" type="tel" autoComplete="tel" placeholder="+358 40 123 4567" {...register('phone')} />
        </Field>
        <Field label={t('cleaningType')}>
          <select className="field" {...register('cleaningType')}>
            {CLEANING_TYPES.map((type) => (
              <option key={type} value={type}>
                {t(`types.${type}`)}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t('area')} error={message(errors.area?.message)}>
          <input className="field" inputMode="numeric" maxLength={4} placeholder={t('areaPlaceholder')} {...register('area')} />
        </Field>
      </div>

      {/* the calculator: floor area + type of cleaning → indicative price */}
      <div className="rounded-2xl border border-teal-2/30 bg-teal-soft px-5 py-4" aria-live="polite" data-cleaning-estimate>
        <p className="text-sm font-semibold tracking-wide text-teal-1 uppercase">{t('estimateTitle')}</p>
        {estimate ? (
          <>
            <p className="mt-1 text-xl leading-snug font-bold">
              {t('estimate', {
                hours: new Intl.NumberFormat(locale).format(estimate.hours),
                price: formatEur(estimate.cents, locale)
              })}
            </p>
            <p className="mt-1 text-sm text-muted">{t('estimateNote', {rate, vat: vatRegistered ? tc('vat') : ''})}</p>
          </>
        ) : (
          <p className="mt-1 text-base text-muted">{cleaningType === 'other' ? t('estimateOther') : t('estimateEmpty')}</p>
        )}
      </div>

      {optionalOpen ? (
        <div className="grid gap-5 sm:grid-cols-2">
          <Field
            label={t('postalCode')}
            optional={tf('optional')}
            hint={found ? (found.city ? t('cityFound', {city: found.city}) : t('postalUnknown')) : t('postalHint')}
            error={message(errors.postalCode?.message)}
          >
            <input className="field" inputMode="numeric" autoComplete="postal-code" maxLength={5} placeholder="00100" {...register('postalCode')} />
          </Field>
          <Field label={t('preferredDate')} optional={tf('optional')} error={message(errors.preferredDate?.message)}>
            <input className="field" type="date" {...register('preferredDate')} />
          </Field>
          <Field label={t('notes')} optional={tf('optional')} error={message(errors.notes?.message)} className="sm:col-span-2">
            <textarea className="field min-h-24" placeholder={t('notesPlaceholder')} {...register('notes')} />
          </Field>
        </div>
      ) : (
        <button type="button" className="link inline-flex min-h-11 items-center font-medium" onClick={() => setMore(true)}>
          + {t('more')}
        </button>
      )}

      <FormFooter
        form={form}
        privacy={register('privacy')}
        privacyError={message(errors.privacy?.message)}
        submitLabel={t('submit')}
        privacyUrl={localizedUrl('/tietosuoja', locale)}
      />
    </form>
  );
}
