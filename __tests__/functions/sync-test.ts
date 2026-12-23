import { makeQuery, memoryDb } from '../helpers';

type Result = { data?: unknown; error?: { message: string } | null };
type Handler = (req: unknown) => Promise<Response>;

let handler: Handler;
let log: unknown[][];
let script: Record<string, Result[]>;
const getUser = jest.fn();
const mockEndute = { accounts: jest.fn(), connections: jest.fn(), balance: jest.fn(), transactions: jest.fn() };
jest.mock('@shared/endute', () => ({ enduteClient: () => mockEndute }));
const mockFetchLogo = jest.fn();
jest.mock('@shared/logos', () => ({ ...jest.requireActual('@shared/logos'), fetchLogo: (...a: unknown[]) => mockFetchLogo(...a) }));
const mockUpload = jest.fn();

const ENV = { SUPABASE_URL: 'https://x.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'svc', ENDUTE_API_KEY: 'edk', SYNC_SECRET: 'sync', OWNER_USER_ID: 'owner' };

function load(env: Record<string, string> = ENV) {
  jest.resetModules();
  (globalThis as any).Deno = { env: { get: (k: string) => env[k] }, serve: (h: Handler) => { handler = h; } };
  require('../../supabase/functions/sync/index.ts');
}

/** Each from(table) call takes the next scripted result for that table; the last one repeats. */
function installDb() {
  log = [];
  (globalThis as any).__db = {
    from: (table: string) => {
      const q = script[table] ?? [{ data: [] }];
      return makeQuery(q.length > 1 ? q.shift()! : q[0], log, table);
    },
    auth: { getUser: (...a: unknown[]) => getUser(...a) },
    storage: { from: (bucket: string) => ({ upload: (...a: unknown[]) => mockUpload(bucket, ...a) }) },
  };
}

const req = (headers: Record<string, string> = { 'x-sync-secret': 'sync' }) => ({ headers: { get: (k: string) => headers[k] ?? null } });
const run = async (headers?: Record<string, string>) => {
  const res = await handler(req(headers));
  return { status: res.status, body: await res.json() };
};
const calls = (table: string, method: string) => log.filter((l) => l[0] === table && l[1] === method);

const acct = (id: string) => ({ id, institution: 'Bank', name: 'Current', masked_identifier: '••1', account_type: 'current', currency: 'GBP', status: 'active', last_synced_at: null, consent_renewal_due: null });
const etxn = (id: string, over: Record<string, unknown> = {}) => ({
  id, booking_date: '2026-12-15', value_date: '2026-12-15', amount: '-10.00', currency: 'GBP', description: 'COSTA', counterparty: null,
  enrichment: { merchant_name: 'Costa', category: null, brand_domain: 'costa.co.uk', confidence: 1, source: 'x' },
  merchant_category_code: null, pending: false, ...over,
});

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(Date, 'now').mockReturnValue(Date.parse('2026-12-21T12:00:00Z'));
  global.fetch = jest.fn(() => Promise.resolve({ ok: true, text: async () => '' })) as unknown as typeof fetch;
  script = { sync_runs: [{ data: { id: 7 } }] };
  installDb();
  load();
  mockEndute.accounts.mockResolvedValue([]);
  mockEndute.connections.mockResolvedValue([]);
  mockEndute.balance.mockResolvedValue({ account_id: 'a', balance: '5.00', fetched_at: 'now', currency: 'GBP' });
  mockEndute.transactions.mockResolvedValue([]);
});
afterEach(() => { jest.restoreAllMocks(); delete (globalThis as any).Deno; });

describe('who may run the sync', () => {
  it('accepts the shared secret, and refuses a wrong or unset one', async () => {
    expect((await run({ 'x-sync-secret': 'sync' })).status).toBe(200);
    const wrong = await run({ 'x-sync-secret': 'nope' });
    expect(wrong.status).toBe(401);
    expect(wrong.body.error).toBe('The sync secret does not match SYNC_SECRET.');
    load({ ...ENV, SYNC_SECRET: '' });
    expect((await run({ 'x-sync-secret': 'anything' })).status).toBe(401);
  });

  it('needs a signed-in user otherwise', async () => {
    expect((await run({})).body.error).toBe('Not signed in.');
  });

  it('checks the user token and that they are the owner', async () => {
    const bearer = { Authorization: 'bearer tok' };
    getUser.mockResolvedValueOnce({ data: {}, error: { message: 'expired' } });
    expect((await run(bearer)).body.error).toBe('Your sign-in has expired. Sign out and back in.');
    getUser.mockResolvedValueOnce({ data: { user: null }, error: null });
    expect((await run(bearer)).body.error).toBe('Your sign-in has expired. Sign out and back in.');
    getUser.mockResolvedValueOnce({ data: { user: { id: 'stranger' } }, error: null });
    expect((await run(bearer)).body.error).toMatch(/is not OWNER_USER_ID/);
    load({ ...ENV, OWNER_USER_ID: '' });
    getUser.mockResolvedValueOnce({ data: { user: { id: 'owner' } }, error: null });
    expect((await run(bearer)).body.error).toBe('OWNER_USER_ID is not set. Run: supabase secrets set OWNER_USER_ID=owner --remote');
    load();
    getUser.mockResolvedValueOnce({ data: { user: { id: 'owner' } }, error: null });
    expect((await run(bearer)).status).toBe(200);
    expect(getUser).toHaveBeenLastCalledWith('tok');
  });
});

