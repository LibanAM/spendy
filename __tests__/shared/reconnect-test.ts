import {
  banksFrom, connectionFor, dueReminders, inDaytime, isStopped, reminderMessage, stageFor, type Bank, type Reminder, type SentReminder,
} from '@shared/reconnect';

const acct = (institution: string, due: string | null) => ({ id: `${institution}-${due}`, institution, consent_renewal_due: due }) as never;
const conn = (institution: string, status: string) => ({ id: institution + status, institution, status, expires_at: null, sandbox: false });
const bank = (institution: string, due: string | null, stopped = false): Bank => ({ institution, due, stopped });

describe('when reminders may be sent', () => {
  it('only between 9am and 8pm', () => {
    expect([8, 9, 12, 19, 20, 23].map(inDaytime)).toEqual([false, true, true, true, false, false]);
  });
});

describe('bank connections', () => {
  it('knows which statuses mean syncing has stopped', () => {
    expect(['expired', 'suspended'].map(isStopped)).toEqual([true, true]);
    expect(['linked', 'error', null, undefined].map(isStopped)).toEqual([false, false, false, false]);
  });

  it('finds a bank by name ignoring case, preferring one that has stopped', () => {
    const list = [conn('Lloyds', 'linked'), conn('LLOYDS ', 'expired'), conn('Monzo', 'linked')];
    expect(connectionFor(list, 'lloyds')?.status).toBe('expired');
    expect(connectionFor(list, 'Monzo')?.status).toBe('linked');
    expect(connectionFor(list, 'Amex')).toBeUndefined();
  });

  it('makes one entry per bank, with the earliest renewal date', () => {
    const accounts = [
      acct('Lloyds', '2026-12-28T10:00:00Z'),
      acct('Lloyds', '2026-12-26T09:00:00Z'), // earlier: wins
      acct('Lloyds', '2027-01-30T09:00:00Z'), // later: ignored
      acct('Lloyds', null), // no date: ignored
      acct('Monzo', null),
      acct('Monzo', '2027-02-01T00:00:00Z'), // first one had no date
      acct('Revolut', '2026-12-20T00:00:00Z'),
    ];
    const banks = banksFrom(accounts, [conn('Revolut', 'suspended'), conn('Monzo', 'linked')]);
    expect(banks).toEqual([
      { institution: 'Lloyds', due: '2026-12-26', stopped: false },
      { institution: 'Monzo', due: '2027-02-01', stopped: false },
      { institution: 'Revolut', due: '2026-12-20', stopped: true },
    ]);
  });
});

describe('where a bank is in its 90 days', () => {
  const today = '2026-12-22';
  const stage = (due: string | null, stopped = false) => stageFor(bank('X', due, stopped), today);

  it('says nothing until 10 days before', () => {
    expect(stage(null)).toBeNull(); // never expires
    expect(stage('2027-01-15')).toBeNull(); // 24 days
    expect(stage('2027-01-02')).toBeNull(); // 11 days
  });
  it('moves through 10, 3 and 1 days before', () => {
    expect(stage('2027-01-01')).toBe('d10'); // 10 days
    expect(stage('2026-12-26')).toBe('d10'); // 4 days
    expect(stage('2026-12-25')).toBe('d3'); // 3 days
    expect(stage('2026-12-24')).toBe('d3'); // 2 days
    expect(stage('2026-12-23')).toBe('d1'); // tomorrow
  });
  it('has stopped when the date has passed or Endute says so', () => {
    expect(stage('2026-12-22')).toBe('stopped'); // today
    expect(stage('2026-12-20')).toBe('stopped');
    expect(stage('2027-03-01', true)).toBe('stopped');
    expect(stage(null, true)).toBe('stopped');
  });
});

