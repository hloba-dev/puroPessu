'use server';

import {randomBytes} from 'node:crypto';
import {revalidatePath, revalidateTag} from 'next/cache';
import {redirect} from 'next/navigation';
import {z} from 'zod';
import {locales, type Locale} from '@/i18n/routing';
import {getAdmin, requireAdmin} from '@/lib/admin/auth';
import {bookingEditHref, bookingsBackPath, weekStart} from '@/lib/admin/board';
import {slugify, uniqueSlug} from '@/lib/admin/slug';
import {blockFromRow, dayRangeInterval, planClose, planOpen, type DayRange} from '@/lib/booking/blocks';
import {priceCart} from '@/lib/booking/cart';
import {CUSHION, cushionCount} from '@/lib/booking/cushions';
import {manualDiscountCents, PROMO_MODES, type DiscountUnit} from '@/lib/booking/manual-discount';
import {describePromo} from '@/lib/booking/promo-details';
import {PARKING, normalizePhone} from '@/lib/booking/schema';
import {CLEANING_REQUEST_STATUSES} from '@/lib/cleaning/bookings';
import {buildSlotStates, busyEnd, dayBusyRanges, type SlotState} from '@/lib/booking/slots';
import {quoteTravel} from '@/lib/booking/travel';
import {addDays, parseHm, toHm, utcToZoned, zonedToUtc} from '@/lib/booking/tz';
import {settingKey} from '@/lib/data/mappers';
import {CACHE_TAGS, getCatalog, getSettings} from '@/lib/data/public';
import {getStore} from '@/lib/data/store';
import {bookingFromRows} from '@/lib/data/store.supabase';
import {sendBookingEmails, sendBookingMessage} from '@/lib/email/booking';
import {emailLayout, esc, sendMail} from '@/lib/email/send';
import {GIFT_VALID_MONTHS} from '@/lib/forms/schema';
import {formatEur, l10n} from '@/lib/format';
import {parseEuro} from '@/lib/money';
import {createsBookings, getStaff, type StaffAccount} from '@/lib/staff/auth';
import {buildGiftCardPdf} from '@/lib/giftcard-pdf';
import {localizedUrl} from '@/lib/seo';
import type {Enums, Json} from '@/lib/supabase/database.types';
import {createServiceClient} from '@/lib/supabase/service';
import type {Settings} from '@/lib/types';

const str = (form: FormData, key: string) => String(form.get(key) ?? '').trim();
const int = (form: FormData, key: string) => Math.round(Number(str(form, key).replace(',', '.')) || 0);
/** A price field: anything that is not a clean amount is refused (never silently saved as 0 €). */
function money(form: FormData, key: string, back: string): number {
  const value = parseEuro(str(form, key));
  if (value === null) fail(back, `Некорректная сумма «${str(form, key)}»: введите число, например 150 или 12,50`);
  return value;
}
const bool = (form: FormData, key: string) => form.get(key) === 'on' || form.get(key) === 'true';
const trilingual = (form: FormData, prefix: string) => ({
  fi: str(form, `${prefix}_fi`),
  ru: str(form, `${prefix}_ru`),
  en: str(form, `${prefix}_en`)
});

/** Public pages cache catalog data for a few minutes: drop the cache right after an admin edit. */
function refresh(...tags: (keyof typeof CACHE_TAGS)[]) {
  for (const tag of tags) revalidateTag(CACHE_TAGS[tag], {expire: 0});
}