describe('recording the run', () => {
  it('stores success details', async () => {
    const r = await run();
    expect(r.body).toEqual({ accounts: 0, newTransactions: 0, history: { added: 0, accountsLeft: 0, oldest: null }, transfersMarked: 0, alerts: 0, reminders: 0, logos: { skipped: 'LOGO_DEV_SECRET_KEY is not set' } });
    expect(calls('sync_runs', 'update')[0][2]).toMatchObject({ ok: true, new_transactions: 0 });
  });
  it('stores failures, for errors and for other throwables', async () => {
    mockEndute.accounts.mockRejectedValueOnce(new Error('Endute 500'));
    expect((await run()).body).toEqual({ error: 'Endute 500' });
    expect(calls('sync_runs', 'update')[0][2]).toMatchObject({ ok: false, detail: 'Endute 500' });
    mockEndute.accounts.mockRejectedValueOnce('odd');
    expect((await run()).body).toEqual({ error: 'odd' });
  });
  it('copes with the run row not being created', async () => {
    script.sync_runs = [{ data: null }];
    expect((await run()).status).toBe(200);
  });
});

describe('fetching and saving transactions', () => {
  it('syncs accounts, categorises new payments and keeps locked categories', async () => {
    mockEndute.accounts.mockResolvedValue([acct('a1'), acct('a2')]);
    mockEndute.balance.mockImplementation(async (id: string) => { if (id === 'a2') throw new Error('no balance'); return { balance: '5.00', fetched_at: 't' }; });
    mockEndute.transactions.mockImplementation(async (id: string) =>
      id === 'a1'
        ? [
            etxn('new'),
            etxn('locked', { description: 'TESCO', enrichment: { merchant_name: null, category: null, brand_domain: null } }),
            etxn('old', { amount: '+5.00', description: 'MUM', counterparty: 'Mum', enrichment: undefined }),
          ]
        : [],
    );
    script.categories = [{ data: [{ id: 'groceries', name: 'Groceries', spread_monthly: false, monthly_budget: 100 }] }];
    script.rules = [{ data: [{ match: 'costa', category_id: 'groceries' }] }];
    script.transactions = [
      { data: { booking_date: '2026-12-10' } }, // a1: latest stored payment
      { data: null }, // a1: drop pending
      { data: [ // a1: what is already stored
        { id: 'locked', category_locked: true, transfer_locked: true, category_id: 'custom', is_transfer: true },
        { id: 'old', category_locked: false, transfer_locked: false, category_id: 'other', is_transfer: false },
      ] },
      { data: null }, // a1: save
      { data: null }, // a2: latest: none yet, so a first sync
      { data: null }, // a2: drop pending
      { data: [] }, // recent payments for transfer detection
    ];
    const r = await run();
    expect(r.body).toMatchObject({ accounts: 2, newTransactions: 1, transfersMarked: 0 });
    expect(mockEndute.transactions).toHaveBeenNthCalledWith(1, 'a1', '2026-11-30'); // 10 days before the latest
    expect(mockEndute.transactions).toHaveBeenNthCalledWith(2, 'a2', '2026-09-22'); // 90 days back
    const saved = calls('transactions', 'upsert')[0][2] as { id: string; category_id: string; is_transfer: boolean }[];
    expect(saved.map((x) => [x.id, x.category_id, x.is_transfer])).toEqual([['new', 'groceries', false], ['locked', 'custom', true], ['old', 'income', false]]);
    expect(calls('accounts', 'upsert')[0][2]).toMatchObject({ balance: '5.00' });
    expect(calls('accounts', 'upsert')[1][2]).toMatchObject({ balance: null, balance_fetched_at: null });
  });

  it('saves in batches of 500 and reports a failed save', async () => {
    mockEndute.accounts.mockResolvedValue([acct('a1')]);
    mockEndute.transactions.mockResolvedValue(Array.from({ length: 501 }, (_, i) => etxn(`t${i}`)));
    script.transactions = [{ data: null }, { data: null }, { data: [] }, { data: null }, { data: null }, { data: [] }];
    const r = await run();
    expect(r.body.newTransactions).toBe(501);
    expect(calls('transactions', 'upsert')).toHaveLength(2);
    script.transactions = [{ data: null }, { data: null }, { data: [] }, { error: { message: 'db full' } }];
    expect((await run()).body.error).toBe('saving transactions: db full');
  });

  it('copes with missing lists from the database', async () => {
    mockEndute.accounts.mockResolvedValue([acct('a1')]);
    mockEndute.transactions.mockResolvedValue([etxn('x')]);
    script.rules = [{ data: null }];
    script.categories = [{ data: null }];
    script.transactions = [{ data: null }, { data: null }, { data: null }, { data: null }, { data: null }];
    script.pending_choices = [{ data: null }];
    expect((await run()).status).toBe(200);
  });
});

