'use server';

import {revalidatePath} from 'next/cache';
import {redirect} from 'next/navigation';
import {z} from 'zod';
import {requireAdmin} from '@/lib/admin/auth';
import {normalizePhone} from '@/lib/booking/schema';
import {parseHm, zonedToUtc} from '@/lib/booking/tz';
import {CLEANING_BOOKINGS_MIGRATION, CLEANING_BOOKING_STATUSES, isMissingTable} from '@/lib/cleaning/bookings';
import {CLEANING_TYPES} from '@/lib/cleaning/schema';
import {getSettings} from '@/lib/data/public';
import {parseEuro} from '@/lib/money';
import {parseHours} from '@/lib/staff/hours';

/** Home cleaning bookings of the admin panel. They are separate from the upholstery bookings in every way. */

const LIST = '/admin/cleaning-bookings';
const FORM = '/admin/cleaning-bookings/new';
const str = (form: FormData, key: string) => String(form.get(key) ?? '').trim();

function refresh() {
  revalidatePath(LIST);
  revalidatePath('/admin/cleaning');
  revalidatePath('/staff/cleaning');
}

/** Creates a booking or saves an edited one. Date and time are Helsinki wall-clock. */
export async function saveCleaningBooking(form: FormData) {
  const {supabase} = await requireAdmin();
  const id = str(form, 'id');
  const requestId = str(form, 'request_id');
  const fail = (message: string): never => {
    const query = new URLSearchParams({error: message, ...(id ? {id} : {}), ...(requestId ? {request: requestId} : {})});
    redirect(`${FORM}?${query}`);
  };

  const name = str(form, 'customer_name');
  const phone = normalizePhone(str(form, 'phone'));
  const date = str(form, 'date');
  const time = str(form, 'time');
  const durationMin = parseHours(str(form, 'hours'));
  const areaRaw = str(form, 'area');
  const priceRaw = str(form, 'price');
  const price = priceRaw ? parseEuro(priceRaw) : null;
  const type = z.enum(CLEANING_TYPES).safeParse(str(form, 'cleaning_type'));
  const status = z.enum(CLEANING_BOOKING_STATUSES).safeParse(str(form, 'status') || 'planned');

  if (!name) fail('Укажите имя клиента');
  if (!/^\+\d{7,15}$/.test(phone)) fail('Укажите телефон клиента');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time) || Number.isNaN(Date.parse(`${date}T${time}:00Z`))) fail('Укажите дату и время уборки');
  if (!durationMin || durationMin < 15) fail('Укажите длительность в часах, например 3 или 2,5');
  if (areaRaw && !(/^\d{1,4}$/.test(areaRaw) && Number(areaRaw) >= 1)) fail('Площадь — целое число квадратных метров');
  if (priceRaw && price === null) fail('Цена — число, например 145 или 144,60');
  if (!type.success || !status.success) fail('Проверьте тип уборки и статус');

  const {timezone} = await getSettings();
  const row = {
    customer_name: name,
    phone,
    address: str(form, 'address'),
    cleaning_type: type.data!,
    area_m2: areaRaw ? Number(areaRaw) : null,
    starts_at: zonedToUtc(date, parseHm(time), timezone).toISOString(),
    duration_min: durationMin!,
    price_cents: price,
    notes: str(form, 'notes') || null,
    assigned_to: str(form, 'assigned_to') || null,
    status: status.data!
  };

  const {error} = id
    ? await supabase.from('cleaning_bookings').update(row).eq('id', id)
    : await supabase.from('cleaning_bookings').insert({...row, request_id: requestId || null});
  if (error) fail(isMissingTable(error) ? `В базе ещё нет таблицы броней уборки. Выполните в Supabase → SQL Editor файл ${CLEANING_BOOKINGS_MIGRATION}.` : error.message);

  // the request the booking was made from is settled: it shows as booked in the list of requests
  if (!id && requestId) await supabase.from('cleaning_requests').update({status: 'booked'}).eq('id', requestId);
  refresh();
  redirect(`${LIST}?saved=1`);
}

export async function setCleaningBookingStatus(form: FormData) {
  const {supabase} = await requireAdmin();
  const status = z.enum(CLEANING_BOOKING_STATUSES).parse(str(form, 'status'));
  await supabase.from('cleaning_bookings').update({status}).eq('id', str(form, 'id'));
  refresh();
}

/** Gives the booking to a worker (or to nobody) straight from the list. */
export async function assignCleaningBooking(form: FormData) {
  const {supabase} = await requireAdmin();
  await supabase.from('cleaning_bookings').update({assigned_to: str(form, 'assigned_to') || null}).eq('id', str(form, 'id'));
  refresh();
}

export async function deleteCleaningBooking(form: FormData) {
  const {supabase} = await requireAdmin();
  await supabase.from('cleaning_bookings').delete().eq('id', str(form, 'id'));
  refresh();
}
