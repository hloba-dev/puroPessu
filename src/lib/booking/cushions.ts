import type {L10n} from '@/lib/types';

/**
 * Decorative cushions of a booking entered by hand. They are an extra to the order, not an item of it: they cost
 * money and take time, but do not count towards the "several items" discount. Not offered in the online booking,
 * so they are not a row of the catalog.
 */
export const CUSHION = {
  slug: 'cushion',
  name: {fi: 'Koristetyyny', ru: 'Декоративная подушка', en: 'Decorative cushion'} satisfies L10n,
  priceCents: 1000,
  durationMin: 5
};

export const MAX_CUSHIONS = 50;

/** A quantity from a form field: a whole number from 0 to the maximum. */
export const cushionCount = (value: unknown) => Math.min(MAX_CUSHIONS, Math.max(0, Math.floor(Number(value)) || 0));