describe('pending payments', () => {
  let tables: Record<string, Record<string, any>[]>;
  let day: string;
  const pending = (id: string, over: Record<string, unknown> = {}) => etxn(id, { booking_date: '2026-12-21', amount: '-600.00', description: 'ADMIRAL', enrichment: { merchant_name: 'Admiral' }, pending: true, ...over });
  const cleared = (id: string, over: Record<string, unknown> = {}) => pending(id, { booking_date: '2026-12-22', description: 'ADMIRAL INS CARDIFF', pending: false, ...over });
  const syncWith = async (...txns: object[]) => {
    mockEndute.transactions.mockResolvedValue(txns);
    const r = await run();
    expect(r.body.error).toBeUndefined();
    return r.body;
  };
  const held = (id: string) => tables.transactions.find((t) => t.id === id);
  /** What the app does when you change something on a payment. */
  const choose = (id: string, values: object) => Object.assign(held(id)!, values);

  beforeEach(() => {
    day = '2026-12-21';
    (Date.now as jest.Mock).mockImplementation(() => Date.parse(`${day}T12:00:00Z`));
    tables = { categories: [{ id: 'car', user_id: 'owner', name: 'Car' }, { id: 'bills', user_id: 'owner', name: 'Bills' }], transactions: [] };
    (globalThis as any).__db = memoryDb(tables, { pending_choices: () => ({ gone_at: new Date(Date.now()).toISOString() }) });
    mockEndute.accounts.mockResolvedValue([acct('a1')]);
  });

  it('keeps a spread and a category while it is pending, then moves them to the final payment, even one that comes late', async () => {
    const other = cleared('other', { description: 'TV LICENCE', enrichment: { merchant_name: 'TV Licensing' }, amount: '-174.50' });
    await syncWith(pending('p'), other);
    choose('p', { spread_months: 12, category_id: 'car', category_locked: true });
    choose('other', { spread_months: 6 });

    expect((await syncWith(pending('p'), other)).newTransactions).toBe(0); // still pending: the same row, untouched
    expect(held('p')).toMatchObject({ pending: true, spread_months: 12, category_id: 'car', category_locked: true });

    day = '2026-12-23';
    await syncWith(other); // off the pending list, final payment not here yet
    expect(held('p')).toBeUndefined();
    expect(tables.pending_choices).toHaveLength(1);

    day = '2026-12-24';
    expect((await syncWith(cleared('final'), other)).newTransactions).toBe(1);
    expect(held('final')).toMatchObject({ pending: false, booking_date: '2026-12-22', amount: -600, spread_months: 12, category_id: 'car', category_locked: true });
    expect(held('other')!.spread_months).toBe(6); // the one next to it keeps its own
    expect(tables.pending_choices).toHaveLength(0);

    await syncWith(cleared('final'), other);
    expect(held('final')).toMatchObject({ spread_months: 12, category_id: 'car' });
  });

  it('swaps one you had not touched for its final version, with nothing kept', async () => {
    await syncWith(pending('p'));
    await syncWith(cleared('final'));
    expect(tables.transactions.map((t) => t.id)).toEqual(['final']);
    expect(held('final')!.spread_months).toBeUndefined();
    expect(tables.pending_choices).toHaveLength(0);
  });

  it('keeps a payment marked as a transfer by hand', async () => {
    await syncWith(pending('p'));
    choose('p', { is_transfer: true, transfer_locked: true, category_id: 'transfer', category_locked: true });
    await syncWith(cleared('final'));
    expect(held('final')).toMatchObject({ is_transfer: true, transfer_locked: true, category_id: 'transfer', spread_months: null });
  });

  it('forgets choices after 10 days when the bank dropped the payment', async () => {
    await syncWith(pending('p'));
    choose('p', { spread_months: 12 });
    await syncWith();
    expect(tables.pending_choices).toHaveLength(1);
    day = '2027-01-01';
    await syncWith(cleared('another', { booking_date: '2026-12-31' }));
    expect(held('another')!.spread_months).toBeUndefined();
    expect(tables.pending_choices).toHaveLength(0);
  });

  it('does not bring back a category you deleted while it was clearing', async () => {
    await syncWith(pending('p'));
    choose('p', { spread_months: 3, category_id: 'pets', category_locked: true });
    await syncWith(cleared('final'));
    expect(held('final')).toMatchObject({ spread_months: 3, category_id: 'bills', category_locked: false });
  });

  it.each([
    ['reading pending payments', [{ data: null }, { error: { message: 'boom' } }], []],
    ['keeping choices on pending payments', [{ data: null }, { data: [{ id: 'p', spread_months: 12 }] }], [{ data: null }, { error: { message: 'boom' } }]],
    ['removing cleared pending payments', [{ data: null }, { data: [{ id: 'p' }] }, { error: { message: 'boom' } }], []],
  ])('fails the run, saying so, when %s goes wrong', async (what, transactions, pending_choices) => {
    installDb();
    script.transactions = transactions as Result[];
    if (pending_choices.length) script.pending_choices = pending_choices as Result[];
    expect((await run()).body.error).toBe(`${what}: boom`);
    expect(calls('transactions', 'upsert')).toHaveLength(0);
  });
});

