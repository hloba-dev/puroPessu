'use server';

import {revalidatePath} from 'next/cache';
import {redirect} from 'next/navigation';
import {requireAdmin} from '@/lib/admin/auth';
import {getSettings} from '@/lib/data/public';
import {MAX_MANUAL_HOURS, fromLocalInput, manualShiftTimes, parseHours} from '@/lib/staff/hours';
import {utcToZoned} from '@/lib/booking/tz';
import {MIN_PASSWORD, isValidLogin, normalizeLogin, staffEmail} from '@/lib/staff/login';
import {createServiceClient, hasServiceRole} from '@/lib/supabase/service';

/** Worker accounts and their hours, managed by the owner. Workers' own actions live in `src/app/staff/actions.ts`. */

const PAGE = '/admin/staff';
const str = (form: FormData, key: string) => String(form.get(key) ?? '').trim();
const bool = (form: FormData, key: string) => form.get(key) === 'on' || form.get(key) === 'true';

/** Back to the page with the message; `open` keeps that worker's sections unfolded. */
function fail(message: string, open?: string): never {
  const query = new URLSearchParams({error: message, ...(open ? {open} : {})});
  redirect(`${PAGE}?${query}${open ? `#w-${open}` : ''}`);
}

function service() {
  if (!hasServiceRole) fail('На сервере не задан SUPABASE_SECRET_KEY: без него аккаунты создавать нельзя.');
  return createServiceClient();
}

/** What an account may do, as ticked in the form. Bookings belong to a cleaner, so without one there is nothing to show. */
function access(form: FormData) {
  const staffId = Number(str(form, 'staff_id')) || null;
  const view = bool(form, 'can_view_bookings') && staffId !== null;
  return {
    staff_id: staffId,
    can_view_bookings: view,
    can_create_bookings: view && bool(form, 'can_create_bookings'),
    can_set_status: view && bool(form, 'can_set_status')
  };
}

export async function createStaffAccount(form: FormData) {
  const {supabase} = await requireAdmin();
  const name = str(form, 'name');
  const login = normalizeLogin(str(form, 'login'));
  const password = String(form.get('password') ?? '');
  if (!name) fail('Укажите имя работника');
  if (!isValidLogin(login)) fail('Логин: 3–30 символов, латинские буквы, цифры, точка, дефис или подчёркивание');
  if (password.length < MIN_PASSWORD) fail(`Пароль должен быть не короче ${MIN_PASSWORD} символов`);
  if (bool(form, 'can_view_bookings') && !str(form, 'staff_id')) fail('Чтобы работник видел брони, выберите мастера, чьи брони ему показывать');

  const admin = service().auth.admin;
  const {data, error} = await admin.createUser({
    email: staffEmail(login),
    password,
    // nothing is mailed to a worker login: the address is confirmed straight away
    email_confirm: true,
    user_metadata: {name, role: 'staff'}
  });
  if (error || !data.user) {
    const taken = error?.code === 'email_exists' || /already/i.test(error?.message ?? '');
    fail(taken ? `Логин «${login}» уже занят` : `Не удалось создать аккаунт: ${error?.message ?? 'неизвестная ошибка'}`);
  }

  const {error: rowError} = await supabase.from('staff_accounts').insert({user_id: data.user.id, login, name, ...access(form)});
  if (rowError) {
    // no half-made accounts: a login without its row could sign in but would have no access anyway
    await admin.deleteUser(data.user.id);
    fail(rowError.code === '23505' ? `Логин «${login}» уже занят` : rowError.message);
  }
  revalidatePath(PAGE);
  redirect(`${PAGE}?created=${encodeURIComponent(login)}#w-${data.user.id}`);
}

export async function updateStaffAccount(form: FormData) {
  const {supabase} = await requireAdmin();
  const userId = str(form, 'user_id');
  const name = str(form, 'name');
  if (!name) fail('Укажите имя работника', userId);
  if (bool(form, 'can_view_bookings') && !str(form, 'staff_id')) {
    fail('Чтобы работник видел брони, выберите мастера, чьи брони ему показывать', userId);
  }
  const {error} = await supabase
    .from('staff_accounts')
    .update({name, is_active: bool(form, 'is_active'), ...access(form)})
    .eq('user_id', userId);
  if (error) fail(error.message, userId);
  revalidatePath(PAGE);
}

export async function setStaffPassword(form: FormData) {
  const {supabase} = await requireAdmin();
  const userId = str(form, 'user_id');
  const password = String(form.get('password') ?? '');
  if (password.length < MIN_PASSWORD) fail(`Пароль должен быть не короче ${MIN_PASSWORD} символов`, userId);
  // only worker logins: this form must never be able to change the password of another kind of user
  const {data: account} = await supabase.from('staff_accounts').select('user_id, login').eq('user_id', userId).maybeSingle();
  if (!account) fail('Аккаунт не найден');
  const {error} = await service().auth.admin.updateUserById(account.user_id, {password});
  if (error) fail(`Не удалось сменить пароль: ${error.message}`, userId);
  redirect(`${PAGE}?password=${encodeURIComponent(account.login)}&open=${userId}#w-${userId}`);
}

export async function deleteStaffAccount(form: FormData) {
  const {supabase} = await requireAdmin();
  const userId = str(form, 'user_id');
  const {data: account} = await supabase.from('staff_accounts').select('user_id, login').eq('user_id', userId).maybeSingle();
  if (!account) fail('Аккаунт не найден');
  // the account row and all its shifts go with the login (on delete cascade)
  const {error} = await service().auth.admin.deleteUser(account.user_id);
  if (error) fail(`Не удалось удалить аккаунт: ${error.message}`, userId);
  revalidatePath(PAGE);
  redirect(`${PAGE}?deleted=${encodeURIComponent(account.login)}`);
}

/** "Обнулить": every finished shift that is not paid yet gets the same payout time. A running shift stays. */
export async function payOutShifts(form: FormData) {
  const {supabase} = await requireAdmin();
  const userId = str(form, 'user_id');
  const {error} = await supabase
    .from('work_shifts')
    .update({paid_at: new Date().toISOString()})
    .eq('user_id', userId)
    .is('paid_at', null)
    .not('ended_at', 'is', null);
  if (error) fail(error.message, userId);
  revalidatePath(PAGE);
}

/** Takes the last payout back: its shifts count as "to pay" again (a reset pressed by mistake). */
export async function undoPayout(form: FormData) {
  const {supabase} = await requireAdmin();
  const userId = str(form, 'user_id');
  const paidAt = str(form, 'paid_at');
  if (Number.isNaN(Date.parse(paidAt))) fail('Выплата не найдена', userId);
  const {error} = await supabase.from('work_shifts').update({paid_at: null}).eq('user_id', userId).eq('paid_at', paidAt);
  if (error) fail(error.message, userId);
  revalidatePath(PAGE);
}

const shiftError = (code: string | undefined, message: string) =>
  code === '23505'
    ? 'У работника уже есть незакрытая смена: сначала закройте её'
    : code === '23514'
      ? 'Конец смены не может быть раньше начала'
      : message;

/** Adds a shift by hand or corrects one (a forgotten "Закончил", a wrong tap). Times are Helsinki wall-clock. */
export async function saveShift(form: FormData) {
  const {supabase} = await requireAdmin();
  const userId = str(form, 'user_id');
  const id = str(form, 'id');
  const {timezone} = await getSettings();
  const startedAt = fromLocalInput(str(form, 'started'), timezone);
  const endedRaw = str(form, 'ended');
  const endedAt = endedRaw ? fromLocalInput(endedRaw, timezone) : null;
  if (!startedAt || (endedRaw && !endedAt)) fail('Укажите дату и время смены', userId);
  // a new shift is always a finished one: a running shift is started by the worker
  if (!id && !endedAt) fail('Укажите, когда смена закончилась', userId);
  if (endedAt && Date.parse(endedAt) < Date.parse(startedAt)) fail('Конец смены не может быть раньше начала', userId);
  if (Date.parse(endedAt ?? startedAt) > Date.now() + 60_000) fail('Смена не может быть в будущем', userId);

  const {error} = id
    ? await supabase.from('work_shifts').update({started_at: startedAt, ended_at: endedAt}).eq('id', id).eq('user_id', userId).is('paid_at', null)
    : await supabase.from('work_shifts').insert({user_id: userId, started_at: startedAt, ended_at: endedAt});
  if (error) fail(shiftError(error.code, error.message), userId);
  revalidatePath(PAGE);
}

/** "Добавить 3 часа": hours without a from–to, for a day (today when none is given), with an optional note. */
export async function addHours(form: FormData) {
  const {supabase} = await requireAdmin();
  const userId = str(form, 'user_id');
  const minutes = parseHours(str(form, 'hours'));
  if (!minutes) fail(`Укажите часы числом, например 3 или 1,5 (не больше ${MAX_MANUAL_HOURS})`, userId);
  const {timezone} = await getSettings();
  const now = Date.now();
  const times = manualShiftTimes(minutes, str(form, 'date') || utcToZoned(new Date(now), timezone).date, now, timezone);
  if (!times) fail('Дата не может быть в будущем', userId);
  const {error} = await supabase
    .from('work_shifts')
    .insert({user_id: userId, started_at: times.startedAt, ended_at: times.endedAt, is_manual: true, note: str(form, 'note').slice(0, 200) || null});
  if (error) {
    fail(
      error.code === '42703' || error.code === 'PGRST204'
        ? 'В базе ещё нет колонок для ручных часов. Выполните в Supabase → SQL Editor файл supabase/migrations/20261214000001_cleaning_bookings.sql.'
        : error.message,
      userId
    );
  }
  revalidatePath(PAGE);
  redirect(`${PAGE}?open=${userId}#w-${userId}`);
}

export async function deleteShift(form: FormData) {
  const {supabase} = await requireAdmin();
  const userId = str(form, 'user_id');
  const {error} = await supabase.from('work_shifts').delete().eq('id', str(form, 'id')).eq('user_id', userId).is('paid_at', null);
  if (error) fail(error.message, userId);
  revalidatePath(PAGE);
}
