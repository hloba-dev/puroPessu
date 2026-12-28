import {requireAdmin} from '@/lib/admin/auth';
import {getMasters} from '@/lib/admin/masters';
import {getCatalog, getSettings} from '@/lib/data/public';
import {ManualBookingForm} from '@/components/admin/ManualBookingForm';
import {AdminPage} from '@/components/admin/ui';

export const metadata = {title: 'Новая бронь'};

export default async function AdminNewBookingPage({searchParams}: PageProps<'/admin/bookings/new'>) {
  const {supabase} = await requireAdmin();
  const [{error}, catalog, settings, masters] = await Promise.all([searchParams, getCatalog(), getSettings(), getMasters(supabase)]);

  return (
    <AdminPage title="Новая бронь (вручную)" error={typeof error === 'string' ? error : undefined}>
      <ManualBookingForm
        catalog={catalog}
        settings={settings}
        cancelHref="/admin/bookings"
        masters={masters.filter((m) => m.isActive)}
      />
    </AdminPage>
  );
}