describe('bringing in older history', () => {
  const old = (id: string, date: string, over: Record<string, unknown> = {}) => etxn(id, { booking_date: date, value_date: date, ...over });
  const withHistory = (oldest: string | null) => ({ ...acct('a1'), oldest_booking_date: oldest });
  function setUp(historyFrom: string | null, savedOldest: string | null = null) {
    mockEndute.accounts.mockResolvedValue([withHistory('2026-06-01')]);
    mockEndute.transactions.mockImplementation(async (_id: string, _from: string, opts?: { to?: string }) => {
      if (!opts) return [];
      return opts.to === '2026-09-21' ? [old('o1', '2026-08-01'), old('o2', '2026-07-04', { amount: '+20.00' })] : [old('o3', '2026-06-10')];
    });
    script.accounts = [{ data: null }, { data: [{ id: 'a1', history_from: historyFrom }] }];
    script.transactions = [
      { data: { booking_date: '2026-12-10' } }, // latest stored payment
      { data: null }, // drop pending
      ...(historyFrom ? [] : [{ data: savedOldest ? { booking_date: savedOldest } : null }]), // oldest stored payment
      { data: [] },
    ];
  }

  it('reads what the bank holds from before the saved history, three months at a time, newest first', async () => {
    setUp('2026-09-22');
    const r = await run();
    expect(mockEndute.transactions).toHaveBeenCalledWith('a1', '2026-06-22', { to: '2026-09-21', pending: false });
    expect(mockEndute.transactions).toHaveBeenCalledWith('a1', '2026-06-01', { to: '2026-06-21', pending: false }); // stops at what the bank holds
    expect(r.body.history).toEqual({ added: 3, accountsLeft: 0, oldest: '2026-06-01' });
    expect(calls('accounts', 'update').map((c) => c[2])).toEqual([{ history_from: '2026-06-22' }, { history_from: '2026-06-01' }]);
    const saved = calls('transactions', 'upsert').flatMap((c) => c[2] as { id: string; pending: boolean }[]);
    expect(saved.map((x) => x.id)).toEqual(['o1', 'o2', 'o3']);
  });

  it('starts from the oldest saved payment when no step has been recorded yet', async () => {
    setUp(null, '2026-09-22');
    await run();
    expect(mockEndute.transactions).toHaveBeenCalledWith('a1', '2026-06-22', { to: '2026-09-21', pending: false });
  });

  it('does nothing when the saved history already reaches back as far as the bank holds', async () => {
    setUp('2026-06-01');
    const r = await run();
    expect(r.body.history).toEqual({ added: 0, accountsLeft: 0, oldest: null });
    expect(mockEndute.transactions).toHaveBeenCalledTimes(1);
    expect(calls('accounts', 'update')).toHaveLength(0);
  });

  it('waits for the first sync to save something before reading older history', async () => {
    setUp(null, null);
    expect((await run()).body.history.added).toBe(0);
    expect(mockEndute.transactions).toHaveBeenCalledTimes(1); // just the ordinary read
  });

  it('skips an account the bank has no history for yet', async () => {
    setUp(null, null);
    mockEndute.accounts.mockResolvedValue([withHistory(null)]);
    expect((await run()).body.history.added).toBe(0);
    expect(mockEndute.transactions).toHaveBeenCalledTimes(1);
  });

  it('stops when time runs out and records how far it got, so the next sync carries on from there', async () => {
    setUp('2026-09-22');
    let clock = Date.parse('2026-12-21T12:00:00Z');
    jest.spyOn(Date, 'now').mockImplementation(() => clock);
    const read = mockEndute.transactions.getMockImplementation()!;
    mockEndute.transactions.mockImplementation(async (...a: [string, string, { to?: string }?]) => {
      if (a[2]) clock += 120_000;
      return read(...a);
    });
    const r = await run();
    expect(r.body.history).toMatchObject({ added: 2, accountsLeft: 1, oldest: '2026-06-22' });
    expect(calls('accounts', 'update').map((c) => c[2])).toEqual([{ history_from: '2026-06-22' }]);
  });

  it('keeps categories and transfer choices you set by hand on payments it already holds', async () => {
    setUp('2026-09-22');
    script.transactions = [
      { data: { booking_date: '2026-12-10' } },
      { data: null },
      { data: [{ id: 'o1', category_locked: true, transfer_locked: false, category_id: 'mine', is_transfer: false }] },
      { data: null },
      { data: [] },
    ];
    const r = await run();
    expect(r.body.history.added).toBe(2); // o1 was already there
    const saved = calls('transactions', 'upsert')[0][2] as { id: string; category_id: string }[];
    expect(saved.find((x) => x.id === 'o1')!.category_id).toBe('mine');
  });

  it('works out where to start when the saved step cannot be read, and covers several accounts', async () => {
    setUp(null, '2026-09-22');
    script.accounts = [{ data: null }];
    mockEndute.accounts.mockResolvedValue([withHistory('2026-06-01'), { ...acct('a2'), oldest_booking_date: '2026-08-01' }]);
    const latest = { data: { booking_date: '2026-12-10' } };
    const oldest = { data: { booking_date: '2026-09-22' } };
    const none = { data: [] };
    // both accounts' ordinary reads, then for each: its oldest payment, then two steps (a lookup and a save each) for a1 and one for a2
    script.transactions = [latest, { data: null }, latest, { data: null }, oldest, none, { data: null }, none, { data: null }, oldest, none, { data: null }, none];
    const r = await run();
    expect(r.body.history.oldest).toBe('2026-06-01'); // not the later start of the second account
    expect(mockEndute.transactions).toHaveBeenCalledWith('a2', '2026-08-01', { to: '2026-09-21', pending: false });
  });

  it('fails the run when recent payments cannot be read for transfers', async () => {
    setUp('2026-06-01');
    script.transactions = [{ data: { booking_date: '2026-12-10' } }, { data: null }, { error: { message: 'boom' } }];
    expect((await run()).body.error).toBe('reading recent payments: boom');
  });

  it('looks for transfers across the older days too', async () => {
    setUp('2026-09-22');
    await run();
    expect(calls('transactions', 'gte').some((c) => c[2] === 'booking_date' && c[3] === '2026-05-27')).toBe(true);
  });

  it('asks which payments it holds in small batches, so the request address stays short', async () => {
    mockEndute.accounts.mockResolvedValue([acct('a1')]);
    mockEndute.transactions.mockResolvedValue(Array.from({ length: 320 }, (_, i) => etxn(`t${i}`)));
    script.transactions = [{ data: null }, { data: null }, { data: [] }];
    await run();
    expect(calls('transactions', 'in').map((c) => (c[3] as string[]).length)).toEqual([150, 150, 20]);
  });
});

