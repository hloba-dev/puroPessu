import {
  addHours,
  createStaffAccount,
  deleteShift,
  deleteStaffAccount,
  payOutShifts,
  saveShift,
  setStaffPassword,
  undoPayout,
  updateStaffAccount
} from '@/app/admin/staff-actions';
import {
  FORGOTTEN_AFTER_MIN,
  fmtDecimalHours,
  fmtWorked,
  payouts,
  shiftMinutes,
  summarize,
  toLocalInput,
  type Shift
} from '@/lib/staff/hours';
import {LOGIN_PATTERN, MIN_PASSWORD} from '@/lib/staff/login';
import type {Tables} from '@/lib/supabase/database.types';
import {SubmitButton} from './SubmitButton';
import {adminBtn, adminBtnDanger, adminBtnPrimary, adminInput, fmtDateTime} from './ui';

/** The workers page of the admin panel: no data access here, the page passes plain rows in. */

export type WorkerRow = Tables<'staff_accounts'> & {shifts: Shift[]};
type Cleaner = Pick<Tables<'staff'>, 'id' | 'name' | 'is_active'>;

// the look of `.glass`, spelled out in utilities (see bookings.tsx)
const card = 'rounded-[20px] border border-hairline bg-surface';
const label = 'mb-1 block text-sm text-muted';
const summaryReset = 'cursor-pointer list-none [&::-webkit-details-marker]:hidden';
const popover =
  'mt-2 max-w-80 rounded-xl border border-hairline bg-surface p-4 shadow-[0_18px_50px_rgba(0,0,0,.5)] sm:absolute sm:right-0 sm:z-30 sm:w-80';
const check = 'size-5 shrink-0 accent-teal-3';

const timeOnly = new Intl.DateTimeFormat('ru-RU', {timeZone: 'Europe/Helsinki', hour: '2-digit', minute: '2-digit'});
const dayOnly = new Intl.DateTimeFormat('ru-RU', {timeZone: 'Europe/Helsinki', weekday: 'short', day: 'numeric', month: 'short'});

/** "пн, 30 нояб., 09:12–17:40"; a shift that ends on another day shows that day too. */
export function fmtShift(shift: Pick<Shift, 'started_at' | 'ended_at' | 'is_manual' | 'note'>) {
  const start = new Date(shift.started_at);
  // hours added by hand have a day but no real clock times
  if (shift.is_manual) return `${dayOnly.format(new Date(shift.ended_at ?? shift.started_at))} · добавлено вручную${shift.note ? ` · ${shift.note}` : ''}`;
  if (!shift.ended_at) return `${dayOnly.format(start)}, с ${timeOnly.format(start)}`;
  const end = new Date(shift.ended_at);
  const sameDay = dayOnly.format(start) === dayOnly.format(end);
  return `${dayOnly.format(start)}, ${timeOnly.format(start)}–${sameDay ? '' : `${dayOnly.format(end)}, `}${timeOnly.format(end)}`;
}

function AccessFields({worker, cleaners}: {worker?: WorkerRow; cleaners: Cleaner[]}) {
  return (
    <fieldset className="rounded-xl border border-hairline p-4">
      <legend className="px-1 text-sm font-semibold">Доступ к броням</legend>
      <label className="block">
        <span className={label}>Чьи брони видит (мастер)</span>
        <select name="staff_id" defaultValue={worker?.staff_id ?? ''} className={adminInput}>
          <option value="">— без броней —</option>
          {cleaners.map((cleaner) => (
            <option key={cleaner.id} value={cleaner.id}>
              {cleaner.name}
              {cleaner.is_active ? '' : ' (не активен)'}
            </option>
          ))}
        </select>
      </label>
      <div className="mt-3 space-y-2.5 text-[15px]">
        <label className="flex items-center gap-2.5">
          <input type="checkbox" name="can_view_bookings" defaultChecked={worker?.can_view_bookings} className={check} /> Видит свои брони
        </label>
        <label className="flex items-center gap-2.5">
          <input type="checkbox" name="can_set_status" defaultChecked={worker?.can_set_status} className={check} /> Меняет статус
          (подтвердить, выполнена, отменить)
        </label>
        <label className="flex items-center gap-2.5">
          <input type="checkbox" name="can_create_bookings" defaultChecked={worker?.can_create_bookings} className={check} /> Создаёт брони
          на себя
        </label>
      </div>
      <p className="mt-3 text-sm text-muted">
        Работник видит только брони выбранного мастера. Две нижние галочки работают только вместе с первой. Мастера добавляются в
        «Настройках».
      </p>
    </fieldset>
  );
}