function fail(path: string, message: string): never {
  const [base, hash = ''] = path.split('#');
  redirect(`${base}${base.includes('?') ? '&' : '?'}error=${encodeURIComponent(message)}${hash && `#${hash}`}`);
}

// ---------- bookings ----------

const BOOKING_STATUSES = ['pending', 'confirmed', 'done', 'cancelled'] as const;

/** Where a booking form came from: the same view of the booking board is shown again if the action fails. */
function bookingsBack(form: FormData) {
  return bookingsBackPath(str(form, 'back'));
}

export async function setBookingStatus(form: FormData) {
  const {supabase} = await requireAdmin();
  const id = str(form, 'id');
  const back = bookingsBack(form);
  const status = z.enum(BOOKING_STATUSES).parse(str(form, 'status'));
  const {data: before} = await supabase.from('bookings').select('status').eq('id', id).maybeSingle();
  const {data: row, error} = await supabase.from('bookings').update({status}).eq('id', id).select('*').maybeSingle();
  // 23P01: the exclusion constraint — a cancelled booking cannot come back onto a time that was taken since
  if (error?.code === '23P01') fail(back, 'Это время уже занято другой бронью: восстановить бронь на него нельзя.');
  if (error || !row) fail(back, error?.message ?? 'Бронь не найдена');

  // tell the customer when the booking is confirmed or cancelled by us
  if (before?.status !== status && (status === 'confirmed' || status === 'cancelled')) {
    const [{data: items}, settings] = await Promise.all([
      supabase.from('booking_items').select('*').eq('booking_id', id).order('id'),
      getSettings()
    ]);
    await sendBookingEmails(bookingFromRows(row, items ?? []), settings, status, {customerOnly: true}).catch((e) =>
      console.error('[admin] booking e-mail failed', e)
    );
  }
  revalidatePath('/admin', 'layout');
}

/**
 * Gate of the manual booking form, which the owner uses in the admin panel and a worker with the
 * "creates bookings" permission uses at /staff. `staff` is null for the owner.
 */
async function requireBookingCreator(): Promise<{staff: (StaffAccount & {staff_id: number}) | null}> {
  if (await getAdmin()) return {staff: null};
  const worker = await getStaff();
  if (worker && createsBookings(worker.account)) return {staff: worker.account as StaffAccount & {staff_id: number}};
  // neither: the usual way out to the admin login
  await requireAdmin();
  return {staff: null};
}

/** First order or returning customer — for the live price on the manual booking form. */
export async function checkManualCustomer(email: string, phone: string): Promise<'first' | 'repeat'> {
  await requireBookingCreator();
  const mail = String(email ?? '').trim().slice(0, 160);
  const tel = normalizePhone(String(phone ?? '')).slice(0, 20);
  return (await getStore().isReturningCustomer(mail, tel)) ? 'repeat' : 'first';
}

export interface ManualDay {
  /**
   * every start time: within opening hours for a worker, of the whole day for the owner (`offHours` marks
   * the ones outside opening hours); `free: false` is taken, blocked or already past
   */
  slots: SlotState[];
  /** taken stretches of the day, "HH:mm–HH:mm" or "весь день" */
  busy: string[];
}

/**
 * The calendar of the manual booking form: for every day up to the booking horizon, which start times are free
 * for a visit of this length. Same rules as the online booking, except that no lead time is needed and that
 * the owner (not a worker) may also take any free time outside opening hours. The owner may ask for one
 * cleaner's calendar; a worker always gets their own.
 */
export async function getManualAvailability(
  durationMin: number,
  staffId?: number
): Promise<{days: Record<string, ManualDay>} | {error: true}> {
  const {staff} = await requireBookingCreator();
  return manualAvailability(durationMin, {staffId: staff?.staff_id ?? staffId, anyTime: !staff});
}

/**
 * The same calendar for moving an existing booking (owner only): the time the booking holds now counts as
 * free, so it can be moved within its own slot, for example half an hour later.
 */
export async function getBookingAvailability(
  bookingId: string,
  durationMin: number,
  staffId?: number
): Promise<{days: Record<string, ManualDay>} | {error: true}> {
  const {supabase} = await requireAdmin();
  const {data: own} = await supabase.from('bookings').select('staff_id, starts_at, ends_at').eq('id', bookingId).maybeSingle();
  if (!own) return {error: true};
  return manualAvailability(durationMin, {staffId, anyTime: true}, own);
}

async function manualAvailability(
  durationMin: number,
  /** `staffId`: one cleaner's calendar instead of everybody's; `anyTime`: outside opening hours too (owner only) */
  {staffId, anyTime}: {staffId?: number; anyTime: boolean},
  /** the booking being moved: its own time is not in the way */
  own?: {staff_id: number | null; starts_at: string; ends_at: string}
): Promise<{days: Record<string, ManualDay>} | {error: true}> {
  const duration = Math.round(Number(durationMin));
  if (!Number.isFinite(duration) || duration < 5 || duration > 16 * 60) return {error: true};

  const settings = await getSettings();
  const now = new Date();
  const today = utcToZoned(now, settings.timezone).date;
  const from = zonedToUtc(today, 0, settings.timezone).toISOString();
  const to = zonedToUtc(addDays(today, settings.bookingHorizonDays + 1), 0, settings.timezone).toISOString();
  try {
    const schedule = await getStore().getSchedule(from, to);
    const busy = schedule.busy.map((b) => ({staffId: b.staffId, start: Date.parse(b.start), end: Date.parse(b.end)}));
    if (own) {
      const index = busy.findIndex(
        (b) => b.staffId === own.staff_id && b.start === Date.parse(own.starts_at) && b.end === Date.parse(own.ends_at)
      );
      if (index >= 0) busy.splice(index, 1);
    }
    const staffIds = staffId ? schedule.staffIds.filter((id) => id === staffId) : schedule.staffIds;
    // one cleaner's calendar lists as taken only what is in that cleaner's way
    const shownBusy = staffId ? busy.filter((b) => b.staffId === null || b.staffId === staffId) : busy;
    const days: Record<string, ManualDay> = {};
    for (let i = 0; i <= settings.bookingHorizonDays; i++) {
      const date = addDays(today, i);
      days[date] = {
        slots: buildSlotStates({
          date,
          durationMin: duration,
          settings: {...settings, leadTimeHours: 0},
          staffIds,
          busy,
          now,
          anyTime
        }),
        busy: dayBusyRanges(date, shownBusy, settings.timezone).map((r) =>
          r.from === 0 && r.to === 24 * 60 ? 'весь день' : `${toHm(r.from)}–${toHm(r.to)}`
        )
      };
    }
    return {days};
  } catch (error) {
    console.error('[admin] manual availability failed', error);
    return {error: true};
  }
}

export async function createManualBooking(form: FormData) {
  const {staff} = await requireBookingCreator();
  const back = staff ? '/staff/bookings/new' : '/admin/bookings/new';
  const [catalog, settings] = await Promise.all([getCatalog(), getSettings()]);

  const slugs = form.getAll('item_slug').map(String);
  const qtys = form.getAll('item_qty').map((v) => Number(v) || 0);
  const cart = slugs
    .map((slug, i) => ({slug, qty: qtys[i], options: [] as string[], veryDirty: false}))
    .filter((line) => line.slug && line.qty > 0);
  const cushions = cushionCount(str(form, 'cushions'));
  if (cart.length === 0 && cushions === 0) fail(back, 'Добавьте хотя бы одну позицию');

  const postalCode = str(form, 'postal_code');
  const travel = quoteTravel(await getStore().findPostalCode(postalCode), settings);
  const phone = normalizePhone(str(form, 'phone'));
  const customer = (await getStore().isReturningCustomer(str(form, 'email'), phone)) ? 'repeat' : 'first';
  const promoMode = z.enum(PROMO_MODES).catch('auto').parse(str(form, 'promo_mode'));
  const quote = priceCart(cart, catalog, {
    minOrderCents: settings.minOrderCents,
    travelCents: travel.status === 'ok' ? travel.feeCents : money(form, 'travel_eur', back),
    // 'auto': the same discounts and bundle offers as in the online booking
    promotions: promoMode === 'auto' ? settings.promotions : null,
    customer,
    cushions
  });
  if (quote.invalid.length > 0 || quote.durationMin <= 0) fail(back, `Недоступные позиции: ${quote.invalid.join(', ')}`);

  // the operator's own discount replaces the automatic ones; like them it is taken off the cleaning price only
  let promoCents = quote.promoCents;
  let promoDetails = describePromo(quote, customer, settings.promotions);
  if (promoMode === 'manual') {
    const unit: DiscountUnit = str(form, 'manual_discount_unit') === 'pct' ? 'pct' : 'eur';
    const value = str(form, 'manual_discount');
    const cents = manualDiscountCents(quote.subtotalCents + quote.minFillCents, value, unit);
    if (cents === null) fail(back, `Некорректная скидка «${value}»: введите число, например 20 или 12,50`);
    promoCents = cents;
    promoDetails =
      cents > 0 ? {kind: 'manual', ...(unit === 'pct' ? {percent: Number(value.replace(',', '.'))} : {})} : {kind: 'none'};
  }
  const totalCents = quote.totalCents - (promoCents - quote.promoCents);

  const date = str(form, 'date');
  const time = str(form, 'time');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time)) fail(back, 'Укажите дату и время');
  const startsAt = zonedToUtc(date, parseHm(time), settings.timezone).toISOString();
  const endsAt = busyEnd(startsAt, quote.durationMin, settings.bufferMin);
  const locale = z.enum(locales).catch('fi').parse(str(form, 'locale')) as Locale;
  // a worker's booking is their own; the owner picks a cleaner or leaves it to the first free one
  const staffId = staff ? staff.staff_id : int(form, 'staff_id') || null;

  const result = await getStore().createBooking({
    locale,
    customerType: str(form, 'company') ? 'business' : 'private',
    name: str(form, 'name'),
    phone,
    email: str(form, 'email'),
    company: str(form, 'company') || undefined,
    yTunnus: str(form, 'y_tunnus') || undefined,
    address: str(form, 'address'),
    postalCode,
    city: str(form, 'city'),
    notes: str(form, 'notes') || undefined,
    startsAt,
    endsAt,
    durationMin: quote.durationMin,
    subtotalCents: quote.subtotalCents,
    travelCents: quote.travelCents,
    minFillCents: quote.minFillCents,
    promoCents,
    promoDetails,
    discountCents: 0,
    totalCents,
    marketingConsent: false,
    items: [
      ...quote.lines.map((line) => ({
        serviceId: line.service.id,
        serviceSlug: line.service.slug,
        name: l10n(line.service.name, locale),
        optionIds: [],
        optionSlugs: [],
        qty: line.qty,
        unitPriceCents: line.unitCents,
        durationMin: line.durationMin,
        veryDirty: false
      })),
      ...(quote.cushions.qty > 0
        ? [
            {
              serviceId: null,
              serviceSlug: CUSHION.slug,
              name: l10n(CUSHION.name, locale),
              optionIds: [],
              optionSlugs: [],
              qty: quote.cushions.qty,
              unitPriceCents: CUSHION.priceCents,
              durationMin: quote.cushions.durationMin,
              veryDirty: false
            }
          ]
        : [])
    ]
  });
  if (!result.ok) fail(back, result.error === 'slot_taken' ? 'Это время уже занято' : 'Не удалось создать бронь');

  // a booking entered by the owner or a worker is confirmed straight away
  const db = staff ? createServiceClient() : (await requireAdmin()).supabase;
  // the slot goes to the first free cleaner: hand it over, or the chosen one would not see it at /staff
  if (staffId && result.booking.staffId !== staffId) {
    const moved = await moveBooking(db, result.booking.id, [staffId], startsAt, endsAt).catch((e) => {
      console.error('[admin] assigning the booking failed', e);
      return 'failed' as const;
    });
    if (moved !== 'ok') {
      await db.from('bookings').delete().eq('id', result.booking.id);
      fail(back, moved === 'failed' ? 'Не удалось создать бронь' : staff ? 'Это время у вас уже занято' : 'У этого мастера это время уже занято');
    }
  }
  await db.from('bookings').update({status: 'confirmed'}).eq('id', result.booking.id);
  if (bool(form, 'send_email') && result.booking.email) {
    await sendBookingEmails({...result.booking, status: 'confirmed'}, settings, 'confirmed', {customerOnly: true}).catch(() => undefined);
  }
  revalidatePath('/admin', 'layout');
  if (staff) redirect(`/staff/bookings#booking-${result.booking.id}`);
  // straight to the new booking on the week board
  redirect(`/admin/bookings?week=${weekStart(date)}#booking-${result.booking.id}`);
}

