import {requireAdmin} from '@/lib/admin/auth';
import {getSettings} from '@/lib/data/public';
import {fmtDecimalHours, fmtWorked, summarize} from '@/lib/staff/hours';
import {NewWorkerForm, WorkerCard, type WorkerRow} from '@/components/admin/staff';
import {AdminPage, Card} from '@/components/admin/ui';

export const metadata = {title: 'Работники'};

export default async function AdminStaffPage({searchParams}: PageProps<'/admin/staff'>) {
  const {supabase} = await requireAdmin();
  const [params, settings] = await Promise.all([searchParams, getSettings()]);
  const one = (key: string) => {
    const value = params[key];
    return typeof value === 'string' ? value : '';
  };

  // '*': the manual-hours columns come along once their migration has been run
  const SHIFT = '*';
  const [accounts, unpaid, paid, cleaners] = await Promise.all([
    supabase.from('staff_accounts').select('*').order('created_at'),
    // everything that is still to pay, and the recent paid shifts for the payout history
    supabase.from('work_shifts').select(SHIFT).is('paid_at', null).order('started_at', {ascending: false}),
    supabase.from('work_shifts').select(SHIFT).not('paid_at', 'is', null).order('paid_at', {ascending: false}).limit(600),
    supabase.from('staff').select('id, name, is_active').order('id')
  ]);
  const shifts = {data: [...(unpaid.data ?? []), ...(paid.data ?? [])], error: unpaid.error ?? paid.error};

  const now = new Date().getTime();
  const tz = settings.timezone;
  const workers: WorkerRow[] = (accounts.data ?? []).map((account) => ({
    ...account,
    shifts: (shifts.data ?? []).filter((shift) => shift.user_id === account.user_id)
  }));
  const totals = workers.map((worker) => summarize(worker.shifts, now, tz));
  const unpaidMin = totals.reduce((sum, t) => sum + t.unpaidMin, 0);
  const onShift = totals.filter((t) => t.open).length;

  const tableMissing = [accounts.error, shifts.error].some((e) => e?.code === '42P01' || e?.code === 'PGRST205');
  const error = tableMissing
    ? 'В базе ещё нет таблиц для учёта часов. Выполните в Supabase → SQL Editor файл supabase/migrations/20261129000001_staff_time.sql.'
    : one('error') || (accounts.error ?? shifts.error ?? cleaners.error)?.message;
  const notice = one('created')
    ? `Аккаунт создан. Логин: ${one('created')}. Работник входит на странице /staff с этим логином и паролем, который вы задали.`
    : one('password')
      ? `Пароль для «${one('password')}» изменён.`
      : one('deleted')
        ? `Аккаунт «${one('deleted')}» удалён.`
        : undefined;

  return (
    <AdminPage title="Работники и часы" error={error} notice={notice}>
      {workers.length > 0 && (
        <p className="mb-4 text-[15px] text-muted">
          Всего к выплате:{' '}
          <b className="text-text tabular-nums">
            {fmtWorked(unpaidMin)} ({fmtDecimalHours(unpaidMin)} ч)
          </b>{' '}
          · на смене сейчас: <b className="text-text tabular-nums">{onShift}</b>
        </p>
      )}

      {workers.length > 0 ? (
        <ul className="space-y-4">
          {workers.map((worker) => (
            <WorkerCard key={worker.user_id} worker={worker} cleaners={cleaners.data ?? []} tz={tz} now={now} open={one('open') === worker.user_id} />
          ))}
        </ul>
      ) : (
        !tableMissing && <p className="text-muted">Работников пока нет. Создайте первый аккаунт ниже.</p>
      )}

      <Card title="Новый работник" className="mt-8">
        <NewWorkerForm cleaners={cleaners.data ?? []} />
        <p className="mt-4 text-sm text-muted">
          Работники входят на отдельной странице <span className="font-mono text-text">/staff</span> — в админку у них доступа нет. Там
          они нажимают «Начал работу» и «Закончил», время считается по фактическим отметкам.
        </p>
      </Card>
    </AdminPage>
  );
}