export function NewWorkerForm({cleaners}: {cleaners: Cleaner[]}) {
  return (
    <form action={createStaffAccount} className="grid gap-4 lg:grid-cols-2" autoComplete="off">
      <div className="grid content-start gap-4 sm:grid-cols-2">
        <label className="sm:col-span-2">
          <span className={label}>Имя *</span>
          <input name="name" required maxLength={60} className={adminInput} placeholder="например, Анна" />
        </label>
        <label>
          <span className={label}>Логин * (латиницей)</span>
          <input
            name="login"
            required
            pattern={LOGIN_PATTERN}
            title="3–30 символов: латинские буквы, цифры, точка, дефис, подчёркивание"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            autoComplete="off"
            className={adminInput}
            placeholder="anna"
          />
        </label>
        <label>
          <span className={label}>Пароль * (от {MIN_PASSWORD} символов)</span>
          <input name="password" required minLength={MIN_PASSWORD} autoComplete="new-password" spellCheck={false} className={adminInput} />
        </label>
        <p className="text-sm text-muted sm:col-span-2">
          Пароль виден при вводе, чтобы его можно было продиктовать или переслать. Потом он нигде не показывается — только сменить.
        </p>
      </div>
      <AccessFields cleaners={cleaners} />
      <div className="lg:col-span-2">
        <SubmitButton className={adminBtnPrimary} pendingLabel="Создаю…">
          Создать аккаунт
        </SubmitButton>
      </div>
    </form>
  );
}

function ShiftRow({shift, userId, tz, now}: {shift: Shift; userId: string; tz: string; now: number}) {
  const running = !shift.ended_at;
  const minutes = shiftMinutes(shift, now);
  return (
    <li className="py-3">
      <details className="group">
        <summary className={`${summaryReset} flex flex-wrap items-center justify-between gap-x-4 gap-y-1`}>
          <span className="tabular-nums">
            {fmtShift(shift)}
            {running && <span className="ml-2 rounded-md bg-teal-soft px-2 py-0.5 text-xs font-semibold text-teal-1">идёт</span>}
          </span>
          <span className="flex items-center gap-3">
            <span className="font-semibold tabular-nums">{fmtWorked(minutes)}</span>
            <span className="text-sm text-muted group-open:hidden">Изменить</span>
            <span className="hidden text-sm text-muted group-open:inline">Свернуть</span>
          </span>
        </summary>
        <div className="mt-3 flex flex-wrap items-end gap-3">
          {/* hours added by hand have no from–to to correct: delete the entry and add the right amount */}
          <form action={saveShift} className={shift.is_manual ? 'hidden' : 'flex flex-wrap items-end gap-3'}>
            <input type="hidden" name="id" value={shift.id} />
            <input type="hidden" name="user_id" value={userId} />
            <label>
              <span className={label}>Начало</span>
              <input type="datetime-local" name="started" required defaultValue={toLocalInput(shift.started_at, tz)} className={adminInput} />
            </label>
            <label>
              <span className={label}>Конец{running && ' (пусто — смена идёт)'}</span>
              <input
                type="datetime-local"
                name="ended"
                required={!running}
                defaultValue={shift.ended_at ? toLocalInput(shift.ended_at, tz) : ''}
                className={adminInput}
              />
            </label>
            <SubmitButton className={adminBtn}>Сохранить</SubmitButton>
          </form>
          <form action={deleteShift}>
            <input type="hidden" name="id" value={shift.id} />
            <input type="hidden" name="user_id" value={userId} />
            <SubmitButton className={adminBtnDanger} pendingLabel="Удаляю…" title="Убрать эту смену из учёта">
              Удалить смену
            </SubmitButton>
          </form>
        </div>
      </details>
    </li>
  );
}

