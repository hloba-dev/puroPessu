import Link from 'next/link';
import {addDays, utcToZoned, zonedToUtc} from '@/lib/booking/tz';
import {CLEANING_TYPE_RU, cleaningTimes, fmtCleaningDay, groupByDay, isMissingTable} from '@/lib/cleaning/bookings';
import {getSettings} from '@/lib/data/public';
import {waLink} from '@/lib/site';
import {requireStaff} from '@/lib/staff/auth';
import {fmtWorked} from '@/lib/staff/hours';
import {createServiceClient} from '@/lib/supabase/service';
import {StatusBadge, adminBtn} from '@/components/admin/ui';

export const metadata = {title: 'Уборка'};

const PAST_DAYS = 30;
// what a worker needs for the job: no price, no internal fields
const COLUMNS = 'id, customer_name, phone, address, cleaning_type, area_m2, starts_at, duration_min, notes, status';

/** The home cleaning bookings the owner gave to this worker. Read only. */
export default async function StaffCleaningPage({searchParams}: PageProps<'/staff/cleaning'>) {
  const {account} = await requireStaff();
  const [params, settings] = await Promise.all([searchParams, getSettings()]);
  const past = params.past === '1';
  const tz = settings.timezone;
  const today = utcToZoned(new Date(), tz).date;
  const dayStart = (date: string) => zonedToUtc(date, 0, tz).toISOString();

  // strictly the worker's own bookings
  let query = createServiceClient().from('cleaning_bookings').select(COLUMNS).eq('assigned_to', account.user_id);
  query = past
    ? query.gte('starts_at', dayStart(addDays(today, -PAST_DAYS))).lt('starts_at', dayStart(today)).order('starts_at', {ascending: false})
    : query.in('status', ['planned', 'done']).gte('starts_at', dayStart(today)).order('starts_at');
  const {data, error} = await query.limit(100);
  const bookings = data ?? [];
  const failed = error && !isMissingTable(error);

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">{past ? `Прошедшие уборки · ${PAST_DAYS} дней` : 'Мои уборки'}</h1>
        <Link href={past ? '/staff/cleaning' : '/staff/cleaning?past=1'} className={`${adminBtn} min-h-11`}>
          {past ? '← Предстоящие' : 'Прошедшие'}
        </Link>
      </div>

      {failed && (
        <p role="alert" className="mt-4 rounded-xl border border-danger-border bg-danger-soft px-4 py-3 text-danger">
          Не удалось загрузить уборки. Обновите страницу.
        </p>
      )}
      {bookings.length === 0 && !failed && <p className="mt-6 text-muted">{past ? 'За последние 30 дней уборок не было.' : 'Предстоящих уборок нет.'}</p>}

      <div className="mt-5 space-y-6">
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
                <li key={b.id} className={`rounded-[20px] border border-hairline bg-surface p-4 ${b.status === 'planned' ? '' : 'opacity-70'}`}>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <p>
                      <span className="text-xl font-bold tabular-nums">{cleaningTimes(b, tz).range}</span>
                      <span className="ml-2 text-muted">· {fmtWorked(b.duration_min)}</span>
                    </p>
                    <StatusBadge status={b.status} />
                  </div>
                  <p className="mt-2 font-semibold">
                    {CLEANING_TYPE_RU[b.cleaning_type] ?? b.cleaning_type}
                    {b.area_m2 ? ` · ${b.area_m2} м²` : ''}
                  </p>
                  <p className="mt-1">{b.customer_name}</p>
                  {b.notes && <p className="mt-2 whitespace-pre-line text-muted">{b.notes}</p>}
                  <div className="mt-3 flex flex-wrap gap-2">
                    {b.address && (
                      <a
                        href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(b.address)}`}
                        className={`${adminBtn} min-h-11`}
                        target="_blank"
                        rel="noopener"
                      >
                        {b.address}
                      </a>
                    )}
                    <a href={`tel:${b.phone}`} className={`${adminBtn} min-h-11`}>
                      {b.phone}
                    </a>
                    <a href={waLink(b.phone)} className={`${adminBtn} min-h-11`} target="_blank" rel="noopener">
                      WhatsApp
                    </a>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
