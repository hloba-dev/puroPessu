'use client';

import Link from 'next/link';
import {usePathname} from 'next/navigation';

/** Two big tabs under the header: easy to hit with a thumb. */
export function StaffNav({tabs}: {tabs: {href: string; label: string}[]}) {
  const pathname = usePathname();
  return (
    <nav aria-label="Разделы" className="grid auto-cols-fr grid-flow-col gap-1 rounded-xl bg-text/6 p-1">
      {tabs.map((tab) => {
        const active = tab.href === '/staff' ? pathname === '/staff' : pathname.startsWith(tab.href);
        return (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={active ? 'page' : undefined}
            className={`flex min-h-11 items-center justify-center rounded-lg text-[15px] font-semibold ${
              active ? 'bg-surface text-text shadow-[0_1px_0_rgba(255,255,255,.08)_inset]' : 'text-muted hover:text-text'
            }`}
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
