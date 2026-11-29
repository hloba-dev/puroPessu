import {redirect} from 'next/navigation';
import {getCatalog, getSettings} from '@/lib/data/public';
import {createsBookings, requireStaff} from '@/lib/staff/auth';
import {ManualBookingForm} from '@/components/admin/ManualBookingForm';
import {AdminPage} from '@/components/admin/ui';

export const metadata = {title: 'Новая бронь'};

export default async function StaffNewBookingPage({searchParams}: PageProps<'/staff/bookings/new'>) {
  const {account} = await requireStaff();
  if (!createsBookings(account)) redirect('/staff');
  const [{error}, catalog, settings] = await Promise.all([searchParams, getCatalog(), getSettings()]);

  return (
    <AdminPage title="Новая бронь" error={typeof error === 'string' ? error : undefined}>
      <ManualBookingForm catalog={catalog} settings={settings} cancelHref="/staff/bookings" />
    </AdminPage>
  );
}
