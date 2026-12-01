import {describe, expect, it} from 'vitest';
import {CLEANING_HOURLY_CENTS, estimateCleaning} from '@/lib/cleaning/pricing';
import {cleaningFields} from '@/lib/cleaning/schema';

describe('indicative price of a home cleaning', () => {
  it('rounds the hours up to half an hour and never goes under the shortest visit', () => {
    expect(estimateCleaning('regular', 20)).toEqual({hours: 2, cents: 9600});
    expect(estimateCleaning('regular', 56)?.hours).toBe(3);
    expect(estimateCleaning('deep', 60)?.hours).toBe(5.5);
    expect(estimateCleaning('move_out', 40)?.hours).toBe(4.5);
  });

  it('prices the hours at the hourly rate, in whole euros', () => {
    const estimate = estimateCleaning('regular', 80)!;
    expect(estimate.cents).toBe(Math.round((estimate.hours * CLEANING_HOURLY_CENTS) / 100) * 100);
    expect(estimate.cents % 100).toBe(0);
  });

  it('gives no figure when there is nothing to estimate from', () => {
    expect(estimateCleaning('other', 60)).toBeNull();
    expect(estimateCleaning('regular', 0)).toBeNull();
    expect(estimateCleaning('regular', Number.NaN)).toBeNull();
  });
});

describe('callback form of the cleaning site', () => {
  const short = {name: 'Testi Asiakas', phone: '040 123 4567', email: '', cleaningType: 'regular', area: '56', rooms: '', street: '', postalCode: '', city: '', preferredDate: '', notes: '', privacy: true};

  it('needs only the name, the phone, the type and the floor area', () => {
    expect(cleaningFields.safeParse(short).success).toBe(true);
    expect(cleaningFields.safeParse({...short, area: ''}).success).toBe(false);
    expect(cleaningFields.safeParse({...short, phone: ''}).success).toBe(false);
  });

  it('still checks a postal code that was typed', () => {
    expect(cleaningFields.safeParse({...short, postalCode: '00100'}).success).toBe(true);
    expect(cleaningFields.safeParse({...short, postalCode: '0010'}).success).toBe(false);
  });
});
