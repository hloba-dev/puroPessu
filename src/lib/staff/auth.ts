import 'server-only';
import {redirect} from 'next/navigation';
import {isSupabaseConfigured} from '@/lib/supabase/env';
import type {Tables} from '@/lib/supabase/database.types';
import {createAuthClient} from '@/lib/supabase/server';
import {createServiceClient, hasServiceRole} from '@/lib/supabase/service';

export type StaffAccount = Tables<'staff_accounts'>;

/** The worker area needs the database: there is no demo mode for it. */
export const isStaffAreaConfigured = isSupabaseConfigured && hasServiceRole;

async function session() {
  if (!isStaffAreaConfigured) return null;
  const supabase = await createAuthClient();
  const {
    data: {user}
  } = await supabase.auth.getUser();
  if (!user) return null;
  // RLS hides `staff_accounts` from workers: the row is read with the service role, strictly by the session's user id
  const {data: account} = await createServiceClient().from('staff_accounts').select('*').eq('user_id', user.id).maybeSingle();
  return {supabase, user, account: account?.is_active ? account : null};
}

/** The signed-in worker with an active account; otherwise null. */
export async function getStaff() {
  const current = await session();
  return current?.account ? {user: current.user, account: current.account} : null;
}

/** Gate for every worker page and Server Action. */
export async function requireStaff() {
  const current = await session();
  if (!current) redirect('/staff/login');
  if (!current.account) {
    // the owner looking at the worker area keeps the admin session and lands on the workers page
    const {data: admin} = await current.supabase.from('admins').select('user_id').eq('user_id', current.user.id).maybeSingle();
    if (admin) redirect('/admin/staff');
    // signed in, but the account is gone or switched off: end the session so the login form is usable again
    await current.supabase.auth.signOut();
    redirect('/staff/login?error=no_access');
  }
  return {supabase: current.supabase, user: current.user, account: current.account};
}

/** May this account work with bookings at all? Needs the permission and a cleaner to whom the bookings belong. */
export const seesBookings = (account: StaffAccount) => account.can_view_bookings && account.staff_id !== null;
export const createsBookings = (account: StaffAccount) => seesBookings(account) && account.can_create_bookings;
export const setsStatus = (account: StaffAccount) => seesBookings(account) && account.can_set_status;