export function WorkerCard({
  worker,
  cleaners,
  tz,
  now,
  open
}: {
  worker: WorkerRow;
  cleaners: Cleaner[];
  tz: string;
  now: number;
  /** unfold the sections: the page came back to this worker with an error or a notice */
  open: boolean;
}) {
  const summary = summarize(worker.shifts, now, tz);
  const runningMin = summary.open ? shiftMinutes(summary.open, now) : 0;
  const payableMin = summary.unpaidMin - runningMin;
  const history = payouts(worker.shifts);
  const cleaner = cleaners.find((c) => c.id === worker.staff_id);
  const rights = [
    worker.can_view_bookings && cleaner ? `видит брони (${cleaner.name})` : '',
    worker.can_set_status ? 'меняет статус' : '',
    worker.can_create_bookings ? 'создаёт брони' : ''
  ].filter(Boolean);

  return (
    <li id={`w-${worker.user_id}`} className={`${card} scroll-mt-6 p-4 sm:p-5 ${worker.is_active ? '' : 'opacity-70'}`}>
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">
          <h3 className="text-lg leading-tight font-semibold">
            {worker.name}
            {!worker.is_active && <span className="ml-2 rounded-md bg-danger-soft px-2 py-0.5 text-xs font-semibold text-danger">отключён</span>}
          </h3>
          <p className="text-sm text-muted">
            логин: <span className="font-mono text-text">{worker.login}</span> · {rights.length ? rights.join(', ') : 'только учёт часов'}
          </p>
          <p className="mt-2 text-[15px]">
            {summary.open ? (
              <>
                <span className="mr-2 inline-block size-2.5 rounded-full bg-teal-2 align-middle" />
                На смене с {timeOnly.format(new Date(summary.open.started_at))} · {fmtWorked(runningMin)}
              </>
            ) : (
              <span className="text-muted">Сейчас не на смене</span>
            )}
          </p>
          {summary.open && runningMin >= FORGOTTEN_AFTER_MIN && (
            <p className="mt-2 rounded-lg bg-warn-soft px-3 py-2 text-sm text-warn">
              Смена открыта уже {fmtWorked(runningMin)} — похоже, работник забыл нажать «Закончил». Поправьте конец в списке смен.
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
          <div>
            <p className="text-sm text-muted">К выплате</p>
            <p className="text-2xl leading-tight font-bold tabular-nums">{fmtWorked(summary.unpaidMin)}</p>
            <p className="text-sm text-muted tabular-nums">= {fmtDecimalHours(summary.unpaidMin)} ч</p>
          </div>
          {payableMin > 0 || summary.unpaid.some((s) => s.ended_at) ? (
            <details className="relative">
              <summary className={`${adminBtnPrimary} ${summaryReset}`}>Выплачено — обнулить</summary>
              <div className={popover}>
                <p className="text-sm">
                  Отметить выплаченными <b className="tabular-nums">{fmtWorked(payableMin)}</b> ({fmtDecimalHours(payableMin)} ч)? Счётчик
                  начнётся с нуля, смены останутся в истории выплат.
                  {summary.open && ' Смена, которая идёт сейчас, останется в новом счёте.'}
                </p>
                <form action={payOutShifts} className="mt-3">
                  <input type="hidden" name="user_id" value={worker.user_id} />
                  <SubmitButton className={adminBtnPrimary} pendingLabel="Обнуляю…">
                    Да, обнулить
                  </SubmitButton>
                </form>
              </div>
            </details>
          ) : null}
        </div>
      </div>

      <details className="mt-4 border-t border-hairline pt-3" open={open || undefined}>
        <summary className="cursor-pointer text-[15px] font-semibold">Смены к выплате · {summary.unpaid.length}</summary>
        {summary.unpaid.length > 0 ? (
          <ul className="mt-1 divide-y divide-hairline">
            {summary.unpaid.map((shift) => (
              <ShiftRow key={shift.id} shift={shift} userId={worker.user_id} tz={tz} now={now} />
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-sm text-muted">Невыплаченных смен нет.</p>
        )}
        <form action={addHours} className="mt-3 flex flex-wrap items-end gap-3 border-t border-hairline pt-3">
          <input type="hidden" name="user_id" value={worker.user_id} />
          <p className="w-full text-sm text-muted">Добавить часы без времени начала и конца</p>
          <label>
            <span className={label}>Часы</span>
            <input name="hours" required inputMode="decimal" pattern="[0-9]{1,2}([.,][0-9]{1,2})?" placeholder="3 или 1,5" className={`${adminInput} w-28`} />
          </label>
          <label>
            <span className={label}>День (пусто — сегодня)</span>
            <input type="date" name="date" className={adminInput} />
          </label>
          <label className="min-w-40 flex-1">
            <span className={label}>За что (необязательно)</span>
            <input name="note" maxLength={200} placeholder="например, уборка на Mannerheimintie" className={adminInput} />
          </label>
          <SubmitButton className={adminBtnPrimary}>Добавить часы</SubmitButton>
        </form>
        <form action={saveShift} className="mt-3 flex flex-wrap items-end gap-3 border-t border-hairline pt-3">
          <input type="hidden" name="user_id" value={worker.user_id} />
          <p className="w-full text-sm text-muted">Или добавить смену со временем начала и конца (время по Хельсинки)</p>
          <label>
            <span className={label}>Начало</span>
            <input type="datetime-local" name="started" required className={adminInput} />
          </label>
          <label>
            <span className={label}>Конец</span>
            <input type="datetime-local" name="ended" required className={adminInput} />
          </label>
          <SubmitButton className={adminBtn}>Добавить</SubmitButton>
        </form>
      </details>

      {history.length > 0 && (
        <details className="mt-3 border-t border-hairline pt-3">
          <summary className="cursor-pointer text-[15px] font-semibold">История выплат · {history.length}</summary>
          <ul className="mt-2 divide-y divide-hairline text-[15px]">
            {history.slice(0, 12).map((payout, index) => (
              <li key={payout.paidAt} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-2.5">
                <span>
                  {fmtDateTime(payout.paidAt)} <span className="text-muted">· смен: {payout.shifts}</span>
                </span>
                <span className="flex items-center gap-3">
                  <span className="font-semibold tabular-nums">
                    {fmtWorked(payout.minutes)} <span className="font-normal text-muted">= {fmtDecimalHours(payout.minutes)} ч</span>
                  </span>
                  {index === 0 && (
                    <form action={undoPayout}>
                      <input type="hidden" name="user_id" value={worker.user_id} />
                      <input type="hidden" name="paid_at" value={payout.paidAt} />
                      <SubmitButton className={adminBtn} pendingLabel="Возвращаю…" title="Обнулили по ошибке: вернуть эти смены в счёт к выплате">
                        Вернуть в счёт
                      </SubmitButton>
                    </form>
                  )}
                </span>
              </li>
            ))}
          </ul>
        </details>
      )}

      <details className="mt-3 border-t border-hairline pt-3" open={open || undefined}>
        <summary className="cursor-pointer text-[15px] font-semibold">Доступ, пароль, удаление</summary>
        <form action={updateStaffAccount} className="mt-3 grid gap-4 lg:grid-cols-2">
          <input type="hidden" name="user_id" value={worker.user_id} />
          <div className="grid content-start gap-4">
            <label>
              <span className={label}>Имя</span>
              <input name="name" required maxLength={60} defaultValue={worker.name} className={adminInput} />
            </label>
            <label className="flex items-center gap-2.5 text-[15px]">
              <input type="checkbox" name="is_active" defaultChecked={worker.is_active} className={check} /> Аккаунт включён (может входить)
            </label>
          </div>
          <AccessFields worker={worker} cleaners={cleaners} />
          <div className="lg:col-span-2">
            <SubmitButton className={adminBtnPrimary}>Сохранить доступ</SubmitButton>
          </div>
        </form>

        <div className="mt-4 flex flex-wrap items-end justify-between gap-4 border-t border-hairline pt-4">
          <form action={setStaffPassword} className="flex flex-wrap items-end gap-3" autoComplete="off">
            <input type="hidden" name="user_id" value={worker.user_id} />
            <label>
              <span className={label}>Новый пароль (от {MIN_PASSWORD} символов)</span>
              <input name="password" required minLength={MIN_PASSWORD} autoComplete="new-password" spellCheck={false} className={`${adminInput} w-56`} />
            </label>
            <SubmitButton className={adminBtn}>Сменить пароль</SubmitButton>
          </form>
          <details className="relative">
            <summary className={`${adminBtnDanger} ${summaryReset}`}>Удалить аккаунт…</summary>
            <div className={popover}>
              <p className="text-sm">
                Удалить «{worker.name}» вместе со всеми сменами и историей выплат? Вернуть будет нельзя. Чтобы просто закрыть вход,
                снимите галочку «Аккаунт включён».
              </p>
              <form action={deleteStaffAccount} className="mt-3">
                <input type="hidden" name="user_id" value={worker.user_id} />
                <SubmitButton className={adminBtnDanger} pendingLabel="Удаляю…">
                  Да, удалить навсегда
                </SubmitButton>
              </form>
            </div>
          </details>
        </div>
      </details>
    </li>
  );
}
