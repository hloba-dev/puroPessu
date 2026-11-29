import {clockIn, clockOut} from '@/app/staff/actions';
import {SubmitButton} from '@/components/admin/SubmitButton';
import {fmtShift} from '@/components/admin/staff';
import {FORGOTTEN_AFTER_MIN, fmtWorked, shiftMinutes, type HoursSummary} from '@/lib/staff/hours';
import {ShiftTimer} from './ShiftTimer';

/** The worker's main screen: one big button and their hours. No data access: the page passes the summary in. */

const timeOnly = new Intl.DateTimeFormat('ru-RU', {timeZone: 'Europe/Helsinki', hour: '2-digit', minute: '2-digit'});
const bigBtn =
  'flex min-h-20 w-full items-center justify-center rounded-2xl px-6 text-2xl font-bold text-white transition-transform active:scale-[.98] disabled:opacity-60';
const panel = 'rounded-[20px] border border-hairline bg-surface';

export function ClockView({summary, now, error}: {summary: HoursSummary; now: number; error?: string}) {
  const {open} = summary;
  const runningMin = open ? shiftMinutes(open, now) : 0;

  return (
    <div className="space-y-4">
      {error && (
        <p role="alert" className="rounded-xl border border-danger-border bg-danger-soft px-4 py-3 text-danger">
          {error}
        </p>
      )}

      <section className={`${panel} p-5 text-center sm:p-8 ${open ? 'border-teal-2' : ''}`} aria-labelledby="clock-title">
        {open ? (
          <>
            <h1 id="clock-title" className="flex items-center justify-center gap-2 text-base font-semibold text-teal-1">
              <span className="size-2.5 animate-pulse rounded-full bg-teal-2" /> Смена идёт
            </h1>
            <p className="mt-2 text-6xl leading-none font-bold sm:text-7xl">
              <ShiftTimer startedAt={open.started_at} serverNow={now} />
            </p>
            <p className="mt-3 text-muted">Начало в {timeOnly.format(new Date(open.started_at))}</p>
            {runningMin >= FORGOTTEN_AFTER_MIN && (
              <p className="mt-4 rounded-xl bg-warn-soft px-4 py-3 text-left text-sm text-warn">
                Смена открыта уже {fmtWorked(runningMin)}. Если вы забыли нажать «Закончил» — нажмите сейчас и скажите руководителю,
                во сколько закончили на самом деле: он поправит время.
              </p>
            )}
            <form action={clockOut} className="mt-6">
              <SubmitButton className={`${bigBtn} bg-[var(--accent)] hover:brightness-110`} pendingLabel="Записываю…">
                Закончил
              </SubmitButton>
            </form>
          </>
        ) : (
          <>
            <h1 id="clock-title" className="text-base font-semibold text-muted">
              Сейчас не на смене
            </h1>
            <p className="mt-2 text-6xl leading-none font-bold text-text/25 tabular-nums sm:text-7xl">00:00:00</p>
            <p className="mt-3 text-muted">Нажмите, когда начнёте работать</p>
            <form action={clockIn} className="mt-6">
              <SubmitButton className={`${bigBtn} bg-teal-3 hover:bg-teal-2`} pendingLabel="Записываю…">
                Начал работу
              </SubmitButton>
            </form>
          </>
        )}
      </section>

      <dl className="grid grid-cols-2 gap-3">
        <div className={`${panel} p-4`}>
          <dt className="text-sm text-muted">Сегодня</dt>
          <dd className="mt-1 text-2xl leading-tight font-bold tabular-nums">{fmtWorked(summary.todayMin)}</dd>
        </div>
        <div className={`${panel} p-4`}>
          <dt className="text-sm text-muted">К выплате</dt>
          <dd className="mt-1 text-2xl leading-tight font-bold tabular-nums">{fmtWorked(summary.unpaidMin)}</dd>
        </div>
      </dl>

      <section className={`${panel} p-4 sm:p-5`} aria-labelledby="shifts-title">
        <h2 id="shifts-title" className="text-lg font-semibold">
          Смены к выплате
        </h2>
        {summary.unpaid.length > 0 ? (
          <ul className="mt-2 divide-y divide-hairline">
            {summary.unpaid.map((shift) => (
              <li key={shift.id} className="flex items-center justify-between gap-4 py-3 text-[15px]">
                <span className="tabular-nums">{fmtShift(shift)}</span>
                <span className="shrink-0 font-semibold tabular-nums">
                  {shift.ended_at ? fmtWorked(shiftMinutes(shift, now)) : <span className="text-teal-1">идёт</span>}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-muted">Пока пусто. После выплаты счётчик начинается с нуля.</p>
        )}
        <p className="mt-3 text-sm text-muted">Ошиблись со временем? Скажите руководителю — он поправит смену.</p>
      </section>
    </div>
  );
}
