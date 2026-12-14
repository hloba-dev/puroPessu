import {describe, expect, it} from 'vitest';
import {fmtDecimalHours, fmtWorked, fromLocalInput, payouts, shiftMinutes, summarize, toLocalInput, type Shift} from '@/lib/staff/hours';
import {isValidLogin, normalizeLogin, staffEmail} from '@/lib/staff/login';

const TZ = 'Europe/Helsinki';
const shift = (id: string, started_at: string, ended_at: string | null, paid_at: string | null = null): Shift => ({id, started_at, ended_at, paid_at});

describe('shiftMinutes / fmtWorked', () => {
  it('counts whole minutes actually worked', () => {
    expect(shiftMinutes(shift('a', '2026-11-30T07:12:10Z', '2026-11-30T15:40:50Z'), 0)).toBe(508);
    expect(fmtWorked(508)).toBe('8 ч 28 мин');
  });

  it('counts a running shift up to now and never goes negative', () => {
    const now = Date.parse('2026-11-30T09:00:00Z');
    expect(shiftMinutes(shift('a', '2026-11-30T07:30:00Z', null), now)).toBe(90);
    expect(shiftMinutes(shift('a', '2026-11-30T10:00:00Z', null), now)).toBe(0);
  });

  it('formats short, round and long times', () => {
    expect(fmtWorked(0)).toBe('0 мин');
    expect(fmtWorked(40)).toBe('40 мин');
    expect(fmtWorked(480)).toBe('8 ч');
    expect(fmtWorked(425)).toBe('7 ч 05 мин');
    expect(fmtDecimalHours(450)).toBe('7,5');
  });
});

describe('summarize', () => {
  // 12:00 in Helsinki (UTC+2 in winter)
  const now = Date.parse('2026-11-30T10:00:00Z');
  const shifts = [
    shift('paid', '2026-11-20T07:00:00Z', '2026-11-20T15:00:00Z', '2026-11-25T10:00:00Z'),
    shift('yesterday', '2026-11-29T07:00:00Z', '2026-11-29T11:30:00Z'),
    shift('morning', '2026-11-30T06:00:00Z', '2026-11-30T08:00:00Z'),
    shift('running', '2026-11-30T09:00:00Z', null)
  ];

  it('adds up what is not paid yet, the running shift included', () => {
    const s = summarize(shifts, now, TZ);
    expect(s.open?.id).toBe('running');
    expect(s.unpaid.map((x) => x.id)).toEqual(['running', 'morning', 'yesterday']);
    expect(s.unpaidMin).toBe(270 + 120 + 60);
    expect(s.todayMin).toBe(120 + 60);
  });

  it('starts from zero after a payout', () => {
    const s = summarize([shifts[0]], now, TZ);
    expect(s).toMatchObject({open: null, unpaid: [], unpaidMin: 0, todayMin: 0});
  });

  it('puts a shift that started just after local midnight on the new day', () => {
    // 00:30 Helsinki on Nov 30 is still Nov 29 in UTC
    const s = summarize([shift('night', '2026-11-29T22:30:00Z', '2026-11-29T23:30:00Z')], now, TZ);
    expect(s.todayMin).toBe(60);
  });
});

describe('payouts', () => {
  it('groups paid shifts by the moment of the payout, newest first', () => {
    const list = payouts([
      shift('a', '2026-11-01T07:00:00Z', '2026-11-01T09:00:00Z', '2026-11-10T10:00:00.000Z'),
      shift('b', '2026-11-02T07:00:00Z', '2026-11-02T10:00:00Z', '2026-11-10T10:00:00+00:00'),
      shift('c', '2026-11-12T07:00:00Z', '2026-11-12T08:00:00Z', '2026-11-20T10:00:00Z'),
      shift('unpaid', '2026-11-21T07:00:00Z', '2026-11-21T08:00:00Z')
    ]);
    expect(list).toEqual([
      {paidAt: '2026-11-20T10:00:00.000Z', minutes: 60, shifts: 1},
      {paidAt: '2026-11-10T10:00:00.000Z', minutes: 300, shifts: 2}
    ]);
  });
});

describe('datetime-local fields', () => {
  it('round-trips Helsinki wall-clock time, in winter and in summer', () => {
    expect(fromLocalInput('2026-11-30T09:15', TZ)).toBe('2026-11-30T07:15:00.000Z');
    expect(fromLocalInput('2026-07-01T09:15', TZ)).toBe('2026-07-01T06:15:00.000Z');
    expect(toLocalInput('2026-11-30T07:15:00Z', TZ)).toBe('2026-11-30T09:15');
  });

  it('refuses what is not a date', () => {
    expect(fromLocalInput('', TZ)).toBeNull();
    expect(fromLocalInput('завтра', TZ)).toBeNull();
    expect(fromLocalInput('2026-11-30T25:00', TZ)).toBeNull();
  });
});

describe('worker logins', () => {
  it('normalizes and validates', () => {
    expect(normalizeLogin('  Anna.K ')).toBe('anna.k');
    expect(isValidLogin('anna')).toBe(true);
    expect(isValidLogin('an')).toBe(false);
    expect(isValidLogin('анна')).toBe(false);
    expect(isValidLogin('anna@x')).toBe(false);
    expect(staffEmail('Anna')).toBe('anna@staff.puropesu.fi');
  });
});

describe('hours added by hand', () => {
  it('reads hours typed with a comma or a dot and refuses nonsense', async () => {
    const {parseHours} = await import('@/lib/staff/hours');
    expect(parseHours('3')).toBe(180);
    expect(parseHours('1,5')).toBe(90);
    expect(parseHours('0.25')).toBe(15);
    for (const bad of ['', '0', '-2', '25', 'три', '1.234']) expect(parseHours(bad), bad).toBeNull();
  });

  it('places the entry on the chosen day with exactly the given length, never in the future', async () => {
    const {manualShiftTimes} = await import('@/lib/staff/hours');
    const now = Date.parse('2026-12-14T15:30:00Z');
    // today: the entry ends now
    const today = manualShiftTimes(180, '2026-12-14', now, TZ)!;
    expect(today.endedAt).toBe('2026-12-14T15:30:00.000Z');
    expect(shiftMinutes({started_at: today.startedAt, ended_at: today.endedAt}, now)).toBe(180);
    // an earlier day: it stays on that local day
    const earlier = manualShiftTimes(90, '2026-12-10', now, TZ)!;
    expect(toLocalInput(earlier.startedAt, TZ).slice(0, 10)).toBe('2026-12-10');
    expect(shiftMinutes({started_at: earlier.startedAt, ended_at: earlier.endedAt}, now)).toBe(90);
    expect(manualShiftTimes(60, '2026-12-15', now, TZ)).toBeNull();
    expect(manualShiftTimes(60, 'завтра', now, TZ)).toBeNull();
  });
});
