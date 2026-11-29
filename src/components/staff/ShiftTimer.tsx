'use client';

import {useEffect, useState} from 'react';

const pad = (n: number) => String(n).padStart(2, '0');

/**
 * Running time of the open shift, ticking every second. The first render uses the server's clock
 * (`serverNow`) so the page and the browser agree; after that the browser's clock, corrected by the
 * difference between the two, drives the count — a phone with a wrong clock still shows the right time.
 */
export function ShiftTimer({startedAt, serverNow}: {startedAt: string; serverNow: number}) {
  const [now, setNow] = useState(serverNow);

  useEffect(() => {
    const skew = serverNow - Date.now();
    const tick = () => setNow(Date.now() + skew);
    const timer = setInterval(tick, 1000);
    // a phone that was asleep catches up as soon as the page is visible again
    document.addEventListener('visibilitychange', tick);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [serverNow]);

  const seconds = Math.max(0, Math.floor((now - Date.parse(startedAt)) / 1000));
  return (
    <span role="timer" aria-live="off" className="tabular-nums">
      {pad(Math.floor(seconds / 3600))}:{pad(Math.floor((seconds % 3600) / 60))}:{pad(seconds % 60)}
    </span>
  );
}