describe('transfers between your own accounts', () => {
  it('marks matching payments, but not ones you have locked', async () => {
    const rec = (id: string, account_id: string, amount: string, extra = {}) => ({ id, account_id, booking_date: '2026-12-10', amount, transfer_locked: false, is_transfer: false, ...extra });
    script.transactions = [{ data: [
      rec('out', 'a1', '-100'), rec('in', 'a2', '100'),
      rec('out2', 'a1', '-50', { transfer_locked: true }), rec('in2', 'a2', '50'),
      rec('out3', 'a1', '-20', { is_transfer: true }), rec('in3', 'a2', '20', { is_transfer: true }),
    ] }];
    const r = await run();
    expect(r.body.transfersMarked).toBe(3); // out and in, plus in2 (its partner out2 is locked, so only that side is left alone)
    expect((calls('transactions', 'in')[0][3] as string[]).sort()).toEqual(['in', 'in2', 'out']);
  });
});

describe('budget alerts', () => {
  const cats = [
    { id: 'groceries', name: 'Groceries', spread_monthly: false, monthly_budget: '100' },
    { id: 'eating_out', name: 'Eating Out', spread_monthly: false, monthly_budget: 100 },
    { id: 'transport', name: 'Transport', spread_monthly: false, monthly_budget: 100 },
    { id: 'bills', name: 'Bills', spread_monthly: false, monthly_budget: 100 },
    { id: 'health', name: 'Health', spread_monthly: false, monthly_budget: 100 },
    { id: 'other', name: 'Other', spread_monthly: false, monthly_budget: null },
  ];
  const spend = (id: string, category_id: string, amount: string) => ({ id, booking_date: '2026-12-05', amount, category_id, is_transfer: false });
  const month = [
    spend('1', 'groceries', '-85'), // warning
    spend('2', 'eating_out', '-120'), // over
    spend('3', 'transport', '-90'), // warning, already sent
    spend('4', 'bills', '-95'), // warning, but "over" already sent
    spend('5', 'health', '-20'), // fine
  ];
  const setup = (settings: unknown, already: object[] = [], tokens: object[] = [{ token: 'ExpoPush[a]' }], txns: object[] = month) => {
    script.categories = [{ data: cats }];
    script.transactions = [{ data: [] }, { data: txns }]; // recent (transfers), then this month
    script.settings = [{ data: settings }];
    script.alerts_sent = [{ data: already }, { data: null }];
    script.device_tokens = [{ data: tokens }];
  };

  it('sends a warning and an over-budget alert, once each, and remembers them', async () => {
    setup(null, [{ category_id: 'transport', level: 'warning' }, { category_id: 'bills', level: 'over' }]);
    const r = await run();
    expect(r.body.alerts).toBe(2);
    const sent = JSON.parse((global.fetch as jest.Mock).mock.calls[0][1].body);
    expect(sent.map((m: { title: string }) => m.title)).toEqual(['Groceries is at 85%', 'Eating Out is over budget']);
    expect(sent[1].body).toBe("You've spent £120.00 of your £100.00 monthly budget.");
    expect(sent[0].body).toBe('£85.00 of £100.00 spent this month. £15.00 left.');
    expect(sent[0].data.url).toBe('/category/groceries');
    expect(calls('alerts_sent', 'insert')[0][2]).toEqual([
      { user_id: 'owner', period_start: '2026-12-01', category_id: 'groceries', level: 'warning' },
      { user_id: 'owner', period_start: '2026-12-01', category_id: 'eating_out', level: 'over' },
    ]);
  });

  it('counts only this month\'s share of payments you have spread, including older ones', async () => {
    setup(null);
    const paidNow = { ...spend('new', 'bills', '-600'), spread_months: 12 }; // £50 this month
    script.transactions = [
      { data: [] }, // recent payments, for transfers
      { data: [paidNow] }, // this month
      { data: [ // every spread payment
        paidNow,
        { ...spend('old', 'bills', '-480'), booking_date: '2026-03-05', spread_months: 12 }, // £40 this month
        { ...spend('done', 'bills', '-480'), booking_date: '2025-03-05', spread_months: 12 }, // finished in February
      ] },
    ];
    expect((await run()).body.alerts).toBe(1);
    const [message] = JSON.parse((global.fetch as jest.Mock).mock.calls[0][1].body);
    expect(message.title).toBe('Bills is at 90%');
    expect(calls('transactions', 'gte').at(-1)!.slice(2)).toEqual(['booking_date', '2026-12-01']);
    expect(calls('transactions', 'not')[0].slice(2)).toEqual(['spread_months', 'is', null]);
  });

  it('respects the alert settings', async () => {
    setup({ warn_at: '0.8', notify_warning: false, notify_over: false });
    expect((await run()).body.alerts).toBe(0);
    expect(global.fetch).not.toHaveBeenCalled();
    setup({ notify_warning: true, notify_over: true }); // no warn_at: 80% default
    expect((await run()).body.alerts).toBe(4); // groceries, transport and bills warn; eating out is over
  });

  it('warns at the level you chose', async () => {
    setup({ warn_at: 0.9, notify_warning: true, notify_over: true });
    const r = await run();
    expect(r.body.alerts).toBe(3); // 85% no longer warns; transport (90%) and bills (95%) do, plus eating out is over
  });

  it('holds alerts until a phone is registered', async () => {
    setup(null, [], []);
    expect((await run()).body.alerts).toBe(0);
    setup(null, [], null as unknown as object[]);
    expect((await run()).body.alerts).toBe(0);
    expect(calls('alerts_sent', 'insert')).toHaveLength(0);
  });

  it('holds alerts while demo mode is on, and sends them once it is off', async () => {
    setup({ demo_mode: true });
    expect((await run()).body.alerts).toBe(0);
    expect(global.fetch).not.toHaveBeenCalled();
    expect(calls('alerts_sent', 'insert')).toHaveLength(0);
    setup({ demo_mode: false });
    expect((await run()).body.alerts).toBe(4);
  });

  it('fails the run when the push service refuses', async () => {
    setup(null);
    (global.fetch as jest.Mock).mockResolvedValueOnce({ ok: false, status: 503, text: async () => 'down' });
    const r = await run();
    expect(r.status).toBe(500);
    expect(r.body.error).toBe('push failed: 503 down');
  });

  it('copes with missing lists', async () => {
    script.categories = [{ data: [{ id: 'groceries', name: 'Groceries', spread_monthly: false, monthly_budget: null }] }];
    script.transactions = [{ data: null }, { data: null }];
    script.settings = [{ data: null }];
    script.alerts_sent = [{ data: null }];
    expect((await run()).body.alerts).toBe(0);
  });
});

