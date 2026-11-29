import {requireAdmin} from '@/lib/admin/auth';
import {getCatalog, getSettings} from '@/lib/data/public';
import {ManualBookingForm} from '@/components/admin/ManualBookingForm';
import {AdminPage} from '@/components/admin/ui';

export const metadata = {title: 'Новая бронь'};

export default async function AdminNewBookingPage({searchParams}: PageProps<'/admin/bookings/new'>) {
  await requireAdmin();
  const [{error}, catalog, settings] = await Promise.all([searchParams, getCatalog(), getSettings()]);

  return (
    <AdminPage title="Новая бронь (вручную)" error={typeof error === 'string' ? error : undefined}>
      <ManualBookingForm catalog={catalog} settings={settings} cancelHref="/admin/bookings" />
    </AdminPage>
  );
}
