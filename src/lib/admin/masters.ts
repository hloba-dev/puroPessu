import 'server-only';
import type {requireAdmin} from './auth';

/** A cleaner a booking can be given to, and the workers who see that cleaner's bookings at /staff. */
export interface Master {
  id: number;
  name: string;
  isActive: boolean;
  viewers: string[];
}

export async function getMasters(supabase: Awaited<ReturnType<typeof requireAdmin>>['supabase']): Promise<Master[]> {
  const [staff, accounts] = await Promise.all([
    supabase.from('staff').select('id, name, is_active').order('id'),
    supabase.from('staff_accounts').select('name, staff_id').eq('is_active', true).eq('can_view_bookings', true)
  ]);
  if (staff.error) console.error('[admin] loading cleaners failed', staff.error);
  return (staff.data ?? []).map((s) => ({
    id: s.id,
    name: s.name,
    isActive: s.is_active,
    viewers: (accounts.data ?? []).filter((a) => a.staff_id === s.id).map((a) => a.name)
  }));
}
