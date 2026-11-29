import {setOwnBookingStatus} from '@/app/staff/actions';
import {SubmitButton} from '@/components/admin/SubmitButton';
import {adminBtnDanger, adminBtnPrimary} from '@/components/admin/ui';

const summaryReset = 'cursor-pointer list-none [&::-webkit-details-marker]:hidden';

function Action({id, status, className, children}: {id: string; status: string; className: string; children: string}) {
  return (
    <form action={setOwnBookingStatus}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="status" value={status} />
      <SubmitButton className={className}>{children}</SubmitButton>
    </form>
  );
}

/** A worker's buttons on their own booking: the next step, and cancelling behind a second tap. */
export function StaffBookingActions({id, status}: {id: string; status: string}) {
  if (status !== 'pending' && status !== 'confirmed') return null;
  return (
    <div className="flex flex-wrap items-start gap-2">
      {status === 'pending' && (
        <Action id={id} status="confirmed" className={`${adminBtnPrimary} min-h-11`}>
          ✓ Подтвердить
        </Action>
      )}
      {status === 'confirmed' && (
        <Action id={id} status="done" className={`${adminBtnPrimary} min-h-11`}>
          ✓ Выполнена
        </Action>
      )}
      <details>
        <summary className={`${adminBtnDanger} ${summaryReset} min-h-11`}>Отменить…</summary>
        <div className="mt-2 max-w-72 rounded-xl border border-hairline bg-surface p-4">
          <p className="text-sm">Отменить эту бронь? Клиент получит письмо об отмене.</p>
          <div className="mt-3">
            <Action id={id} status="cancelled" className={adminBtnDanger}>
              Да, отменить бронь
            </Action>
          </div>
        </div>
      </details>
    </div>
  );
}