// ---------- editing a booking ----------

/**
 * Gives a booking a time and the first of these cleaners who is free then. The exclusion constraint has
 * the last word, so two bookings can never end up on the same cleaner at once.
 */
async function moveBooking(
  supabase: ReturnType<typeof createServiceClient> | Awaited<ReturnType<typeof requireAdmin>>['supabase'],
  bookingId: string,
  staffIds: number[],
  startsAt: string,
  endsAt: string
): Promise<'ok' | 'slot_taken'> {
  const {data: staff, error} = await supabase.from('staff').select('id').eq('is_active', true).in('id', staffIds);
  if (error) throw error;
  const ids = staffIds.filter((id) => staff.some((s) => s.id === id));
  for (const staffId of ids) {
    const blocked = await supabase
      .from('blocked_times')
      .select('id')
      .or(`staff_id.is.null,staff_id.eq.${staffId}`)
      .lt('starts_at', endsAt)
      .gt('ends_at', startsAt)
      .limit(1);
    if (blocked.error) throw blocked.error;
    if (blocked.data.length > 0) continue;
    const moved = await supabase.from('bookings').update({starts_at: startsAt, ends_at: endsAt, staff_id: staffId}).eq('id', bookingId);
    if (!moved.error) return 'ok';
    // 23P01: this cleaner already has a booking then — try the next one
    if (moved.error.code !== '23P01') throw moved.error;
  }
  return 'slot_taken';
}

