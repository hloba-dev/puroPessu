import {toHm, utcToZoned} from '@/lib/booking/tz';
import type {Tables} from '@/lib/supabase/database.types';

/** Home cleaning bookings: made by the owner, given to a worker. Nothing here touches the upholstery bookings. */

export type CleaningBooking = Tables<'cleaning_bookings'>;

export const CLEANING_BOOKING_STATUSES = ['planned', 'done', 'cancelled', 'not_done'] as const;
export type CleaningBookingStatus = (typeof CLEANING_BOOKING_STATUSES)[number];

/** How a callback request of the cleaning site can end. */
export const CLEANING_REQUEST_STATUSES = ['new', 'in_progress', 'no_answer', 'booked', 'done', 'not_done', 'cancelled'] as const;

export const CLEANING_TYPE_RU: Record<string, string> = {
  regular: 'Поддерживающая уборка',
  deep: 'Генеральная уборка',
  move_out: 'Уборка при переезде',
  other: 'Другое'
};

/** The migration that creates the table; named in the message shown while it has not been run. */
export const CLEANING_BOOKINGS_MIGRATION = 'supabase/migrations/20261214000001_cleaning_bookings.sql';
export const isMissingTable = (error: {code?: string} | null | undefined) => error?.code === '42P01' || error?.code === 'PGRST205';

const dayLong = new Intl.DateTimeFormat('ru-RU', {timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long'});

/** Local day and "10:00–13:00" of a booking. */
export function cleaningTimes(booking: Pick<CleaningBooking, 'starts_at' | 'duration_min'>, tz: string) {
  const start = utcToZoned(new Date(booking.starts_at), tz);
  const end = utcToZoned(new Date(Date.parse(booking.starts_at) + booking.duration_min * 60_000), tz);
  return {date: start.date, time: toHm(start.minutes), range: `${toHm(start.minutes)}–${toHm(end.minutes)}`};
}

export const fmtCleaningDay = (date: string) => dayLong.format(new Date(`${date}T12:00:00Z`));

/** Bookings grouped by local day, in the order they came. */
export function groupByDay<T extends Pick<CleaningBooking, 'starts_at' | 'duration_min'>>(bookings: T[], tz: string): [string, T[]][] {
  const days = new Map<string, T[]>();
  for (const booking of bookings) {
    const date = cleaningTimes(booking, tz).date;
    days.set(date, [...(days.get(date) ?? []), booking]);
  }
  return [...days];
}
