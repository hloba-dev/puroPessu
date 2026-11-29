import {getSettings} from '@/lib/data/public';
import {requireStaff} from '@/lib/staff/auth';
import {summarize} from '@/lib/staff/hours';
import {createServiceClient} from '@/lib/supabase/service';
import {ClockView} from '@/components/staff/ClockView';

export const metadata = {title: 'Смена'};

export default async function StaffClockPage({searchParams}: PageProps<'/staff'>) {
  const {account} = await requireStaff();
  const [{error}, settings, shifts] = await Promise.all([
    searchParams,
    getSettings(),
    // only what is not paid out yet: after a payout the worker starts from zero
    createServiceClient()
      .from('work_shifts')
      .select('id, started_at, ended_at, paid_at')
      .eq('user_id', account.user_id)
      .is('paid_at', null)
      .order('started_at', {ascending: false})
  ]);
  const now = new Date().getTime();

  return (
    <ClockView
      summary={summarize(shifts.data ?? [], now, settings.timezone)}
      now={now}
      error={typeof error === 'string' ? error : shifts.error ? 'Не удалось загрузить смены. Обновите страницу.' : undefined}
    />
  );
}
