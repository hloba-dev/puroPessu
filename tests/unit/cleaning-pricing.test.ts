import {describe, expect, it} from 'vitest';
import {CLEANING_HOURLY_CENTS, estimateCleaning} from '@/lib/cleaning/pricing';
import {cleaningFields, cleaningQuickFields} from '@/lib/cleaning/schema';
import {vatFaq, vatText} from '@/lib/format';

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

  it('takes a request of the first screen without a name, but never without a phone', () => {
    expect(cleaningFields.safeParse({...short, name: ''}).success).toBe(false);
    expect(cleaningQuickFields.safeParse({...short, name: ''}).success).toBe(true);
    expect(cleaningQuickFields.safeParse({...short, name: '', phone: ''}).success).toBe(false);
  });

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

describe('copy about VAT', () => {
  const text = 'Hinta on lopullinen.[[vat: Hinnat sisältävät arvonlisäveron.]]';

  it('is dropped until the company is registered for VAT', () => {
    expect(vatText(text, false)).toBe('Hinta on lopullinen.');
    expect(vatText(text, true)).toBe('Hinta on lopullinen. Hinnat sisältävät arvonlisäveron.');
  });

  it('removes a question that is only about VAT', () => {
    const faq = [{q: 'A?', a: 'B.[[vat: C.]]'}, {q: '[[vat:VAT?]]', a: '[[vat:Yes.]]'}];
    expect(vatFaq(faq, false)).toEqual([{q: 'A?', a: 'B.'}]);
    expect(vatFaq(faq, true)).toHaveLength(2);
  });
});