/**
 * The owner corrects a booking: contact details, address, notes and, for a booking that is still ahead
 * of us (pending or confirmed), its time and cleaner. The items and the price stay as they were booked.
 */
export async function updateBooking(form: FormData) {
  const {supabase} = await requireAdmin();
  const id = str(form, 'id');
  const board = bookingsBack(form);
  const back = bookingEditHref(id, board);

  const {data: before} = await supabase.from('bookings').select('*').eq('id', id).maybeSingle();
  if (!before) fail(board, 'Бронь не найдена');

  const name = str(form, 'name').slice(0, 120);
  if (!name) fail(back, 'Укажите имя клиента');
  const phone = normalizePhone(str(form, 'phone'));
  if (!/^\+\d{7,15}$/.test(phone)) fail(back, `Некорректный телефон «${str(form, 'phone')}»: нужен номер вида +358 40 123 4567`);
  const email = str(form, 'email');
  if (email && !z.email().max(160).safeParse(email).success) fail(back, `Некорректный e-mail «${email}»`);
  const address = str(form, 'address');
  const postalCode = str(form, 'postal_code');
  const city = str(form, 'city');
  if (!address || !city) fail(back, 'Укажите адрес и город');
  if (!/^\d{5}$/.test(postalCode)) fail(back, 'Индекс — это 5 цифр');
  const company = str(form, 'company');
  const parking = z.enum(PARKING).safeParse(str(form, 'parking'));

  // the time is posted only when a new one was picked in the calendar
  const date = str(form, 'date');
  const time = str(form, 'time');
  // the cleaner is posted while the booking can still be moved
  const staffId = int(form, 'staff_id') || before.staff_id;
  let startsAt = before.starts_at;
  let endsAt = before.ends_at;
  let moved = false;
  if (date || time || staffId !== before.staff_id) {
    if (before.status !== 'pending' && before.status !== 'confirmed') {
      fail(back, 'Время и мастера можно менять только у брони, которая ждёт подтверждения или подтверждена');
    }
  }
  if (date || time) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time)) fail(back, 'Выберите дату и время в календаре');
    const settings = await getSettings();
    const picked = zonedToUtc(date, parseHm(time), settings.timezone).toISOString();
    if (Date.parse(picked) !== Date.parse(before.starts_at)) {
      startsAt = picked;
      endsAt = busyEnd(picked, before.duration_min, settings.bufferMin);
      moved = true;
    }
  }
  const reassigned = staffId !== before.staff_id;
  if (moved || reassigned) {
    const result = await moveBooking(supabase, id, [staffId], startsAt, endsAt);
    if (result !== 'ok') {
      fail(back, 'У этого мастера это время занято. Выберите другое время или другого мастера — остальные изменения тоже не сохранены.');
    }
  }

  const {data: row, error} = await supabase
    .from('bookings')
    .update({
      name,
      phone,
      email,
      locale: z.enum(locales).catch(before.locale as Locale).parse(str(form, 'locale')),
      customer_type: company ? 'business' : 'private',
      company: company || null,
      y_tunnus: company ? str(form, 'y_tunnus') || null : null,
      address,
      postal_code: postalCode,
      city,
      floor: str(form, 'floor') || null,
      parking: parking.success ? parking.data : null,
      notes: str(form, 'notes') || null
    })
    .eq('id', id)
    .select('*')
    .maybeSingle();
  if (error || !row) fail(back, `${moved || reassigned ? 'Время и мастер сохранены, но остальные изменения не сохранены: ' : ''}${error?.message ?? 'бронь не найдена'}`);

  revalidatePath('/admin', 'layout');
  const settings = await getSettings();
  if (bool(form, 'notify')) {
    if (!row.email) fail(back, 'Изменения сохранены. Письмо не отправлено: у брони нет e-mail клиента.');
    const {data: items} = await supabase.from('booking_items').select('*').eq('booking_id', id).order('id');
    const sent = await sendBookingEmails(bookingFromRows(row, items ?? []), settings, moved ? 'rescheduled' : 'updated', {
      customerOnly: true
    }).catch((e) => {
      console.error('[admin] booking e-mail failed', e);
      return false;
    });
    if (!sent) fail(back, 'Изменения сохранены, но письмо клиенту отправить не удалось. Проверьте настройки почты (SMTP).');
  }
  // back on the board, at the week the booking is in now
  redirect(`/admin/bookings?week=${weekStart(utcToZoned(new Date(row.starts_at), settings.timezone).date)}#booking-${id}`);
}

