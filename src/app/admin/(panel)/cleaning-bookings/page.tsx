import Link from 'next/link';
import {assignCleaningBooking, deleteCleaningBooking, setCleaningBookingStatus} from '@/app/admin/cleaning-actions';
import {requireAdmin} from '@/lib/admin/auth';
import {utcToZoned, zonedToUtc} from '@/lib/booking/tz';
import {
  CLEANING_BOOKINGS_MIGRATION,
  CLEANING_BOOKING_STATUSES,
  CLEANING_TYPE_RU,
  cleaningTimes,
  fmtCleaningDay,
  groupByDay,
  isMissingTable
} from '@/lib/cleaning/bookings';
import {getSettings} from '@/lib/data/public';
import {waLink} from '@/lib/site';
import {fmtWorked} from '@/lib/staff/hours';
import {SubmitButton} from '@/components/admin/SubmitButton';
import {AdminPage, StatusBadge, StatusForm, adminBtn, adminBtnDanger, adminBtnPrimary, adminInput, eur} from '@/components/admin/ui';

export const metadata = {title: 'Уборка: брони'};

// the look of `.glass`, spelled out in utilities (see components/admin/bookings.tsx)
const card = 'rounded-[20px] border border-hairline bg-surface p-4 sm:p-5';

/** Home cleaning bookings: made here by hand and given to a worker. Separate from the upholstery bookings. */
export default async function AdminCleaningBookingsPage({searchParams}: PageProps<'/admin/cleaning-bookings'>) {
  const {supabase} = await requireAdmin();
  const [params, settings] = await Promise.all([searchParams, getSettings()]);
  const past = params.past === '1';
  const tz = settings.timezone;
  const today = utcToZoned(new Date(), tz).date;
  const todayStart = zonedToUtc(today, 0, tz).toISOString();

  let query = supabase.from('cleaning_bookings').select('*');
  query = past ? query.lt('starts_at', todayStart).order('starts_at', {ascending: false}) : query.gte('starts_at', todayStart).order('starts_at');
  const [{data, error}, workers] = await Promise.all([query.limit(200), supabase.from('staff_accounts').select('user_id, name, is_active').order('created_at')]);

  const bookings = data ?? [];
  const workerName = new Map((workers.data ?? []).map((w) => [w.user_id, w.name]));
  const pageError = isMissingTable(error)
    ? `В базе ещё нет таблицы броней уборки. Выполните в Supabase → SQL Editor файл ${CLEANING_BOOKINGS_MIGRATION}.`
    : error?.message;

  return (
    <AdminPage
      title={past ? 'Брони уборки · прошедшие' : 'Брони уборки'}
      error={pageError}
      notice={params.saved === '1' ? 'Бронь сохранена.' : undefined}
      actions={
        <>
          <Link href={past ? '/admin/cleaning-bookings' : '/admin/cleaning-bookings?past=1'} className={adminBtn}>
            {past ? '← Предстоящие' : 'Прошедшие'}
          </Link>
          <Link href="/admin/cleaning-bookings/new" className={adminBtnPrimary}>
            + Новая бронь уборки
          </Link>
        </>
      }
    >
      <p className="mb-6 max-w-3xl text-muted">
        Эти брони вы создаёте сами после разговора с клиентом. С бронями химчистки они не связаны: не занимают её календарь и не
        отправляют писем клиенту. Назначенный работник видит бронь у себя на вкладке «Уборка».
      </p>
      {bookings.length === 0 && !pageError && <p className="text-muted">{past ? 'Прошедших броней нет.' : 'Предстоящих броней нет.'}</p>}

      <div className="space-y-6">
        {groupByDay(bookings, tz).map(([date, list]) => (
          <section key={date} aria-labelledby={`day-${date}`}>
            <h2 id={`day-${date}`} className="border-b border-hairline pb-2 text-lg font-semibold first-letter:uppercase">
              <span className={date === today ? 'text-teal-2' : ''}>
                {fmtCleaningDay(date)}
                {date === today && ' · сегодня'}
              </span>
            </h2>
            <ul className="mt-3 space-y-3">
              {list.map((b) => (
                <li key={b.id} className={`${card} ${b.status === 'cancelled' || b.status === 'not_done' ? 'opacity-70' : ''}`}>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <p>
                      <span className="text-lg font-bold tabular-nums">{cleaningTimes(b, tz).range}</span>
                      <span className="ml-2 text-muted">· {fmtWorked(b.duration_min)}</span>
                      <span className="block font-semibold">{b.customer_name}</span>
                    </p>
                    <StatusBadge status={b.status} />
                  </div>
                  <dl className="mt-3 grid gap-x-6 gap-y-1 sm:grid-cols-2">
                    <div>
                      <dt className="inline text-muted">Тип: </dt>
                      <dd className="inline">
                        {CLEANING_TYPE_RU[b.cleaning_type] ?? b.cleaning_type}
                        {b.area_m2 ? `, ${b.area_m2} м²` : ''}
                      </dd>
                    </div>
                    <div>
                      <dt className="inline text-muted">Адрес: </dt>
                      <dd className="inline">
                        {b.address ? (
                          <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(b.address)}`} className="link" target="_blank" rel="noopener">
                            {b.address}
                          </a>
                        ) : (
                          'не указан'
                        )}
                      </dd>
                    </div>
                    <div>
                      <dt className="inline text-muted">Цена: </dt>
                      <dd className="inline">{b.price_cents === null ? 'не указана' : eur(b.price_cents)}</dd>
                    </div>
                    <div>
                      <dt className="inline text-muted">Работник: </dt>
                      <dd className={`inline ${b.assigned_to ? '' : 'font-semibold text-warn'}`}>
                        {b.assigned_to ? (workerName.get(b.assigned_to) ?? 'удалённый аккаунт') : 'не назначен'}
                      </dd>
                    </div>
                  </dl>
                  {b.notes && <p className="mt-3 whitespace-pre-line">{b.notes}</p>}

                  <div className="mt-4 flex flex-wrap items-center gap-2">
                    <a href={`tel:${b.phone}`} className={adminBtn}>
                      {b.phone}
                    </a>
                    <a href={waLink(b.phone)} className={adminBtn} target="_blank" rel="noopener">
                      WhatsApp
                    </a>
                    <form action={assignCleaningBooking} className="flex items-center gap-2">
                      <input type="hidden" name="id" value={b.id} />
                      <select name="assigned_to" defaultValue={b.assigned_to ?? ''} className={`${adminInput} w-auto`} aria-label="Работник">
                        <option value="">— не назначен —</option>
                        {(workers.data ?? []).map((w) => (
                          <option key={w.user_id} value={w.user_id}>
                            {w.name}
                            {w.is_active ? '' : ' (отключён)'}
                          </option>
                        ))}
                      </select>
                      <SubmitButton className={adminBtn}>Назначить</SubmitButton>
                    </form>
                    <StatusForm action={setCleaningBookingStatus} id={b.id} status={b.status} options={[...CLEANING_BOOKING_STATUSES]} />
                    <Link href={`/admin/cleaning-bookings/new?id=${b.id}`} className={adminBtn}>
                      Изменить
                    </Link>
                    <details className="relative">
                      <summary className={`${adminBtnDanger} cursor-pointer list-none [&::-webkit-details-marker]:hidden`}>Удалить…</summary>
                      <div className="mt-2 max-w-80 rounded-xl border border-hairline bg-surface p-4 sm:absolute sm:right-0 sm:z-30 sm:w-80">
                        <p className="text-sm">Удалить бронь насовсем? Чтобы оставить её в истории, поставьте статус «Отменена».</p>
                        <form action={deleteCleaningBooking} className="mt-3">
                          <input type="hidden" name="id" value={b.id} />
                          <SubmitButton className={adminBtnDanger} pendingLabel="Удаляю…">
                            Да, удалить
                          </SubmitButton>
                        </form>
                      </div>
                    </details>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </AdminPage>
  );
}
