import type {CleaningType} from './schema';

/**
 * Indicative prices of the home cleaning site. The work is billed by the hour; the exact price is
 * always agreed by phone from the real scope of work. Everything shown on the page (the rate, the
 * example table and the estimate in the form) is derived from the numbers in this file.
 */

/** Hourly rate as shown to the customer; "incl. VAT" is added next to it once the company is registered for VAT (/admin). */
export const CLEANING_HOURLY_CENTS = 4820;

/** Discount on the first cleaning shown on the coupon; 0 hides it. */
export const FIRST_CLEANING_DISCOUNT_PCT = 10;

/** How much one hour of work covers and the shortest visit, per type of cleaning. */
export const CLEANING_NORMS: Record<Exclude<CleaningType, 'other'>, {m2PerHour: number; minHours: number}> = {
  regular: {m2PerHour: 22, minHours: 2},
  deep: {m2PerHour: 11, minHours: 3},
  move_out: {m2PerHour: 9, minHours: 4}
};

/** Home sizes of the example table, m². */
export const CLEANING_EXAMPLE_AREAS = [40, 60, 80, 100];

export interface CleaningEstimate {
  hours: number;
  cents: number;
}

/** Hours rounded up to half an hour and the price at the hourly rate; null when there is nothing to estimate from. */
export function estimateCleaning(type: CleaningType, areaM2: number): CleaningEstimate | null {
  if (type === 'other' || !Number.isFinite(areaM2) || areaM2 <= 0) return null;
  const norm = CLEANING_NORMS[type];
  const hours = Math.max(norm.minHours, Math.ceil((areaM2 / norm.m2PerHour) * 2) / 2);
  // whole euros: the figure is an estimate, not an invoice line
  return {hours, cents: Math.round((hours * CLEANING_HOURLY_CENTS) / 100) * 100};
}