/** The owner writes to the customer of a booking: their own text, sent from the site's address. */
export async function sendBookingMessageAction(form: FormData) {
  const {supabase} = await requireAdmin();
  const id = str(form, 'id');
  const board = bookingsBack(form);
  const back = `${bookingEditHref(id, board)}#message`;
  const text = str(form, 'message');
  if (!text) fail(back, 'Напишите текст письма');
  if (text.length > 5000) fail(back, 'Слишком длинное письмо: не больше 5000 знаков');

  const [{data: row}, {data: items}, settings] = await Promise.all([
    supabase.from('bookings').select('*').eq('id', id).maybeSingle(),
    supabase.from('booking_items').select('*').eq('booking_id', id).order('id'),
    getSettings()
  ]);
  if (!row) fail(board, 'Бронь не найдена');
  if (!row.email) fail(back, 'У брони нет e-mail клиента: сначала добавьте его и сохраните');

  const sent = await sendBookingMessage(bookingFromRows(row, items ?? []), settings, {
    subject: str(form, 'subject').slice(0, 150) || undefined,
    text
  }).catch((e) => {
    console.error('[admin] booking message failed', e);
    return false;
  });
  if (!sent) fail(back, 'Письмо отправить не удалось. Проверьте настройки почты (SMTP).');
  redirect(`${bookingEditHref(id, board)}&sent=1#message`);
}

// ---------- blocked times ----------

export async function addBlockedTime(form: FormData) {
  const {supabase} = await requireAdmin();
  const settings = await getSettings();
  const from = str(form, 'from_date');
  const to = str(form, 'to_date') || from;
  if (!from) fail('/admin/blocked', 'Укажите дату');
  const startsAt = zonedToUtc(from, parseHm(str(form, 'from_time') || '00:00'), settings.timezone);
  // an empty end time blocks until the end of the last day
  const endTime = str(form, 'to_time');
  const endsAt = zonedToUtc(to, endTime ? parseHm(endTime) : 24 * 60, settings.timezone);
  if (endsAt <= startsAt) fail('/admin/blocked', 'Конец должен быть позже начала');
  const staffId = int(form, 'staff_id');
  const {error} = await supabase.from('blocked_times').insert({
    staff_id: staffId || null,
    starts_at: startsAt.toISOString(),
    ends_at: endsAt.toISOString(),
    reason: str(form, 'reason') || null
  });
  if (error) fail('/admin/blocked', error.message);
  revalidatePath('/admin/blocked');
}

export async function deleteBlockedTime(form: FormData) {
  const {supabase} = await requireAdmin();
  await supabase.from('blocked_times').delete().eq('id', str(form, 'id'));
  revalidatePath('/admin/blocked');
}

const minuteOfDay = z.number().int().min(0).max(24 * 60);
const dayBlockInput = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  range: z.union([z.literal('all'), z.object({from: minuteOfDay, to: minuteOfDay}).refine((slot) => slot.from < slot.to)]),
  blocked: z.boolean()
});

/**
 * One click in the calendar: closes or opens a whole day or one two-hour slot of it.
 * Called from a client component, so a problem comes back as text instead of a redirect.
 */
export async function setDayBlocked(input: {date: string; range: DayRange; blocked: boolean}): Promise<{error?: string}> {
  const {supabase} = await requireAdmin();
  const parsed = dayBlockInput.safeParse(input);
  if (!parsed.success) return {error: 'Некорректная дата'};
  const {date, range, blocked} = parsed.data;
  const settings = await getSettings();
  const interval = dayRangeInterval(date, range, settings.timezone);

  // everything that overlaps the interval or touches its edge
  const {data, error} = await supabase
    .from('blocked_times')
    .select('*')
    .lte('starts_at', new Date(interval.end).toISOString())
    .gte('ends_at', new Date(interval.start).toISOString());
  if (error) return {error: error.message};

  const blocks = data.map(blockFromRow);
  const plan = blocked ? planClose(blocks, interval) : planOpen(blocks, interval);
  if (plan.insert.length > 0) {
    const added = await supabase.from('blocked_times').insert(
      plan.insert.map((b) => ({
        staff_id: b.staffId,
        starts_at: new Date(b.start).toISOString(),
        ends_at: new Date(b.end).toISOString(),
        reason: b.reason
      }))
    );
    if (added.error) return {error: added.error.message};
  }
  if (plan.deleteIds.length > 0) {
    const removed = await supabase.from('blocked_times').delete().in('id', plan.deleteIds);
    if (removed.error) return {error: removed.error.message};
  }
  revalidatePath('/admin/blocked');
  return {};
}

// ---------- catalog ----------

export async function updateCategory(form: FormData) {
  const {supabase} = await requireAdmin();
  const {error} = await supabase
    .from('service_categories')
    .update({name: trilingual(form, 'name'), is_active: bool(form, 'is_active'), sort: int(form, 'sort')})
    .eq('id', int(form, 'id'));
  if (error) fail('/admin/services', error.message);
  refresh('catalog');
  revalidatePath('/admin/services');
}

export async function updateService(form: FormData) {
  const {supabase} = await requireAdmin();
  const priceCents = money(form, 'price', '/admin/services');
  const {error} = await supabase
    .from('services')
    .update({
      name: trilingual(form, 'name'),
      description: trilingual(form, 'description'),
      price_cents: priceCents,
      price_from: bool(form, 'price_from'),
      duration_min: int(form, 'duration_min'),
      is_small: priceCents <= 5000,
      is_active: bool(form, 'is_active'),
      sort: int(form, 'sort')
    })
    .eq('id', int(form, 'id'));
  if (error) fail('/admin/services', error.message);
  refresh('catalog');
  revalidatePath('/admin/services');
}

const UNITS = ['item', 'piece', 'm2'] as const;

