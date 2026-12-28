import type {Master} from '@/lib/admin/masters';

/** Which cleaner the booking belongs to: only the workers linked to that cleaner see it at /staff. */
export function MasterSelect({
  masters,
  value,
  onChange,
  allowAny = false
}: {
  masters: Master[];
  value: string;
  onChange: (value: string) => void;
  /** offer "the first free one" */
  allowAny?: boolean;
}) {
  const chosen = masters.find((m) => String(m.id) === value);
  return (
    <div className="max-w-md">
      <label>
        <span className="mb-1 block text-sm text-muted">Мастер (кто увидит бронь у себя)</span>
        <select
          name="staff_id"
          className="field min-h-10 rounded-lg px-3 py-2 text-sm"
          value={value}
          onChange={(e) => onChange(e.target.value)}
        >
          {allowAny && <option value="">Любой свободный</option>}
          {masters.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
              {m.isActive ? '' : ' (не активен)'}
            </option>
          ))}
        </select>
      </label>
      {chosen && (
        <p className={`mt-1 text-sm ${chosen.viewers.length ? 'text-muted' : 'text-warn'}`}>
          {chosen.viewers.length
            ? `Бронь увидит: ${chosen.viewers.join(', ')}.`
            : 'Бронь пока никто не увидит: в «Работниках» привяжите к этому мастеру аккаунт и включите «Видит свои брони».'}
        </p>
      )}
    </div>
  );
}
