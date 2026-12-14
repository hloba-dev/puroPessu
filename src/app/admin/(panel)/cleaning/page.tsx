import {setRequestStatus} from '@/app/admin/actions';
import Link from 'next/link';
import {requireAdmin} from '@/lib/admin/auth';
import {CLEANING_REQUEST_STATUSES, CLEANING_TYPE_RU as TYPE_RU} from '@/lib/cleaning/bookings';
import {waLink} from '@/lib/site';
import {AdminPage, StatusBadge, StatusForm, adminBtn, adminBtnPrimary, fmtDate, fmtDateTime} from '@/components/admin/ui';

export const metadata = {title: 'Уборка: заявки'};


/** Callback requests left on the home cleaning site (kotisiivous.puropesu.fi). */
export default async function AdminCleaningPage() {
  const {supabase} = await requireAdmin();
  const {data, error} = await supabase.from('cleaning_requests').select('*').order('created_at', {ascending: false}).limit(200);

  return (
    <AdminPage
      title="Заявки на уборку (kotisiivous.puropesu.fi)"
      error={error?.message}
      actions={
        <Link href="/admin/cleaning-bookings" className={adminBtn}>
          Брони уборки →
        </Link>
      }
    >
      {(data ?? []).length === 0 && <p className="text-muted">Заявок пока нет.</p>}
      <ul className="space-y-4">
        {(data ?? []).map((r) => (
          <li key={r.id} className="glass p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <p>
                <span className="font-semibold">{r.name || 'Без имени'}</span>
                <span className="block text-sm text-muted">
                  {fmtDateTime(r.created_at)} · язык: {r.locale}
                </span>
              </p>
              <StatusBadge status={r.status} />
            </div>
            <dl className="mt-3 grid gap-x-6 gap-y-1 sm:grid-cols-2">
              <div>
                <dt className="inline text-muted">Тип: </dt>
                <dd className="inline">{TYPE_RU[r.cleaning_type] ?? r.cleaning_type}</dd>
              </div>
              <div>
                <dt className="inline text-muted">Квартира: </dt>
                <dd className="inline">
                  {r.area_m2} м²{r.rooms ? `, комнат: ${r.rooms}` : ''}
                </dd>
              </div>
              <div>
                <dt className="inline text-muted">Адрес: </dt>
                <dd className="inline">
                  {/* the short form does not ask for the address; '00000' is the placeholder of a database without the nullable columns */}
                  {[r.street, [r.postal_code === '00000' ? '' : r.postal_code, r.city].filter(Boolean).join(' ')].filter(Boolean).join(', ') || 'уточнить по телефону'}
                </dd>
              </div>
              <div>
                <dt className="inline text-muted">Желаемая дата: </dt>
                <dd className="inline">{r.preferred_date ? fmtDate(`${r.preferred_date}T12:00:00Z`) : 'не указана'}</dd>
              </div>
            </dl>
            {r.notes && <p className="mt-3 whitespace-pre-line">{r.notes}</p>}
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <a href={`tel:${r.phone}`} className={adminBtn}>
                {r.phone}
              </a>
              <a href={waLink(r.phone)} className={adminBtn} target="_blank" rel="noopener">
                WhatsApp
              </a>
              {r.email && (
                <a href={`mailto:${r.email}`} className={adminBtn}>
                  {r.email}
                </a>
              )}
              <StatusForm action={setRequestStatus} id={r.id} status={r.status} options={[...CLEANING_REQUEST_STATUSES]} hidden={{table: 'cleaning_requests'}} />
              {/* договорились по телефону: бронь создаётся с данными заявки, а заявка получает статус «Записан на уборку» */}
              <Link href={`/admin/cleaning-bookings/new?request=${r.id}`} className={adminBtnPrimary}>
                Создать бронь
              </Link>
            </div>
          </li>
        ))}
      </ul>
    </AdminPage>
  );
}
