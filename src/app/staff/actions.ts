'use server';

import {revalidatePath} from 'next/cache';
import {redirect} from 'next/navigation';
import {z} from 'zod';
import {parseHm, zonedToUtc} from '@/lib/booking/tz';
import {CLEANING_BOOKING_STATUSES} from '@/lib/cleaning/bookings';
import {getSettings} from '@/lib/data/public';
import {parseHours} from '@/lib/staff/hours';
import {bookingFromRows} from '@/lib/data/store.supabase';
import {sendBookingEmails} from '@/lib/email/booking';
import {requireStaff, setsStatus} from '@/lib/staff/auth';
import {createServiceClient} from '@/lib/supabase/service';

/**
 * What a worker can do. Every action checks the session first and then works with the service role,
 * always narrowed to the worker's own rows (their shifts, the bookings of their cleaner).
 */

function fail(path: string, message: string): never {
  redirect(`${path}?error=${encodeURIComponent(message)}`);
}

/** «Начал работу»: opens a shift at the server's clock. A second tap changes nothing. */
export async function clockIn() {
  const {account} = await requireStaff();
  const {error} = await createServiceClient().from('work_shifts').insert({user_id: account.user_id, started_at: new Date().toISOString()});
  // 23505: a shift is already running (double tap, two phones)
  if (error && error.code !== '23505') fail('/staff', 'Не удалось начать смену. Попробуйте ещё раз.');
  revalidatePath('/staff');
}

/** «Закончил»: closes the running shift at the server's clock. */
export async function clockOut() {
  const {account} = await requireStaff();
  const {error} = await createServiceClient()
    .from('work_shifts')
    .update({ended_at: new Date().toISOString()})
    .eq('user_id', account.user_id)
    .is('ended_at', null);
  if (error) fail('/staff', 'Не удалось закончить смену. Попробуйте ещё раз.');
  revalidatePath('/staff');
}

// what a worker may do with a booking: confirm a new one, finish a confirmed one, cancel
const NEXT_FROM: Record<string, string[]> = {confirmed: ['pending'], done: ['confirmed'], cancelled: ['pending', 'confirmed']};

export async function setOwnBookingStatus(form: FormData) {
  const {account} = await requireStaff();
  const back = '/staff/bookings';
  if (!setsStatus(account) || account.staff_id === null) fail(back, 'Нет права менять статус броней');
  const id = String(form.get('id') ?? '');
  const status = z.enum(['confirmed', 'done', 'cancelled']).parse(String(form.get('status') ?? ''));

  const db = createServiceClient();
  const {data: row, error} = await db
    .from('bookings')
    .update({status})
    .eq('id', id)
    // only the worker's own bookings, and only the allowed step
    .eq('staff_id', account.staff_id)
    .in('status', NEXT_FROM[status] as ('pending' | 'confirmed')[])
    .select('*')
    .maybeSingle();
  if (error || !row) fail(back, 'Не удалось изменить статус: бронь не найдена или уже изменена');

  // the customer hears about a confirmation or a cancellation, as when the owner does it
  if (status === 'confirmed' || status === 'cancelled') {
    const [{data: items}, settings] = await Promise.all([db.from('booking_items').select('*').eq('booking_id', id).order('id'), getSettings()]);
    await sendBookingEmails(bookingFromRows(row, items ?? []), settings, status, {customerOnly: true}).catch((e) =>
      console.error('[staff] booking e-mail failed', e)
    );
  }
  revalidatePath('/staff/bookings');
  revalidatePath('/admin', 'layout');
}

/**
 * A worker corrects a cleaning booking given to them: when it is, how long it takes, the address,
 * the comment and the status. The customer, the price and the assignment stay with the owner.
 */
export async function updateOwnCleaningBooking(form: FormData) {
  const {account} = await requireStaff();
  const back = '/staff/cleaning';
  const text = (key: string) => String(form.get(key) ?? '').trim();
  const date = text('date');
  const time = text('time');
  const durationMin = parseHours(text('hours'));
  const status = z.enum(CLEANING_BOOKING_STATUSES).safeParse(text('status'));
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time) || Number.isNaN(Date.parse(`${date}T${time}:00Z`))) fail(back, 'Укажите дату и время уборки');
  if (!durationMin || durationMin < 15) fail(back, 'Укажите длительность в часах, например 3 или 2,5');
  if (!status.success) fail(back, 'Выберите статус');

  const {timezone} = await getSettings();
  const {data, error} = await createServiceClient()
    .from('cleaning_bookings')
    .update({
      starts_at: zonedToUtc(date, parseHm(time), timezone).toISOString(),
      duration_min: durationMin,
      address: text('address').slice(0, 200),
      notes: text('notes').slice(0, 2000) || null,
      status: status.data
    })
    .eq('id', text('id'))
    // only the worker's own bookings
    .eq('assigned_to', account.user_id)
    .select('id')
    .maybeSingle();
  if (error || !data) fail(back, 'Не удалось сохранить: уборка не найдена или передана другому работнику');
  revalidatePath('/staff/cleaning');
  revalidatePath('/admin', 'layout');
  redirect(`${back}?saved=1`);
}

export async function staffSignOut() {
  const {supabase} = await requireStaff();
  await supabase.auth.signOut();
  redirect('/staff/login');
}
