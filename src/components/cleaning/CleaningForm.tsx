'use client';

import {useEffect, useRef, useState} from 'react';
import {useForm, useWatch} from 'react-hook-form';
import {zodResolver} from '@hookform/resolvers/zod';
import {useLocale, useTranslations} from 'next-intl';
import {sendCleaningAction} from '@/app/actions/forms';
import type {Locale} from '@/i18n/routing';
import {CLEANING_TYPES, ROOM_OPTIONS, cleaningFields, type CleaningFields} from '@/lib/cleaning/schema';
import {localizedUrl} from '@/lib/seo';
import {Field} from '@/components/forms/Field';
import {FormFooter, FormSuccess, useFieldMessage, useFormSubmit} from '@/components/forms/shared';

const legend = 'mb-4 text-lg font-semibold';

/**
 * Callback request of the cleaning site: contact, home details and address.
 * The city is filled in from the postal code (the same lookup as the booking form) and stays editable.
 */
export function CleaningForm() {
  const t = useTranslations('cleaning.form');
  const tf = useTranslations('forms');
  const locale = useLocale() as Locale;
  const message = useFieldMessage();
  const form = useFormSubmit();
  const {
    register,
    handleSubmit,
    control,
    getValues,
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
      rooms: '2',
      street: '',
      postalCode: '',
      city: '',
      preferredDate: '',
      notes: '',
      privacy: false
    },
    mode: 'onTouched'
  });

  const postalCode = useWatch({control, name: 'postalCode'});
  /** what the lookup last wrote into the city field: a city typed by the visitor is never overwritten */
  const filledCity = useRef('');
  const [lookup, setLookup] = useState<{postal: string; found: boolean} | null>(null);

  useEffect(() => {
    if (!/^\d{5}$/.test(postalCode ?? '')) return;
    const controller = new AbortController();
    fetch(`/api/travel?postal=${postalCode}`, {signal: controller.signal})
      .then((res) => res.json())
      .then((quote: {municipality?: string}) => {
        const municipality = quote.municipality;
        setLookup({postal: postalCode, found: Boolean(municipality)});
        if (!municipality) return;
        const current = getValues('city').trim();
        if (current === '' || current === filledCity.current) {
          filledCity.current = municipality;
          setValue('city', municipality, {shouldValidate: true});
        }
      })
      // the lookup is a convenience: without it the visitor types the city
      .catch(() => {});
    return () => controller.abort();
  }, [postalCode, getValues, setValue]);

  const unknownPostal = lookup !== null && lookup.postal === postalCode && !lookup.found;

  if (form.status === 'done') return <FormSuccess>{t('success')}</FormSuccess>;

  return (
    <form
      noValidate
      onSubmit={handleSubmit((values) => form.submit((meta) => sendCleaningAction({...values, ...meta})))}
      className="glass space-y-9 p-6 sm:p-9"
    >
      <fieldset>
        <legend className={legend}>{t('contactLegend')}</legend>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label={t('name')} error={message(errors.name?.message)}>
            <input className="field" autoComplete="name" autoCapitalize="words" {...register('name')} />
          </Field>
          <Field label={t('phone')} error={message(errors.phone?.message)}>
            <input className="field" type="tel" autoComplete="tel" placeholder="+358 40 123 4567" {...register('phone')} />
          </Field>
          <Field label={t('email')} optional={tf('optional')} error={message(errors.email?.message)} className="sm:col-span-2">
            <input className="field" type="email" autoComplete="email" {...register('email')} />
          </Field>
        </div>
      </fieldset>

      <fieldset>
        <legend className={legend}>{t('homeLegend')}</legend>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label={t('cleaningType')} className="sm:col-span-2">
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
          <Field label={t('rooms')}>
            <select className="field" {...register('rooms')}>
              {ROOM_OPTIONS.map((rooms) => (
                <option key={rooms} value={rooms}>
                  {rooms === '5+' ? t('roomsMore') : t('roomsOption', {count: Number(rooms)})}
                </option>
              ))}
            </select>
          </Field>
          <Field label={t('preferredDate')} optional={tf('optional')} error={message(errors.preferredDate?.message)}>
            <input className="field" type="date" {...register('preferredDate')} />
          </Field>
        </div>
      </fieldset>

      <fieldset>
        <legend className={legend}>{t('addressLegend')}</legend>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label={t('postalCode')} error={message(errors.postalCode?.message)}>
            <input className="field" inputMode="numeric" autoComplete="postal-code" maxLength={5} placeholder="00100" {...register('postalCode')} />
          </Field>
          <Field label={t('city')} hint={unknownPostal ? t('cityUnknown') : t('cityHint')} error={message(errors.city?.message)}>
            <input className="field" autoComplete="address-level2" {...register('city')} />
          </Field>
          <Field label={t('street')} error={message(errors.street?.message)} className="sm:col-span-2">
            <input className="field" autoComplete="street-address" placeholder={t('streetPlaceholder')} {...register('street')} />
          </Field>
          <Field label={t('notes')} optional={tf('optional')} error={message(errors.notes?.message)} className="sm:col-span-2">
            <textarea className="field min-h-24" placeholder={t('notesPlaceholder')} {...register('notes')} />
          </Field>
        </div>
      </fieldset>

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
