import type {ReactNode} from 'react';
import {staffSignOut} from '@/app/staff/actions';
import {requireStaff, seesBookings} from '@/lib/staff/auth';
import {StaffNav} from '@/components/staff/StaffNav';

// every worker page depends on the session cookie
export const dynamic = 'force-dynamic';

export default async function StaffPanelLayout({children}: {children: ReactNode}) {
  const {account} = await requireStaff();
  // cleaning bookings are given to the account itself, so the tab is there for every worker
  const tabs = [
    {href: '/staff', label: 'Смена'},
    ...(seesBookings(account) ? [{href: '/staff/bookings', label: 'Брони'}] : []),
    {href: '/staff/cleaning', label: 'Уборка'}
  ];

  return (
    <div className="mx-auto min-h-svh max-w-3xl px-4 pb-[calc(2.5rem+env(safe-area-inset-bottom))] sm:px-6">
      <header className="flex items-center justify-between gap-3 py-4">
        <p className="min-w-0 truncate text-lg font-bold">
          Puro <span className="font-normal text-muted">· {account.name}</span>
        </p>
        <form action={staffSignOut}>
          <button type="submit" className="min-h-10 rounded-lg px-3 text-sm font-semibold text-muted hover:text-text">
            Выйти
          </button>
        </form>
      </header>
      {tabs.length > 1 && <StaffNav tabs={tabs} />}
      <main id="content" className="pt-5">
        {children}
      </main>
    </div>
  );
}
