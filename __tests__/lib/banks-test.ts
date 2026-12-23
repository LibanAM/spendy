import { bankStatuses, whenLabel } from '@/lib/banks';
import type { Account } from '@/lib/types';

const acct = (id: string, extra: Partial<Account> = {}): Account => ({
  id, institution: id, name: 'Current', account_type: 'current', masked_identifier: null, balance: null, last_synced_at: null,
  consent_renewal_due: null, connection_status: null, connection_expires_at: null, ...extra,
});
const today = '2026-12-22';
const one = (extra: Partial<Account>) => bankStatuses([acct('Bank', extra)], today)[0];

describe('bankStatuses', () => {
  it('is fine with no date, or a date more than 10 days off', () => {
    expect(one({})).toMatchObject({ kind: 'ok', due: null });
    expect(one({ consent_renewal_due: '2027-01-02T00:00:00Z' })).toMatchObject({ kind: 'ok', due: '2027-01-02', days: null });
  });
  it('is due soon from 10 days before', () => {
    expect(one({ consent_renewal_due: '2027-01-01' })).toMatchObject({ kind: 'soon', days: 10 });
    expect(one({ consent_renewal_due: '2026-12-23' })).toMatchObject({ kind: 'soon', days: 1 });
  });
  it('has stopped once the date passes, since that date', () => {
    expect(one({ consent_renewal_due: '2026-12-22' })).toMatchObject({ kind: 'stopped', since: '2026-12-22' });
    expect(one({ consent_renewal_due: '2026-12-01' })).toMatchObject({ kind: 'stopped', since: '2026-12-01' });
  });
  it('has stopped when Endute says so, since the best date it knows', () => {
    expect(one({ connection_status: 'expired', connection_expires_at: '2026-12-10T00:00:00Z', last_synced_at: '2026-12-11T00:00:00Z' })).toMatchObject({ kind: 'stopped', since: '2026-12-10' });
    expect(one({ connection_status: 'suspended', last_synced_at: '2026-12-11T09:00:00Z' })).toMatchObject({ kind: 'stopped', since: '2026-12-11' });
    expect(one({ connection_status: 'suspended' })).toMatchObject({ kind: 'stopped', since: null });
    expect(one({ connection_status: 'linked', consent_renewal_due: '2027-03-01' }).kind).toBe('ok');
  });
  it('groups accounts by bank, keeping the first as the one with the button', () => {
    const banks = bankStatuses(
      [
        acct('a1', { institution: 'Lloyds', consent_renewal_due: '2026-12-30' }),
        acct('a2', { institution: 'Lloyds', consent_renewal_due: '2026-12-26' }),
        acct('a3', { institution: 'Lloyds', consent_renewal_due: null }),
        acct('b1', { institution: 'Monzo' }),
        acct('b2', { institution: 'Monzo', consent_renewal_due: '2027-02-01' }),
      ],
      today,
    );
    expect(banks).toEqual([
      { institution: 'Lloyds', kind: 'soon', due: '2026-12-26', days: 4, since: null, firstAccountId: 'a1' },
      { institution: 'Monzo', kind: 'ok', due: '2027-02-01', days: null, since: null, firstAccountId: 'b1' },
    ]);
  });
});

describe('whenLabel', () => {
  it('reads naturally', () => {
    expect(whenLabel(1)).toBe('tomorrow');
    expect(whenLabel(6)).toBe('in 6 days');
  });
});
