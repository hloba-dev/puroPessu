import Link from 'next/link';
import {saveCleaningBooking} from '@/app/admin/cleaning-actions';
import {requireAdmin} from '@/lib/admin/auth';
import {toHm, utcToZoned} from '@/lib/booking/tz';
import {CLEANING_BOOKING_STATUSES, CLEANING_TYPE_RU} from '@/lib/cleaning/bookings';
import {estimateCleaning} from '@/lib/cleaning/pricing';
import {CLEANING_TYPES} from '@/lib/cleaning/schema';
import {getSettings} from '@/lib/data/public';
import {SubmitButton} from '@/components/admin/SubmitButton';
import {AdminPage, Card, STATUS_RU, adminBtn, adminBtnPrimary, adminInput} from '@/components/admin/ui';

export const metadata = {title: 'Бронь уборки'};

const label = 'mb-1 block text-sm text-muted';
const decimal = (value: number) => String(value).replace('.', ',');

/** The form of a home cleaning booking: a new one (optionally filled in from a callback request) or an existing one to edit. */
export default async function AdminCleaningBookingFormPage({searchParams}: PageProps<'/admin/cleaning-bookings/new'>) {
  const {supabase} = await requireAdmin();
  const [params, settings] = await Promise.all([searchParams, getSettings()]);
  const one = (key: string) => (typeof params[key] === 'string' ? (params[key] as string) : '');
  const id = one('id');
  const requestId = one('request');

  const [booking, request, workers] = await Promise.all([
    id ? supabase.from('cleaning_bookings').select('*').eq('id', id).maybeSingle() : null,
    !id && requestId ? supabase.from('cleaning_requests').select('*').eq('id', requestId).maybeSingle() : null,
    supabase.from('staff_accounts').select('user_id, name, is_active').order('created_at')
  ]);
  const b = booking?.data ?? null;
  const r = request?.data ?? null;
  const start = b ? utcToZoned(new Date(b.starts_at), settings.timezone) : null;
  // a request gives the size and the type: the usual duration and price for them are offered as a start
  const estimate = r ? estimateCleaning(r.cleaning_type, r.area_m2) : null;
  const requestAddress = r ? [r.street, [r.postal_code === '00000' ? '' : r.postal_code, r.city].filter(Boolean).join(' ')].filter(Boolean).join(', ') : '';

  return (
    <AdminPage
      title={b ? 'Изменить бронь уборки' : 'Новая бронь уборки'}
      error={one('error') || (id && !b ? 'Бронь не найдена' : undefined)}
      actions={
        <Link href="/admin/cleaning-bookings" className={adminBtn}>
          ← К броням уборки
        </Link>
      }
    >
      <Card className="max-w-3xl">
        {r && (
          <p className="mb-5 rounded-xl bg-teal-soft px-4 py-3 text-sm text-teal-1">
            Данные взяты из заявки от {r.name || 'клиента без имени'} ({r.phone}). После сохранения заявка получит статус «Записан на
            уборку».
          </p>
        )}
        <form action={saveCleaningBooking} className="grid gap-4 sm:grid-cols-2">
          {b && <input type="hidden" name="id" value={b.id} />}
          {r && <input type="hidden" name="request_id" value={r.id} />}
          <label>
            <span className={label}>Имя клиента *</span>
            <input name="customer_name" required maxLength={80} defaultValue={b?.customer_name ?? r?.name ?? ''} className={adminInput} />
          </label>
          <label>
            <span className={label}>Телефон *</span>
            <input name="phone" type="tel" required defaultValue={b?.phone ?? r?.phone ?? ''} placeholder="+358 40 123 4567" className={adminInput} />
          </label>
          <label className="sm:col-span-2">
            <span className={label}>Адрес</span>
            <input name="address" maxLength={200} defaultValue={b?.address ?? requestAddress} placeholder="Улица, дом, квартира, индекс, город" className={adminInput} />
          </label>
          <label>
            <span className={label}>Тип уборки</span>
            <select name="cleaning_type" defaultValue={b?.cleaning_type ?? r?.cleaning_type ?? 'regular'} className={adminInput}>
              {CLEANING_TYPES.map((type) => (
                <option key={type} value={type}>
                  {CLEANING_TYPE_RU[type]}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span className={label}>Площадь, м²</span>
            <input name="area" inputMode="numeric" maxLength={4} defaultValue={b?.area_m2 ?? r?.area_m2 ?? ''} className={adminInput} />
          </label>
          <label>
            <span className={label}>Дата *</span>
            <input name="date" type="date" required defaultValue={start?.date ?? r?.preferred_date ?? ''} className={adminInput} />
          </label>
          <label>
            <span className={label}>Начало * (время по Хельсинки)</span>
            <input name="time" type="time" required step={300} defaultValue={start ? toHm(start.minutes) : ''} className={adminInput} />
          </label>
          <label>
            <span className={label}>Длительность, часов *</span>
            <input
              name="hours"
              required
              inputMode="decimal"
              pattern="[0-9]{1,2}([.,][0-9]{1,2})?"
              defaultValue={decimal(b ? b.duration_min / 60 : (estimate?.hours ?? 2))}
              placeholder="3 или 2,5"
              className={adminInput}
            />
          </label>
          <label>
            <span className={label}>Цена, € (видите только вы)</span>
            <input
              name="price"
              inputMode="decimal"
              defaultValue={b ? (b.price_cents === null ? '' : decimal(b.price_cents / 100)) : estimate ? decimal(estimate.cents / 100) : ''}
              className={adminInput}
            />
          </label>
          <label>
            <span className={label}>Работник</span>
            <select name="assigned_to" defaultValue={b?.assigned_to ?? ''} className={adminInput}>
              <option value="">— не назначен —</option>
              {(workers.data ?? []).map((w) => (
                <option key={w.user_id} value={w.user_id}>
                  {w.name}
                  {w.is_active ? '' : ' (отключён)'}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span className={label}>Статус</span>
            <select name="status" defaultValue={b?.status ?? 'planned'} className={adminInput}>
              {CLEANING_BOOKING_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {STATUS_RU[status]}
                </option>
              ))}
            </select>
          </label>
          <label className="sm:col-span-2">
            <span className={label}>Комментарий для работника</span>
            <textarea
              name="notes"
              maxLength={2000}
              defaultValue={b?.notes ?? r?.notes ?? ''}
              placeholder="Код двери, животные, что сделать в первую очередь…"
              className={`${adminInput} min-h-24`}
            />
          </label>
          <div className="flex flex-wrap gap-2 sm:col-span-2">
            <SubmitButton className={adminBtnPrimary}>{b ? 'Сохранить' : 'Создать бронь'}</SubmitButton>
            <Link href="/admin/cleaning-bookings" className={adminBtn}>
              Отмена
            </Link>
          </div>
        </form>
        <p className="mt-4 text-sm text-muted">
          Работник видит в своём кабинете время, адрес, телефон, тип уборки и комментарий и может сам поправить время, длительность, адрес, комментарий и статус. Цену он не видит. Работники добавляются в
          разделе «Работники».
        </p>
      </Card>
    </AdminPage>
  );
}
