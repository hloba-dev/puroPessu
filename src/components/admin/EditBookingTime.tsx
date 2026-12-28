'use client';

import {useCallback, useState} from 'react';
import {getBookingAvailability} from '@/app/admin/actions';
import type {Master} from '@/lib/admin/masters';
import {MasterSelect} from './MasterSelect';
import {ManualTimePicker} from './ManualTimePicker';
import {adminBtn} from './ui';

/**
 * The cleaner and the time of a booking on its edit form. Closed, nothing is posted and the time stays as it is; opened,
 * it is the calendar of the manual booking form, with the booking's own time counted as free.
 */
export function EditBookingTime({
  bookingId,
  durationMin,
  day,
  current,
  masters,
  currentStaffId,
  openAtStart = false
}: {
  bookingId: string;
  durationMin: number;
  /** the booking's day in the business time zone, YYYY-MM-DD */
  day: string;
  /** the current time, as text */
  current: string;
  masters: Master[];
  currentStaffId: number;
  openAtStart?: boolean;
}) {
  const [open, setOpen] = useState(openAtStart);
  const [staffId, setStaffId] = useState(String(currentStaffId));
  const load = useCallback((duration: number) => getBookingAvailability(bookingId, duration, Number(staffId)), [bookingId, staffId]);

  return (
    <div>
      {masters.length > 0 && (
        <div className="mb-5">
          <MasterSelect masters={masters} value={staffId} onChange={setStaffId} />
        </div>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <p>
          Сейчас: <strong>{current}</strong>
        </p>
        <button type="button" className={adminBtn} onClick={() => setOpen((value) => !value)} aria-expanded={open}>
          {open ? 'Оставить это время' : 'Выбрать другое время'}
        </button>
      </div>
      {open && (
        <div className="mt-5">
          <ManualTimePicker durationMin={durationMin} load={load} initialDay={day} />
          <p className="mt-3 text-sm text-muted">
            Время самой брони показано свободным. Можно выбрать и время вне рабочих часов. Длительность и цена не меняются.
          </p>
        </div>
      )}
    </div>
  );
}
