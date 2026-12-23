import { matchCleared, type BankEntry, type PendingChoice } from '@shared/pending';

const entry = (id: string, over: Partial<BankEntry> = {}): BankEntry => ({
  id, booking_date: '2026-12-23', amount: -600, description: 'ADMIRAL INSURANCE CARDIFF', counterparty: null, merchant_name: 'Admiral', ...over,
});
const choice = (id: string, over: Partial<PendingChoice> = {}): PendingChoice => ({
  ...entry(id), category_id: 'bills', category_locked: false, is_transfer: false, transfer_locked: false, spread_months: 12, just_gone: false, ...over,
});
const match = (choices: PendingChoice[], arrivals: BankEntry[]) => [...matchCleared(choices, arrivals)].map(([id, c]) => `${c.id}→${id}`);

describe('moving choices from a pending payment to its final version', () => {
  it('finds the same payee and amount, a few days later and named a little differently', () => {
    expect(match([choice('p')], [entry('b', { booking_date: '2026-12-26' })])).toEqual(['p→b']);
    const bare = { merchant_name: null, description: 'CARD PAYMENT TO ADMIRAL 0044' };
    expect(match([choice('p', bare)], [entry('b', { description: 'ADMIRAL INS CD', merchant_name: null })])).toEqual(['p→b']);
    // Names too short to compare word by word still match when they are the same.
    expect(match([choice('p', { merchant_name: 'AA', description: 'X1' })], [entry('b', { merchant_name: 'AA', description: 'Y2' })])).toEqual(['p→b']);
  });

  it('allows a small change in the amount, as with another currency, but only for the same payee', () => {
    expect(match([choice('p')], [entry('b', { amount: -611.4 })])).toEqual(['p→b']);
    expect(match([choice('p')], [entry('b', { amount: -640 })])).toEqual([]);
    expect(match([choice('p')], [entry('b', { amount: 600 })])).toEqual([]);
    expect(match([choice('p', { just_gone: true })], [entry('b', { amount: -611.4, merchant_name: 'Aviva', description: 'AVIVA' })])).toEqual([]);
  });

  it('does not take words about how it was paid for the payee', () => {
    const card = (shop: string) => ({ merchant_name: null, description: `CARD PAYMENT TO ${shop}` });
    expect(match([choice('p', card('TESCO'))], [entry('b', { ...card('SHELL'), amount: -599 })])).toEqual([]);
    expect(match([choice('p', card('TESCO'))], [entry('b', card('SHELL'))])).toEqual([]);
  });

  it('accepts another name only for the one payment that took its place in the same sync', () => {
    const renamed = entry('b', { merchant_name: 'EUI Limited', description: 'EUI LTD' });
    expect(match([choice('p', { just_gone: true })], [renamed, entry('c', { amount: -20, merchant_name: 'Costa', description: 'COSTA' })])).toEqual(['p→b']);
    expect(match([choice('p')], [renamed])).toEqual([]); // it went a while ago: too weak
    expect(match([choice('p', { just_gone: true })], [renamed, entry('c', { merchant_name: 'Rent', description: 'RENT' })])).toEqual([]); // could be either
  });

  it('ignores payments more than 10 days away', () => {
    expect(match([choice('p')], [entry('b', { booking_date: '2027-01-02' })])).toEqual(['p→b']);
    expect(match([choice('p')], [entry('b', { booking_date: '2027-01-03' })])).toEqual([]);
  });

  it('knows the same pending payment when the bank lists it again, whatever its date', () => {
    expect(match([choice('p')], [entry('b'), entry('p', { booking_date: '2027-01-20' })])).toEqual(['p→p']);
  });

  it('uses each payment and each choice once: the surest first, then the closest date', () => {
    const p1 = choice('p1', { booking_date: '2026-12-20' });
    const p2 = choice('p2', { booking_date: '2026-12-23', spread_months: 6 });
    expect(match([p1, p2], [entry('b2', { booking_date: '2026-12-24' }), entry('b1', { booking_date: '2026-12-21' })]).sort()).toEqual(['p1→b1', 'p2→b2']);
    // The exact amount beats a near one that is closer in time.
    expect(match([choice('p')], [entry('near', { amount: -601 }), entry('exact', { booking_date: '2026-12-27' })])).toEqual(['p→exact']);
    expect(match([p1, p2], [entry('b')])).toEqual(['p2→b']);
  });
});
