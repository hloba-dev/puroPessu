import Link from 'next/link';
import {createManualBooking} from '@/app/admin/actions';
import type {Master} from '@/lib/admin/masters';
import type {Catalog, Settings} from '@/lib/types';
import {ManualBookingItems} from './ManualBookingItems';
import {Card, adminBtn, adminBtnPrimary, adminInput} from './ui';

const label = 'mb-1 block text-sm text-muted';

/**
 * The manual booking form: the owner's in the admin panel and, with the "creates bookings" permission,
 * a worker's at /staff. The action decides who is asking and where to return.
 */
export function ManualBookingForm({
  catalog,
  settings,
  cancelHref,
  masters
}: {
  catalog: Catalog;
  settings: Settings;
  cancelHref: string;
  /** owner only: the cleaners to choose from */
  masters?: Master[];
}) {
  return (
    <form action={createManualBooking} className="grid gap-6 xl:grid-cols-2">
      <Card title="Клиент">
        <div className="grid gap-4 sm:grid-cols-2">
          <label>
            <span className={label}>Имя *</span>
            <input name="name" required className={adminInput} />
          </label>
          <label>
            <span className={label}>Телефон *</span>
            <input name="phone" required className={adminInput} placeholder="+358 40 123 4567" />
          </label>
          <label>
            <span className={label}>E-mail</span>
            <input name="email" type="email" className={adminInput} />
          </label>
          <label>
            <span className={label}>Язык клиента</span>
            <select name="locale" className={adminInput} defaultValue="fi">
              <option value="fi">fi</option>
              <option value="ru">ru</option>
              <option value="en">en</option>
            </select>
          </label>
          <label>
            <span className={label}>Компания</span>
            <input name="company" className={adminInput} />
          </label>
          <label>
            <span className={label}>Y-tunnus</span>
            <input name="y_tunnus" className={adminInput} />
          </label>
        </div>
      </Card>

      <Card title="Адрес">
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="sm:col-span-2">
            <span className={label}>Адрес *</span>
            <input name="address" required className={adminInput} />
          </label>
          <label>
            <span className={label}>Индекс * (по нему считается транспорт)</span>
            <input name="postal_code" required pattern="\d{5}" className={adminInput} />
          </label>
          <label>
            <span className={label}>Город *</span>
            <input name="city" required className={adminInput} />
          </label>
          <label>
            <span className={label}>Транспорт, € (если индекс вне таблицы)</span>
            <input name="travel_eur" inputMode="decimal" className={adminInput} defaultValue="0" />
          </label>
          <label className="sm:col-span-2">
            <span className={label}>Комментарий</span>
            <textarea name="notes" className={`${adminInput} min-h-20`} />
          </label>
        </div>
      </Card>

      <Card title="Позиции и время" className="xl:col-span-2">
        <ManualBookingItems catalog={catalog} minOrderCents={settings.minOrderCents} promotions={settings.promotions} masters={masters} />
        <p className="mt-4 text-sm text-muted">
          Цена, длительность и доплата до минимального заказа считаются по каталогу и пересчитываются при сохранении. В
          календаре видно свободное и занятое время; занятое выбрать нельзя, и при сохранении оно проверяется ещё раз. В
          админ-панели можно выбрать и свободное время вне рабочих часов.
        </p>
        <label className="mt-2 flex items-center gap-2 text-sm">
          <input type="checkbox" name="send_email" className="size-4 accent-teal-3" /> Отправить клиенту письмо с подтверждением
        </label>
        <div className="mt-5 flex gap-3">
          <button type="submit" className={adminBtnPrimary}>
            Создать бронь
          </button>
          <Link href={cancelHref} className={adminBtn}>
            Отмена
          </Link>
        </div>
      </Card>
    </form>
  );
}