export async function createService(form: FormData) {
  const {supabase} = await requireAdmin();
  const back = '/admin/services';
  const name = trilingual(form, 'name');
  if (!name.fi) fail(back, 'Укажите название на финском: оно показывается и там, где нет перевода');
  const priceCents = money(form, 'price', back);
  const durationMin = int(form, 'duration_min');
  if (durationMin <= 0) fail(back, 'Укажите длительность работы в минутах: по ней считается свободное время в записи');
  const categoryId = int(form, 'category_id');

  const existing = await supabase.from('services').select('slug, sort, category_id');
  if (existing.error) fail(back, existing.error.message);
  const {data: row, error} = await supabase
    .from('services')
    .insert({
      category_id: categoryId,
      slug: uniqueSlug(slugify(name.fi) || 'service', existing.data.map((s) => s.slug)),
      name,
      description: trilingual(form, 'description'),
      price_cents: priceCents,
      price_from: bool(form, 'price_from'),
      unit: z.enum(UNITS).catch('item').parse(str(form, 'unit')),
      duration_min: durationMin,
      is_small: priceCents <= 5000,
      is_active: bool(form, 'is_active'),
      // new services go to the end of their category
      sort: Math.max(0, ...existing.data.filter((s) => s.category_id === categoryId).map((s) => s.sort)) + 10
    })
    .select('id')
    .single();
  if (error) fail(back, error.message);
  refresh('catalog');
  revalidatePath(back);
  redirect(`${back}?added=${row.id}#service-${row.id}`);
}

export async function updateOption(form: FormData) {
  const {supabase} = await requireAdmin();
  const {error} = await supabase
    .from('service_options')
    .update({price_cents: money(form, 'price', '/admin/services'), duration_min: int(form, 'duration_min')})
    .eq('id', int(form, 'id'));
  if (error) fail('/admin/services', error.message);
  refresh('catalog');
  revalidatePath('/admin/services');
}

// ---------- gallery ----------

export async function addGalleryItem(input: {
  beforeUrl: string;
  afterUrl: string;
  caption: {fi: string; ru: string; en: string};
  serviceSlug: string;
  isFeatured: boolean;
}) {
  const {supabase} = await requireAdmin();
  const parsed = z
    .object({
      beforeUrl: z.string().min(1).max(600),
      afterUrl: z.string().min(1).max(600),
      caption: z.object({fi: z.string().min(1).max(80), ru: z.string().max(80), en: z.string().max(80)}),
      serviceSlug: z.string().min(1).max(40),
      isFeatured: z.boolean()
    })
    .safeParse(input);
  if (!parsed.success) return {ok: false as const, error: 'Заполните подпись и загрузите оба фото'};
  const {data: last} = await supabase.from('gallery_items').select('sort').order('sort', {ascending: false}).limit(1).maybeSingle();
  const {error} = await supabase.from('gallery_items').insert({
    before_url: parsed.data.beforeUrl,
    after_url: parsed.data.afterUrl,
    caption: parsed.data.caption,
    service_slug: parsed.data.serviceSlug,
    is_featured: parsed.data.isFeatured,
    sort: (last?.sort ?? 0) + 10
  });
  if (error) return {ok: false as const, error: error.message};
  refresh('gallery');
  revalidatePath('/admin/gallery');
  return {ok: true as const};
}

export async function updateGalleryItem(form: FormData) {
  const {supabase} = await requireAdmin();
  const {error} = await supabase
    .from('gallery_items')
    .update({
      caption: trilingual(form, 'caption'),
      service_slug: str(form, 'service_slug'),
      sort: int(form, 'sort'),
      is_featured: bool(form, 'is_featured')
    })
    .eq('id', str(form, 'id'));
  if (error) fail('/admin/gallery', error.message);
  refresh('gallery');
  revalidatePath('/admin/gallery');
}

const GALLERY_MARKER = '/storage/v1/object/public/gallery/';
/** Object path of an uploaded gallery photo; null for the seed placeholders in /public. */
const galleryPath = (url: string | null | undefined) =>
  url?.includes(GALLERY_MARKER) ? url.slice(url.indexOf(GALLERY_MARKER) + GALLERY_MARKER.length) : null;

/** Puts a freshly uploaded photo in place of the "before" or the "after" one and removes the old file. */
export async function replaceGalleryPhoto(input: {id: string; kind: 'before' | 'after'; url: string}) {
  const {supabase} = await requireAdmin();
  const parsed = z
    .object({id: z.uuid(), kind: z.enum(['before', 'after']), url: z.string().min(1).max(600)})
    .safeParse(input);
  if (!parsed.success || !galleryPath(parsed.data.url)) return {ok: false as const, error: 'Не удалось сохранить фото'};
  const {id, kind, url} = parsed.data;

  const {data: row} = await supabase.from('gallery_items').select('before_url, after_url').eq('id', id).maybeSingle();
  if (!row) return {ok: false as const, error: 'Пара не найдена'};
  const {error} = await supabase
    .from('gallery_items')
    .update(kind === 'before' ? {before_url: url} : {after_url: url})
    .eq('id', id);
  if (error) return {ok: false as const, error: error.message};

  const oldPath = galleryPath(kind === 'before' ? row.before_url : row.after_url);
  if (oldPath) await supabase.storage.from('gallery').remove([oldPath]);
  refresh('gallery');
  revalidatePath('/admin/gallery');
  return {ok: true as const};
}

export async function deleteGalleryItem(form: FormData) {
  const {supabase} = await requireAdmin();
  const {data: row} = await supabase.from('gallery_items').delete().eq('id', str(form, 'id')).select('*').maybeSingle();
  // also remove the uploaded files (seed placeholders in /public are left alone)
  const paths = [galleryPath(row?.before_url), galleryPath(row?.after_url)].filter((path): path is string => path !== null);
  if (paths.length > 0) await supabase.storage.from('gallery').remove(paths);
  refresh('gallery');
  revalidatePath('/admin/gallery');
}

// ---------- inbound requests ----------

