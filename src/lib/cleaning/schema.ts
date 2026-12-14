import {z} from 'zod';
import {locales} from '@/i18n/routing';
import {emailSchema, phoneSchema} from '@/lib/booking/schema';

/** Callback request of the home cleaning site (name, phone, type and size; the rest is optional), shared by the form and the Server Action. Messages are i18n keys. */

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
  // the short form asks only for the contact, the type and the size; the address is agreed on the call
  rooms: z.enum(ROOM_OPTIONS).or(z.literal('')),
  street: z.string().trim().max(120, 'tooLong'),
  /** optional: tells us the town before the call */
  postalCode: z
    .string()
    .trim()
    .refine((value) => value === '' || /^\d{5}$/.test(value), 'postalCode'),
  // filled in from the postal code
  city: z.string().trim().max(60, 'tooLong'),
  /** '' or YYYY-MM-DD, not in the past */
  preferredDate: z
    .string()
    .trim()
    .refine((value) => value === '' || (/^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value))), 'date')
    .refine((value) => value === '' || value >= todayInFinland(), 'date'),
  notes: z.string().trim().max(2000, 'tooLong'),
  privacy: z.boolean().refine((accepted) => accepted, 'privacy')
});

/** The two-field form of the first screen: phone and floor area; the name is asked on the call. */
export const cleaningQuickFields = cleaningFields.extend({
  name: z.string().trim().max(80, 'tooLong')
});

export const cleaningRequest = cleaningQuickFields.extend({
  locale: z.enum(locales),
  /** honeypot */
  website: z.string().max(0)
});

export type CleaningFields = z.infer<typeof cleaningFields>;
