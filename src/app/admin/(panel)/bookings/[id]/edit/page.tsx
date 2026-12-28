import Link from 'next/link';
import {notFound} from 'next/navigation';
import {sendBookingMessageAction, updateBooking} from '@/app/admin/actions';
import {EditBookingTime} from '@/components/admin/EditBookingTime';
import {SubmitButton} from '@/components/admin/SubmitButton';
import {bookingTimes, fmtDayLong, type BoardBooking} from '@/components/admin/bookings';
import {AdminPage, Card, StatusBadge, adminBtn, adminBtnPrimary, adminInput, eur} from '@/components/admin/ui';
import {requireAdmin} from '@/lib/admin/auth';
import {bookingsBackPath} from '@/lib/admin/board';
import {getMasters} from '@/lib/admin/masters';
import {PARKING} from '@/lib/booking/schema';
import {toHm} from '@/lib/booking/tz';
import {getSettings} from '@/lib/data/public';

export const metadata = {title: 'Изменить бронь'};

const label = 'mb-1 block text-sm text-muted';
const PARKING_RU: Record<(typeof PARKING)[number], string> = {
  street: 'На улице',
  yard: 'Во дворе или гостевое место',
  garage: 'Подземный паркинг',
  unknown: 'Клиент не знает'
};

export default async function AdminEditBookingPage({params, searchParams}: PageProps<'/admin/bookings/[id]/edit'>) {
  const {supabase} = await requireAdmin();
  const [{id}, query, settings, masters] = await Promise.all([params, searchParams, getSettings(), getMasters(supabase)]);
  const {data} = await supabase.from('bookings').select('*, booking_items(name, qty, very_dirty)').eq('id', id).maybeSingle();
  if (!data) notFound();
  // the generated types do not know the bookings → booking_items relation (the board page casts the same way)
  const b = data as unknown as BoardBooking;

  const back = bookingsBackPath(typeof query.back === 'string' ? query.back : '');
  const error = typeof query.error === 'string' ? query.error : undefined;
  const t = bookingTimes(b, settings.timezone);
  const hm = (minutes: number) => toHm(((minutes % 1440) + 1440) % 1440);
  const when = `${fmtDayLong(t.date)}, ${hm(t.start)}–${hm(t.end)}`;
  const movable = b.status === 'pending' || b.status === 'confirmed';

  return (
    <AdminPage
      title={`Бронь ${b.ref_code}`}
      error={error}
      notice={query.sent === '1' && !error ? `Письмо отправлено на ${b.email}` : undefined}
      actions={
        <Link href={`${back}#booking-${b.id}`} className={adminBtn}>
          ← К броням
        </Link>
      }
    >
      <form action={updateBooking} className="grid gap-6 xl:grid-cols-2">
        <input type="hidden" name="id" value={b.id} />
        <input type="hidden" name="back" value={back} />

        <Card title="Клиент">
          <div className="grid gap-4 sm:grid-cols-2">
            <label>
              <span className={label}>Имя *</span>
              <input name="name" required maxLength={120} defaultValue={b.name} className={adminInput} />
            </label>
            <label>
              <span className={label}>Телефон *</span>
              <input name="phone" required defaultValue={b.phone} className={adminInput} placeholder="+358 40 123 4567" />
            </label>
            <label>
              <span className={label}>E-mail (на него уходят письма клиенту)</span>
              <input name="email" type="email" maxLength={160} defaultValue={b.email} className={adminInput} />
            </label>
            <label>
              <span className={label}>Язык клиента (язык писем)</span>
              <select name="locale" className={adminInput} defaultValue={b.locale}>
                <option value="fi">fi</option>
                <option value="ru">ru</option>
                <option value="en">en</option>
              </select>
            </label>
            <label>
              <span className={label}>Компания</span>
              <input name="company" defaultValue={b.company ?? ''} className={adminInput} />
            </label>
            <label>
              <span className={label}>Y-tunnus</span>
              <input name="y_tunnus" defaultValue={b.y_tunnus ?? ''} className={adminInput} />
            </label>
          </div>
        </Card>

        <Card title="Адрес">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="sm:col-span-2">
              <span className={label}>Адрес *</span>
              <input name="address" required defaultValue={b.address} className={adminInput} />
            </label>
            <label>
              <span className={label}>Индекс *</span>
              <input name="postal_code" required pattern="\d{5}" defaultValue={b.postal_code} className={adminInput} />
            </label>
            <label>
              <span className={label}>Город *</span>
              <input name="city" required defaultValue={b.city} className={adminInput} />
            </label>
            <label>
              <span className={label}>Этаж / лифт</span>
              <input name="floor" defaultValue={b.floor ?? ''} className={adminInput} />
            </label>
            <label>
              <span className={label}>Парковка</span>
              <select name="parking" className={adminInput} defaultValue={b.parking ?? ''}>
                <option value="">не указана</option>
                {PARKING.map((value) => (
                  <option key={value} value={value}>
                    {PARKING_RU[value]}
                  </option>
                ))}
              </select>
            </label>
            <label className="sm:col-span-2">
              <span className={label}>Комментарий</span>
              <textarea name="notes" defaultValue={b.notes ?? ''} className={`${adminInput} min-h-20`} />
            </label>
          </div>
          <p className="mt-3 text-sm text-muted">Транспортный сбор при смене индекса не пересчитывается.</p>
        </Card>

        <Card title="Мастер и время" className="scroll-mt-6 xl:col-span-2">
          <div id="time" className="scroll-mt-24">
            {movable ? (
              <EditBookingTime
                bookingId={b.id}
                durationMin={b.duration_min}
                day={t.date}
                current={when}
                masters={masters.filter((m) => m.isActive || m.id === b.staff_id)}
                currentStaffId={b.staff_id}
              />
            ) : (
              <p>
                <strong>{when}</strong>
                <span className="text-muted"> — время меняется только у брони, которая ждёт подтверждения или подтверждена.</span>
              </p>
            )}
          </div>
        </Card>

        <Card title="Заказ" className="xl:col-span-2">
          <div className="flex flex-wrap items-center gap-3">
            <StatusBadge status={b.status} />
            <span className="text-lg font-bold tabular-nums">{eur(b.total_cents)}</span>
          </div>
          <ul className="mt-3 space-y-1">
            {b.booking_items.map((item, index) => (
              <li key={`${item.name}-${index}`}>
                {item.name} × {item.qty}
                {item.very_dirty && <span className="text-warn"> · очень грязное</span>}
              </li>
            ))}
          </ul>
          <p className="mt-2 text-sm text-muted">Состав заказа и цена здесь не меняются.</p>

          <label className="mt-5 flex items-center gap-2 text-sm">
            <input type="checkbox" name="notify" className="size-4 accent-teal-3" />
            Отправить клиенту письмо с обновлёнными данными (при переносе — письмо о новом времени)
          </label>
          <div className="mt-4 flex flex-wrap gap-3">
            <SubmitButton className={adminBtnPrimary}>Сохранить</SubmitButton>
            <Link href={`${back}#booking-${b.id}`} className={adminBtn}>
              Отмена
            </Link>
          </div>
        </Card>
      </form>

      <div id="message" className="mt-6 scroll-mt-6">
        <Card title="Написать клиенту">
          {b.email ? (
            <form action={sendBookingMessageAction} className="grid max-w-2xl gap-4">
              <input type="hidden" name="id" value={b.id} />
              <input type="hidden" name="back" value={back} />
              <p className="text-sm text-muted">
                Письмо уйдёт на <strong className="text-text">{b.email}</strong> от имени Puro. Приветствие, номер записи, время и адрес
                добавятся сами на языке клиента ({b.locale}); ваш текст отправляется как есть. Ответ клиента придёт на {settings.email}.
              </p>
              <label>
                <span className={label}>Тема (если пусто — «Сообщение по вашей записи {b.ref_code}» на языке клиента)</span>
                <input name="subject" maxLength={150} className={adminInput} />
              </label>
              <label>
                <span className={label}>Текст *</span>
                <textarea name="message" required maxLength={5000} className={`${adminInput} min-h-40`} />
              </label>
              <div>
                <SubmitButton className={adminBtnPrimary} pendingLabel="Отправляю…">
                  Отправить письмо
                </SubmitButton>
              </div>
            </form>
          ) : (
            <p className="text-muted">У этой брони нет e-mail клиента. Впишите его выше и нажмите «Сохранить» — после этого можно будет написать.</p>
          )}
        </Card>
      </div>
    </AdminPage>
  );
}