describe('bank connection status', () => {
  beforeEach(() => { script.transactions = [{ data: null }]; });
  it('saves the connection status and consent end date with each account', async () => {
    mockEndute.accounts.mockResolvedValue([{ ...acct('a1'), institution: 'Revolut' }, { ...acct('a2'), institution: 'Monzo' }]);
    mockEndute.connections.mockResolvedValue([{ id: 'c1', institution: 'Revolut', status: 'expired', expires_at: '2026-12-20T00:00:00Z', sandbox: false }]);
    await run();
    expect(calls('accounts', 'upsert')[0][2]).toMatchObject({ connection_status: 'expired', connection_expires_at: '2026-12-20T00:00:00Z' });
    expect(calls('accounts', 'upsert')[1][2]).toMatchObject({ connection_status: null, connection_expires_at: null });
  });

  it('leaves the saved status alone when connections cannot be read', async () => {
    mockEndute.accounts.mockResolvedValue([acct('a1')]);
    mockEndute.connections.mockRejectedValue(new Error('Endute 500'));
    expect((await run()).status).toBe(200);
    expect(calls('accounts', 'upsert')[0][2]).not.toHaveProperty('connection_status');
  });
});

describe('bank reconnect reminders', () => {
  const lloyds = { ...acct('a1'), institution: 'Lloyds', consent_renewal_due: '2026-12-28T10:00:00Z' }; // 7 days from the pinned 21 Dec
  const monzo = { ...acct('a2'), institution: 'Monzo', consent_renewal_due: '2026-12-30T10:00:00Z' };
  const pushed = () => JSON.parse((global.fetch as jest.Mock).mock.calls[0][1].body);

  beforeEach(() => {
    mockEndute.accounts.mockResolvedValue([lloyds]);
    script.transactions = [{ data: null }];
    script.settings = [{ data: null }];
    script.bank_reminders_sent = [{ data: [] }];
    script.device_tokens = [{ data: [{ token: 'ExpoPush[a]' }] }];
  });

  it('sends one reminder and remembers it', async () => {
    const r = await run();
    expect(r.body.reminders).toBe(1);
    expect(pushed()).toEqual([{ to: 'ExpoPush[a]', title: 'Reconnect Lloyds by 28 Dec', body: 'Your bank asks you to confirm access every 90 days. It takes about a minute.', sound: 'default', data: { url: '/settings' } }]);
    expect(calls('bank_reminders_sent', 'upsert')[0][2]).toEqual([
      { user_id: 'owner', institution: 'Lloyds', cycle: '2026-12-28', stage: 'd10', last_sent_at: expect.any(String) },
    ]);
  });

  it('combines banks that are due together into one notification', async () => {
    mockEndute.accounts.mockResolvedValue([lloyds, monzo]);
    expect((await run()).body.reminders).toBe(2);
    expect(pushed()).toHaveLength(1);
    expect(pushed()[0]).toMatchObject({ title: '2 banks need reconnecting', body: 'Lloyds and Monzo are due soon. Tap to reconnect.' });
  });

  it('reminds about a bank that has stopped updating', async () => {
    mockEndute.connections.mockResolvedValue([{ id: 'c', institution: 'Lloyds', status: 'suspended', expires_at: null, sandbox: false }]);
    await run();
    expect(pushed()[0].title).toBe('Lloyds has stopped updating');
  });

  it('does not repeat a reminder it has already sent', async () => {
    script.bank_reminders_sent = [{ data: [{ institution: 'Lloyds', cycle: '2026-12-28', stage: 'd10', last_sent_at: '2026-12-21T12:00:00Z' }] }];
    expect((await run()).body.reminders).toBe(0);
    expect(global.fetch).not.toHaveBeenCalled();
    script.bank_reminders_sent = [{ data: null }];
    expect((await run()).body.reminders).toBe(1);
  });

  it('is quiet when nothing is due, the switch is off, or it is the middle of the night', async () => {
    mockEndute.accounts.mockResolvedValue([{ ...lloyds, consent_renewal_due: '2027-03-01T00:00:00Z' }]);
    expect((await run()).body.reminders).toBe(0);
    mockEndute.accounts.mockResolvedValue([lloyds]);
    script.settings = [{ data: { notify_reconnect: false } }];
    expect((await run()).body.reminders).toBe(0);
    script.settings = [{ data: { notify_reconnect: true } }];
    jest.requireMock('@shared/week').londonHour.mockReturnValueOnce(3); // 3am: the module copy this sync loaded
    expect((await run()).body.reminders).toBe(0);
    expect(global.fetch).not.toHaveBeenCalled();
    expect(calls('bank_reminders_sent', 'upsert')).toHaveLength(0);
  });

  it('holds the reminder while demo mode is on', async () => {
    script.settings = [{ data: { demo_mode: true } }];
    expect((await run()).body.reminders).toBe(0);
    expect(global.fetch).not.toHaveBeenCalled();
    expect(calls('bank_reminders_sent', 'upsert')).toHaveLength(0);
  });

  it('holds the reminder until a phone is registered', async () => {
    script.device_tokens = [{ data: [] }];
    expect((await run()).body.reminders).toBe(0);
    expect(calls('bank_reminders_sent', 'upsert')).toHaveLength(0);
  });
});