describe('which reminders to send', () => {
  const today = '2026-12-22';
  const sent = (institution: string, cycle: string, stage: string, at = '2026-12-21T12:00:00Z'): SentReminder => ({ institution, cycle, stage, last_sent_at: at });
  const stages = (banks: Bank[], already: SentReminder[]) => dueReminders(banks, already, today).map((r) => `${r.bank.institution}:${r.stage}:${r.cycle}`);

  it('sends each stage once per renewal date', () => {
    const lloyds = bank('Lloyds', '2026-12-28'); // 6 days: the 10 day stage
    expect(stages([lloyds], [])).toEqual(['Lloyds:d10:2026-12-28']);
    expect(stages([lloyds], [sent('Lloyds', '2026-12-28', 'd10')])).toEqual([]);
    // A reminder from an earlier 90 days, or for another bank, does not count.
    expect(stages([lloyds], [sent('Lloyds', '2026-09-28', 'd10'), sent('Monzo', '2026-12-28', 'd10')])).toEqual(['Lloyds:d10:2026-12-28']);
  });
  it('skips banks that are fine', () => {
    expect(stages([bank('Monzo', '2027-02-01'), bank('Amex', null)], [])).toEqual([]);
  });
  it('sends the stage you are in, even if an earlier one was never sent', () => {
    expect(stages([bank('Lloyds', '2026-12-23')], [sent('Lloyds', '2026-12-23', 'd10')])).toEqual(['Lloyds:d1:2026-12-23']);
  });
  it('repeats a stopped bank every 3 days', () => {
    const revolut = bank('Revolut', '2026-12-18');
    expect(stages([revolut], [])).toEqual(['Revolut:stopped:2026-12-18']);
    expect(stages([revolut], [sent('Revolut', '2026-12-18', 'stopped', '2026-12-20T12:00:00Z')])).toEqual([]); // 2 days ago
    expect(stages([revolut], [sent('Revolut', '2026-12-18', 'stopped', '2026-12-19T12:00:00Z')])).toEqual(['Revolut:stopped:2026-12-18']); // 3 days ago
  });
  it('copes with a stopped bank that has no date', () => {
    expect(stages([bank('Revolut', null, true)], [])).toEqual(['Revolut:stopped:no-date']);
  });
});

describe('the notification', () => {
  const one = (b: Bank, stage: Reminder['stage']): Reminder[] => [{ bank: b, stage, cycle: b.due ?? '' }];

  it('reads well at each stage', () => {
    expect(reminderMessage(one(bank('Lloyds', '2026-12-28'), 'd10'))).toEqual({
      title: 'Reconnect Lloyds by 28 Dec',
      body: 'Your bank asks you to confirm access every 90 days. It takes about a minute.',
    });
    expect(reminderMessage(one(bank('Lloyds', '2026-12-28'), 'd3'))).toEqual({
      title: 'Lloyds needs reconnecting in 3 days',
      body: 'Confirm by Mon 28 Dec so Spendy keeps updating.',
    });
    expect(reminderMessage(one(bank('Lloyds', '2026-12-23'), 'd1'))).toEqual({
      title: 'Lloyds needs reconnecting tomorrow',
      body: 'After that, new transactions stop arriving until you reconnect.',
    });
    expect(reminderMessage(one(bank('Revolut', '2026-12-18', true), 'stopped'))).toEqual({
      title: 'Revolut has stopped updating',
      body: 'Reconnect to catch up. Everything you have so far is kept.',
    });
    expect(reminderMessage(one(bank('Revolut', null, true), 'stopped')).title).toBe('Revolut has stopped updating');
  });

  it('combines banks that are due together', () => {
    const lloyds = bank('Lloyds', '2026-12-28');
    const monzo = bank('Monzo', '2026-12-30');
    const amex = bank('American Express', '2026-12-29');
    const revolut = bank('Revolut', '2026-12-18', true);
    expect(reminderMessage([...one(lloyds, 'd10'), ...one(monzo, 'd10')])).toEqual({
      title: '2 banks need reconnecting',
      body: 'Lloyds and Monzo are due soon. Tap to reconnect.',
    });
    expect(reminderMessage([...one(lloyds, 'd10'), ...one(monzo, 'd10'), ...one(amex, 'd10')]).body).toBe('Lloyds, Monzo and American Express are due soon. Tap to reconnect.');
    expect(reminderMessage([...one(revolut, 'stopped'), ...one(lloyds, 'd3')])).toEqual({
      title: '2 banks need reconnecting',
      body: 'Revolut and Lloyds need reconnecting. Tap to reconnect.',
    });
  });
});
