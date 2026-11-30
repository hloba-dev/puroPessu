import {z} from 'zod';
import {locales} from '@/i18n/routing';
import {emailSchema, phoneSchema} from '@/lib/booking/schema';

/** Callback request of the home cleaning site, shared by the form and the Server Action. Messages are i18n keys. */

export const CLEANING_TYPES = ['regular', 'deep', 'move_out', 'other'] as const;
export const ROOM_OPTIONS = ['1', '2', '3', '4', '5+'] as const;
export const MIN_AREA_M2 = 10;
export const MAX_AREA_M2 = 1000;

export type CleaningType = (typeof CLEANING_TYPES)[number];

/** Today in Finland as YYYY-MM-DD (what a date input holds). */
export function todayInFinland(now = new Date()) {
  return new Intl.DateTimeFormat('sv-SE', {timeZone: 'Europe/Helsinki'}).format(now);
}

export const cleaningFields = z.object({
  name: z.string().trim().min(2, 'required').max(80, 'tooLong'),
  // the whole point of the form is the call back: the phone is required, the e-mail is not
  phone: phoneSchema,
  email: z
    .string()
    .trim()
    .max(160, 'tooLong')
    .refine((value) => value === '' || emailSchema.safeParse(value).success, 'email'),
  cleaningType: z.enum(CLEANING_TYPES),
  // kept as text (it comes from an input); whole square metres
  area: z
    .string()
    .trim()
    .min(1, 'required')
    .refine((value) => /^\d{1,4}$/.test(value) && Number(value) >= MIN_AREA_M2 && Number(value) <= MAX_AREA_M2, 'area'),
  rooms: z.enum(ROOM_OPTIONS),
  street: z.string().trim().min(3, 'required').max(120, 'tooLong'),
  postalCode: z.string().trim().regex(/^\d{5}$/, 'postalCode'),
  // filled in from the postal code, but the visitor may correct it
  city: z.string().trim().min(2, 'required').max(60, 'tooLong'),
  /** '' or YYYY-MM-DD, not in the past */
  preferredDate: z
    .string()
    .trim()
    .refine((value) => value === '' || (/^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value))), 'date')
    .refine((value) => value === '' || value >= todayInFinland(), 'date'),
  notes: z.string().trim().max(2000, 'tooLong'),
  privacy: z.boolean().refine((accepted) => accepted, 'privacy')
});

export const cleaningRequest = cleaningFields.extend({
  locale: z.enum(locales),
  /** honeypot */
  website: z.string().max(0)
});

export type CleaningFields = z.infer<typeof cleaningFields>;