describe('shop logos', () => {
  const KEYED = { ...ENV, LOGO_DEV_SECRET_KEY: 'sk_test' };
  const bytes = new Uint8Array([1, 2, 3]);
  const shops = (...domains: (string | null)[]) => domains.map((d) => ({ brand_domain: d, brand_confidence: null }));

  beforeEach(() => {
    load(KEYED);
    mockUpload.mockResolvedValue({ error: null });
    mockFetchLogo.mockResolvedValue({ kind: 'found', bytes, etag: 'e1' });
  });

  it('saves the website score with each payment', async () => {
    mockEndute.accounts.mockResolvedValue([acct('a1')]);
    mockEndute.transactions.mockResolvedValue([etxn('n1'), etxn('n2', { enrichment: undefined })]);
    script.transactions = [{ data: null }, { data: null }, { data: [] }, { data: null }, { data: [] }];
    await run();
    const saved = calls('transactions', 'upsert').find((c) => Array.isArray(c[2]))![2] as Record<string, unknown>[];
    expect(saved.map((r) => r.brand_confidence)).toEqual([1, null]);
  });

  it('reports a failed read of the shops without stopping the sync', async () => {
    script.transactions = [{ data: [] }, { data: [] }, { data: [] }, { error: { message: 'down' } }]; // transfers, this month's budgets (two reads), then the shops
    const r = await run();
    expect(r.status).toBe(200);
    expect(r.body.logos).toEqual({ error: 'reading shops: down' });
  });

  it('looks up each new shop once and keeps the logo and the answer', async () => {
    script.transactions = [{ data: shops('tesco.com', 'costa.co.uk', 'tesco.com', null) }];
    script.merchant_logos = [{ data: [{ domain: 'costa.co.uk', status: 'found', retry_after: null }] }];
    const r = await run();
    expect(mockFetchLogo).toHaveBeenCalledTimes(1);
    expect(mockFetchLogo).toHaveBeenCalledWith('tesco.com', 'sk_test');
    expect(mockUpload).toHaveBeenCalledWith('merchant-logos', 'tesco.com.webp', bytes, { contentType: 'image/webp', upsert: true });
    expect(calls('merchant_logos', 'upsert')[0][2]).toMatchObject({ domain: 'tesco.com', status: 'found', etag: 'e1', retry_after: null });
    expect(r.body.logos).toEqual({ found: 1, missing: 0, failed: 0, left: 0, stopped: null, why: null });
  });

  it('remembers "no logo" for a month, so it is not asked again every sync', async () => {
    script.transactions = [{ data: shops('nobody.com') }];
    mockFetchLogo.mockResolvedValue({ kind: 'missing' });
    const r = await run();
    const [row] = calls('merchant_logos', 'upsert')[0][2] as { domain: string; status: string; retry_after: string }[];
    expect(row).toMatchObject({ domain: 'nobody.com', status: 'missing', retry_after: '2027-01-20T12:00:00.000Z' });
    expect(mockUpload).not.toHaveBeenCalled();
    expect(r.body.logos).toMatchObject({ missing: 1 });
  });

  it('counts hiccups and failed saves without remembering them, so they are retried next sync', async () => {
    script.transactions = [{ data: shops('a.com', 'b.com') }];
    mockFetchLogo.mockResolvedValueOnce({ kind: 'later', why: 'lookup answered 202' }).mockResolvedValueOnce({ kind: 'found', bytes, etag: null });
    mockUpload.mockResolvedValueOnce({ error: { message: 'bucket full' } });
    const r = await run();
    expect(r.body.logos).toMatchObject({ found: 0, failed: 2, why: 'a.com: lookup answered 202' });
    expect(calls('merchant_logos', 'upsert')).toHaveLength(0);
    mockFetchLogo.mockResolvedValue({ kind: 'found', bytes, etag: null });
    mockUpload.mockResolvedValue({ error: { message: 'bucket full' } });
    expect((await run()).body.logos.why).toBe('a.com: saving failed: bucket full');
  });

  it('does not remember a run where every shop said "no logo", as that looks like a fault', async () => {
    script.transactions = [{ data: shops(...Array.from({ length: 12 }, (_, i) => `m${i}.com`)) }];
    mockFetchLogo.mockResolvedValue({ kind: 'missing' });
    const r = await run();
    expect(calls('merchant_logos', 'upsert')).toHaveLength(0);
    expect(r.body.logos).toMatchObject({ missing: 0, failed: 12, why: 'all 12 lookups said "no logo" and none was found, so none was remembered' });
  });
  it('still remembers many "no logo" answers when at least one logo was found', async () => {
    script.transactions = [{ data: shops(...Array.from({ length: 12 }, (_, i) => `m${i}.com`)) }];
    mockFetchLogo.mockResolvedValueOnce({ kind: 'found', bytes, etag: null }).mockResolvedValue({ kind: 'missing' });
    const r = await run();
    expect(r.body.logos).toMatchObject({ found: 1, missing: 11, failed: 0 });
    expect(calls('merchant_logos', 'upsert').some((c) => Array.isArray(c[2]) && (c[2] as unknown[]).length === 11)).toBe(true);
  });

  it('works through a long history over several syncs, staying under the rate limit', async () => {
    script.transactions = [{ data: shops(...Array.from({ length: 100 }, (_, i) => `shop${i}.com`)) }];
    const r = await run();
    expect(mockFetchLogo).toHaveBeenCalledTimes(80);
    expect(r.body.logos).toMatchObject({ found: 80, left: 20 });
  });

  it('stops asking when Logo.dev says no, and says why', async () => {
    script.transactions = [{ data: shops(...Array.from({ length: 10 }, (_, i) => `s${i}.com`)) }];
    mockFetchLogo.mockResolvedValue({ kind: 'stop', reason: 'Logo.dev refused the key (401).' });
    const r = await run();
    expect(r.body.logos.stopped).toBe('Logo.dev refused the key (401).');
    expect(mockFetchLogo.mock.calls.length).toBeLessThanOrEqual(4);
    expect(r.body.logos.left).toBe(10);
  });

  it('copes with no history at all, and never lets a logo problem stop the bank sync', async () => {
    script.transactions = [{ data: null }];
    script.merchant_logos = [{ data: null }];
    expect((await run()).body.logos).toMatchObject({ found: 0, left: 0 });
    script.transactions = [{ data: shops('a.com') }];
    mockFetchLogo.mockRejectedValueOnce(new Error('boom'));
    const r = await run();
    expect(r.status).toBe(200);
    expect(r.body.logos).toEqual({ error: 'boom' });
    mockFetchLogo.mockRejectedValueOnce('odd');
    expect((await run()).body.logos).toEqual({ error: 'odd' });
  });
});