const REQUEST_TABLES = ['quote_requests', 'contact_messages', 'data_deletion_requests', 'cleaning_requests'] as const;

export async function setRequestStatus(form: FormData) {
  const {supabase} = await requireAdmin();
  const table = z.enum(REQUEST_TABLES).parse(str(form, 'table'));
  // only the cleaning requests say how the call ended; the other tables keep the three basic statuses
  const status = (table === 'cleaning_requests' ? z.enum(CLEANING_REQUEST_STATUSES) : z.enum(['new', 'in_progress', 'done'])).parse(str(form, 'status'));
  await supabase.from(table).update({status}).eq('id', str(form, 'id'));
  revalidatePath('/admin', 'layout');
}

// ---------- gift cards ----------

const giftMail: Record<Locale, {subject: string; title: string; body: string}> = {
  fi: {
    subject: 'Lahjakorttisi — Puro',
    title: 'Lahjakorttisi on valmis',
    body: 'Kiitos tilauksesta! Lahjakortti on liitteenä PDF-tiedostona. Saaja syöttää koodin varauksen yhteydessä.'
  },
  ru: {
    subject: 'Ваш подарочный сертификат — Puro',
    title: 'Подарочный сертификат готов',
    body: 'Спасибо за заказ! Сертификат — во вложении в формате PDF. Получатель вводит код при онлайн-записи.'
  },
  en: {
    subject: 'Your gift card — Puro',
    title: 'Your gift card is ready',
    body: 'Thank you for your order! The gift card is attached as a PDF. The recipient enters the code when booking online.'
  }
};

/** requested → paid: assigns the code and validity, renders the PDF and e-mails it to the buyer. */
export async function markGiftCardPaid(form: FormData) {
  const {supabase} = await requireAdmin();
  const id = str(form, 'id');
  const {data: card} = await supabase.from('gift_cards').select('*').eq('id', id).maybeSingle();
  if (!card) fail('/admin/gift-cards', 'Сертификат не найден');

  // 64 random bits: not guessable even without the rate limit
  const code = card.code ?? `PURO-${randomBytes(8).toString('hex').toUpperCase().match(/.{4}/g)!.join('-')}`;
  const validUntil = new Date();
  validUntil.setMonth(validUntil.getMonth() + GIFT_VALID_MONTHS);
  const validIso = validUntil.toISOString().slice(0, 10);
  const {error} = await supabase
    .from('gift_cards')
    .update({status: 'paid', code, valid_until: validIso, balance_cents: card.amount_cents})
    .eq('id', id);
  if (error) fail('/admin/gift-cards', error.message);

  const locale = (locales as readonly string[]).includes(card.locale) ? (card.locale as Locale) : 'fi';
  const [catalog, settings] = await Promise.all([getCatalog(), getSettings()]);
  const service = catalog.services.find((s) => s.id === card.service_id);
  const value = card.amount_cents ? formatEur(card.amount_cents, locale) : service ? l10n(service.name, locale) : '';
  const pdf = await buildGiftCardPdf({
    code,
    value,
    validUntil: new Intl.DateTimeFormat(locale === 'en' ? 'en-GB' : `${locale}-FI`, {dateStyle: 'long'}).format(validUntil),
    recipientName: card.recipient_name,
    message: card.message,
    locale,
    siteUrl: localizedUrl('/varaa-aika', locale)
  });
  const mail = giftMail[locale];
  const sent = await sendMail({
    to: card.buyer_email,
    subject: mail.subject,
    replyTo: settings.email,
    html: emailLayout({
      title: esc(mail.title),
      body: `<p style="line-height:1.6">${esc(mail.body)}</p><p style="font-size:18px"><b>${esc(code)}</b> · ${esc(value)}</p>`,
      footer: `${esc(settings.legalName)} · ${esc(settings.phone)} · ${esc(settings.email)}`
    }),
    attachments: [{filename: `puro-lahjakortti-${code}.pdf`, content: pdf}]
  });
  revalidatePath('/admin/gift-cards');
  if (!sent) fail('/admin/gift-cards', `Код ${code} присвоен, но письмо не отправлено (проверьте настройки SMTP). PDF можно скачать из списка.`);
}

export async function setGiftCardStatus(form: FormData) {
  const {supabase} = await requireAdmin();
  const status = z.enum(['requested', 'paid', 'redeemed', 'expired']).parse(str(form, 'status')) as Enums<'gift_card_status'>;
  await supabase.from('gift_cards').update({status}).eq('id', str(form, 'id'));
  revalidatePath('/admin/gift-cards');
}

// ---------- reviews ----------

export async function saveReview(form: FormData) {
  const {supabase} = await requireAdmin();
  const row = {
    author: str(form, 'author'),
    rating: Math.min(5, Math.max(1, int(form, 'rating'))),
    text: str(form, 'text'),
    locale: z.enum(locales).catch('fi').parse(str(form, 'locale')),
    source: z.enum(['google', 'site']).catch('site').parse(str(form, 'source')),
    date: str(form, 'date') || new Date().toISOString().slice(0, 10),
    is_published: bool(form, 'is_published')
  };
  if (!row.author || !row.text) fail('/admin/reviews', 'Укажите автора и текст');
  const id = str(form, 'id');
  const {error} = id ? await supabase.from('reviews').update(row).eq('id', id) : await supabase.from('reviews').insert(row);
  if (error) fail('/admin/reviews', error.message);
  refresh('reviews');
  revalidatePath('/admin/reviews');
}

export async function deleteReview(form: FormData) {
  const {supabase} = await requireAdmin();
  await supabase.from('reviews').delete().eq('id', str(form, 'id'));
  refresh('reviews');
  revalidatePath('/admin/reviews');
}

