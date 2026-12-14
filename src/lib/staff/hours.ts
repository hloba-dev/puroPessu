import {parseHm, toHm, utcToZoned, zonedToUtc} from '@/lib/booking/tz';

/** Time tracking maths. Pure: no database, the clock is passed in. */

export interface Shift {
  id: string;
  started_at: string;
  ended_at: string | null;
  paid_at: string | null;
  /** hours added by the owner without a from–to: the clock times of the entry mean nothing */
  is_manual?: boolean;
  note?: string | null;
}

/** Whole minutes worked in a shift; a running shift counts up to `now`. */
export function shiftMinutes(shift: Pick<Shift, 'started_at' | 'ended_at'>, now: number): number {
  const end = shift.ended_at ? Date.parse(shift.ended_at) : now;
  return Math.max(0, Math.floor((end - Date.parse(shift.started_at)) / 60_000));
}

export const totalMinutes = (shifts: Pick<Shift, 'started_at' | 'ended_at'>[], now: number) =>
  shifts.reduce((sum, shift) => sum + shiftMinutes(shift, now), 0);

/** "7 ч 05 мин", "40 мин", "8 ч" */
export function fmtWorked(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m} мин`;
  return m === 0 ? `${h} ч` : `${h} ч ${String(m).padStart(2, '0')} мин`;
}

/** Hours as a decimal for the payroll sum: 7 h 30 min → "7,5". */
export const fmtDecimalHours = (minutes: number) =>
  (minutes / 60).toLocaleString('ru-RU', {minimumFractionDigits: 0, maximumFractionDigits: 2});

export interface HoursSummary {
  /** the running shift, if the worker is clocked in */
  open: Shift | null;
  /** not paid out yet, newest first; includes the running shift */
  unpaid: Shift[];
  /** minutes not paid out yet, the running shift included up to `now` */
  unpaidMin: number;
  /** minutes of unpaid shifts that started on the given local day */
  todayMin: number;
}

export function summarize(shifts: Shift[], now: number, tz: string): HoursSummary {
  const today = utcToZoned(new Date(now), tz).date;
  const unpaid = shifts.filter((s) => !s.paid_at).sort((a, b) => Date.parse(b.started_at) - Date.parse(a.started_at));
  return {
    open: unpaid.find((s) => !s.ended_at) ?? null,
    unpaid,
    unpaidMin: totalMinutes(unpaid, now),
    todayMin: totalMinutes(
      shifts.filter((s) => utcToZoned(new Date(s.started_at), tz).date === today),
      now
    )
  };
}

export interface Payout {
  paidAt: string;
  minutes: number;
  shifts: number;
}

/** Paid shifts grouped by the moment they were paid out (one "reset" marks them all with the same time), newest first. */
export function payouts(shifts: Shift[]): Payout[] {
  const byTime = new Map<string, Payout>();
  for (const shift of shifts) {
    if (!shift.paid_at || !shift.ended_at) continue;
    // the same instant can come back from the database in different spellings
    const key = new Date(shift.paid_at).toISOString();
    const entry = byTime.get(key) ?? {paidAt: key, minutes: 0, shifts: 0};
    entry.minutes += shiftMinutes(shift, 0);
    entry.shifts += 1;
    byTime.set(key, entry);
  }
  return [...byTime.values()].sort((a, b) => b.paidAt.localeCompare(a.paidAt));
}

/** A shift left running this long was most likely forgotten. */
export const FORGOTTEN_AFTER_MIN = 14 * 60;

/** UTC instant → value of an `<input type="datetime-local">` in the given zone. */
export function toLocalInput(iso: string, tz: string): string {
  const local = utcToZoned(new Date(iso), tz);
  return `${local.date}T${toHm(local.minutes)}`;
}

/** Value of an `<input type="datetime-local">` in the given zone → UTC instant, or null when it is not a date. */
export function fromLocalInput(value: string, tz: string): string | null {
  const match = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/.exec(value.trim());
  if (!match) return null;
  const minutes = parseHm(match[2]);
  if (Number.isNaN(Date.parse(`${match[1]}T00:00:00Z`)) || !(minutes >= 0 && minutes < 24 * 60)) return null;
  return zonedToUtc(match[1], minutes, tz).toISOString();
}

/** The most hours one manual entry can add. */
export const MAX_MANUAL_HOURS = 24;

/** "3", "1,5", "0.25" → whole minutes; null when it is not a sensible amount of hours. */
export function parseHours(value: string): number | null {
  const text = value.trim().replace(',', '.');
  if (!/^\d{1,2}(\.\d{1,2})?$/.test(text)) return null;
  const minutes = Math.round(Number(text) * 60);
  return minutes > 0 && minutes <= MAX_MANUAL_HOURS * 60 ? minutes : null;
}

/**
 * Where a manual entry sits on the timeline: it ends now when it is for today, and starts at noon of
 * an earlier day. The times only place the entry on the right day; they are not shown.
 */
export function manualShiftTimes(minutes: number, date: string, now: number, tz: string): {startedAt: string; endedAt: string} | null {
  const today = utcToZoned(new Date(now), tz).date;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(`${date}T00:00:00Z`)) || date > today) return null;
  const end = date === today ? now : zonedToUtc(date, 12 * 60, tz).getTime() + minutes * 60_000;
  return {startedAt: new Date(end - minutes * 60_000).toISOString(), endedAt: new Date(end).toISOString()};
}
