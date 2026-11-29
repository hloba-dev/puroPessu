import Link from 'next/link';
import {redirect} from 'next/navigation';
import {addDays, utcToZoned, zonedToUtc} from '@/lib/booking/tz';
import {getSettings} from '@/lib/data/public';
import {createsBookings, requireStaff, seesBookings, setsStatus} from '@/lib/staff/auth';
import {createServiceClient} from '@/lib/supabase/service';
import {BookingCard, bookingTimes, fmtDayLong, type BoardBooking} from '@/components/admin/bookings';
import {adminBtn, adminBtnPrimary} from '@/components/admin/ui';
import {StaffBookingActions} from '@/components/staff/BookingActions';

export const metadata = {title: 'Брони'};

const PAST_DAYS = 30;

export default async function StaffBookingsPage({searchParams}: PageProps<'/staff/bookings'>) {
  const {account} = await requireStaff();
  if (!seesBookings(account) || account.staff_id === null) redirect('/staff');
  const [params, settings] = await Promise.all([searchParams, getSettings()]);
  const past = params.past === '1';
  const tz = settings.timezone;
  const nowDate = new Date();
  const today = utcToZoned(nowDate, tz).date;
  const dayStart = (date: string) => zonedToUtc(date, 0, tz).toISOString();

  const db = createServiceClient();
  // only the bookings of this worker's cleaner
  let query = db.from('bookings').select('*, booking_items(name, qty, very_dirty)').eq('staff_id', account.staff_id);
  query = past
    ? query.in('status', ['confirmed', 'done', 'cancelled']).gte('starts_at', dayStart(addDays(today, -PAST_DAYS))).lt('starts_at', dayStart(today)).order('starts_at', {ascending: false})
    : query.in('status', ['pending', 'confirmed', 'done']).gte('starts_at', dayStart(today)).order('starts_at');
  const {data, error} = await query.limit(100);

  // customers' photos live in a private bucket: short-lived signed links
  const bookings = await Promise.all(
    ((data ?? []) as unknown as BoardBooking[]).map(async (b) => {
      if (!b.photos?.length) return b;
      const signed = await db.storage.from('booking-photos').createSignedUrls(b.photos, 600);
      return {...b, photoUrls: (signed.data ?? []).map((item) => item.signedUrl).filter((url): url is string => Boolean(url))};
    })
  );

  const days = new Map<string, BoardBooking[]>();
  for (const b of bookings) {
    const date = bookingTimes(b, tz).date;
    days.set(date, [...(days.get(date) ?? []), b]);
  }
  const canSet = setsStatus(account);
  const pageError = typeof params.error === 'string' ? params.error : error ? 'Не удалось загрузить брони. Обновите страницу.' : '';

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">{past ? `Прошедшие · ${PAST_DAYS} дней` : 'Мои брони'}</h1>
        <div className="flex flex-wrap gap-2">
          <Link href={past ? '/staff/bookings' : '/staff/bookings?past=1'} className={`${adminBtn} min-h-11`}>
            {past ? '← Предстоящие' : 'Прошедшие'}
          </Link>
          {createsBookings(account) && (
            <Link href="/staff/bookings/new" className={`${adminBtnPrimary} min-h-11`}>
              + Новая бронь
            </Link>
          )}
        </div>
      </div>

      {pageError && (
        <p role="alert" className="mt-4 rounded-xl border border-danger-border bg-danger-soft px-4 py-3 text-danger">
          {pageError}
        </p>
      )}

      {bookings.length === 0 && !pageError && (
        <p className="mt-6 text-muted">{past ? 'За последние 30 дней броней не было.' : 'Предстоящих броней нет.'}</p>
      )}

      <div className="mt-5 space-y-6">
        {[...days].map(([date, list]) => (
          <section key={date} aria-labelledby={`day-${date}`}>
            <h2 id={`day-${date}`} className="border-b border-hairline pb-2 text-lg font-semibold">
              <span className={date === today ? 'text-teal-2' : ''}>
                {fmtDayLong(date)}
                {date === today && ' · сегодня'}
              </span>
            </h2>
            <ul className="mt-3 space-y-3">
              {list.map((b) => (
                <BookingCard
                  key={b.id}
                  b={b}
                  tz={tz}
                  back="/staff/bookings"
                  now={nowDate.getTime()}
                  actions={canSet && (b.status === 'pending' || b.status === 'confirmed') ? <StaffBookingActions id={b.id} status={b.status} /> : null}
                />
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