// ---------- settings & staff ----------

export async function saveSettings(form: FormData) {
  const {supabase} = await requireAdmin();
  const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
  // "35=0" per line: up to 35 km → 0 €
  const zones = str(form, 'travel_zones')
    .split(/\r?\n/)
    .filter((line) => line.trim() !== '')
    .map((line) => {
      const [km, eur] = line.split('=').map((part) => part.trim());
      return {maxKm: Number((km ?? '').replace(',', '.')), feeCents: parseEuro(eur ?? '')};
    })
    .filter((zone): zone is {maxKm: number; feeCents: number} => zone.maxKm > 0 && zone.feeCents !== null)
    .sort((a, b) => a.maxKm - b.maxKm);

  const values: Partial<Settings> = {
    companyName: str(form, 'company_name'),
    legalName: str(form, 'legal_name'),
    phone: str(form, 'phone'),
    whatsapp: str(form, 'whatsapp').replace(/\D/g, ''),
    email: str(form, 'email'),
    yTunnus: str(form, 'y_tunnus'),
    address: {street: str(form, 'street'), postalCode: str(form, 'postal_code'), city: str(form, 'city')},
    social: {facebook: str(form, 'facebook'), instagram: str(form, 'instagram'), googleReviews: str(form, 'google_reviews')},
    baseLat: Number(str(form, 'base_lat').replace(',', '.')),
    baseLng: Number(str(form, 'base_lng').replace(',', '.')),
    roadFactor: Number(str(form, 'road_factor').replace(',', '.')),
    minOrderCents: money(form, 'min_order', '/admin/settings'),
    openFrom: str(form, 'open_from'),
    openTo: str(form, 'open_to'),
    slotStep: int(form, 'slot_step'),
    leadTimeHours: int(form, 'lead_time_hours'),
    bufferMin: int(form, 'buffer_min'),
    bookingHorizonDays: int(form, 'booking_horizon_days'),
    travelZones: zones,
    promotions: {
      firstOrderPct: int(form, 'promo_first_pct'),
      repeatOrderPct: int(form, 'promo_repeat_pct'),
      multiItemPct: int(form, 'promo_multi_pct'),
      multiItemMin: int(form, 'promo_multi_min'),
      bundleChairsCount: int(form, 'bundle_chairs_count'),
      bundleChairsExtraCents: money(form, 'bundle_chairs_extra', '/admin/settings'),
      bundleMattressSingleExtraCents: money(form, 'bundle_single_extra', '/admin/settings'),
      bundleMattressDoubleExtraCents: money(form, 'bundle_double_extra', '/admin/settings'),
      stackBundlesWithPercent: bool(form, 'promo_stack')
    },
    showDeduction: bool(form, 'show_deduction'),
    vatRegistered: bool(form, 'vat_registered')
  };

  const valid =
    time.safeParse(values.openFrom).success &&
    time.safeParse(values.openTo).success &&
    values.openFrom! < values.openTo! &&
    [5, 10, 15, 20, 30, 60].includes(values.slotStep!) &&
    Number.isFinite(values.baseLat) &&
    Number.isFinite(values.baseLng) &&
    values.roadFactor! >= 1 &&
    values.roadFactor! <= 3 &&
    zones.length > 0 &&
    zones.length === str(form, 'travel_zones').split(/\r?\n/).filter((line) => line.trim() !== '').length &&
    values.bookingHorizonDays! >= 1 &&
    values.bookingHorizonDays! <= 365 &&
    [values.promotions!.firstOrderPct, values.promotions!.repeatOrderPct, values.promotions!.multiItemPct].every(
      (pct) => pct >= 0 && pct <= 50
    ) &&
    values.promotions!.multiItemMin >= 2 &&
    values.promotions!.bundleChairsCount >= 1;
  if (!valid) fail('/admin/settings', 'Проверьте часы работы, шаг слотов, координаты, зоны и скидки (0–50 %)');

  const rows = (Object.keys(values) as (keyof Settings)[]).map((prop) => ({
    key: settingKey(prop),
    value: values[prop] as Json,
    updated_at: new Date().toISOString()
  }));
  const {error} = await supabase.from('settings').upsert(rows);
  if (error) fail('/admin/settings', error.message);
  refresh('settings');
  revalidatePath('/admin/settings');
  redirect('/admin/settings?saved=1');
}

export async function saveStaff(form: FormData) {
  const {supabase} = await requireAdmin();
  const id = int(form, 'id');
  const row = {name: str(form, 'name'), is_active: bool(form, 'is_active')};
  if (!row.name) fail('/admin/settings', 'Укажите имя мастера');
  const {error} = id ? await supabase.from('staff').update(row).eq('id', id) : await supabase.from('staff').insert(row);
  if (error) fail('/admin/settings', error.message);
  revalidatePath('/admin/settings');
}

async function signedUrls(bucket: string, paths: string[]) {
  await requireAdmin();
  if (paths.length === 0) return [];
  const {data} = await createServiceClient().storage.from(bucket).createSignedUrls(paths, 600);
  return (data ?? []).map((item) => item.signedUrl).filter((url): url is string => Boolean(url));
}

/** Signed URLs for the private B2B photos (valid for 10 minutes). */
export async function quotePhotoUrls(paths: string[]) {
  return signedUrls('quote-photos', paths);
}

/** Signed URLs for the photos a customer attached to a booking (valid for 10 minutes). */
export async function bookingPhotoUrls(paths: string[]) {
  return signedUrls('booking-photos', paths);
}

export async function signOut() {
  const {supabase} = await requireAdmin();
  await supabase.auth.signOut();
  redirect('/admin/login');
}
