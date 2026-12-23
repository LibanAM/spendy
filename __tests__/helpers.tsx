// Test helpers: a chainable fake Supabase client and a way to read the store.
import { act, fireEvent, render } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { createElement } from 'react';

import { StoreProvider, useStore } from '@/lib/store';

type Result = { data?: unknown; error?: { message: string } | null };

/** Every query method returns the builder; awaiting it gives the table's result. */
export function makeQuery(result: Result, log: unknown[][], table: string) {
  const q: any = new Proxy(
    {},
    {
      get(_t, prop: string) {
        if (prop === 'then') return (res: (v: Result) => unknown, rej: (e: unknown) => unknown) => Promise.resolve({ error: null, data: null, ...result }).then(res, rej);
        return (...args: unknown[]) => {
          log.push([table, prop, ...args]);
          return q;
        };
      },
    },
  );
  return q;
}

type Row = Record<string, any>;

/**
 * A small working database: enough of Supabase's query builder to run the sync
 * several times over the same rows and see what is left in them.
 */
export function memoryDb(tables: Record<string, Row[]>, defaults: Record<string, () => Row> = {}) {
  const from = (name: string) => {
    const rows = (tables[name] ??= []);
    const where: ((r: Row) => boolean)[] = [];
    let sort: ((a: Row, b: Row) => number) | undefined;
    const hits = () => rows.filter((r) => where.every((test) => test(r))).sort(sort ?? (() => 0));
    let run: () => unknown = hits;
    const filter = (test: (a: any, b: any) => boolean) => (col: string, value: unknown) => {
      where.push((r) => test(r[col], value));
      return q;
    };
    const does = (work: (values: any) => void) => (values?: unknown) => {
      run = () => work(values);
      return q;
    };
    const first = () => {
      const all = run;
      run = () => (all() as Row[] | undefined)?.[0] ?? null;
      return q;
    };
    const q: any = {
      select: () => q,
      eq: filter((a, b) => a === b),
      gte: filter((a, b) => a >= b),
      lt: filter((a, b) => a < b),
      in: filter((a, b) => b.includes(a)),
      not: (col: string, _is: string, value: unknown) => filter((a, b) => (a ?? null) !== b)(col, value),
      order: (col: string, o?: { ascending: boolean }) => {
        sort ??= (a, b) => (a[col] < b[col] ? -1 : 1) * (o?.ascending === false ? -1 : 1);
        return q;
      },
      limit: () => q,
      range: () => q,
      single: first,
      maybeSingle: first,
      insert: does((values) => { rows.push(...[values].flat()); }),
      update: does((values) => { hits().forEach((r) => Object.assign(r, values)); }),
      delete: does(() => {
        const gone = new Set(hits());
        rows.splice(0, rows.length, ...rows.filter((r) => !gone.has(r)));
      }),
      upsert: does((values) => {
        const list = [values].flat() as Row[];
        const columns = [...new Set(list.flatMap((v) => Object.keys(v)))];
        for (const v of list) {
          // As Supabase does it: a column that any row names is written for every row.
          const full = Object.fromEntries(columns.map((c) => [c, v[c] ?? null]));
          const old = rows.find((r) => r.id === v.id);
          if (old) Object.assign(old, full);
          else rows.push({ ...defaults[name]?.(), ...full });
        }
      }),
      then: (res: (v: Result) => unknown, rej: (e: unknown) => unknown) => Promise.resolve().then(() => ({ data: run() ?? null, error: null })).then(res, rej),
    };
    return q;
  };
  return { from };
}

export interface FakeSupabase {
  client: any;
  log: unknown[][];
  tables: Record<string, Result>;
  session: { user: { id: string } } | null;
  authListeners: ((e: string, s: { user: { id: string } } | null) => void)[];
  unsubscribe: jest.Mock;
  invoke: jest.Mock;
}

export function fakeSupabase(): FakeSupabase {
  const f: FakeSupabase = {
    client: null,
    log: [],
    tables: {},
    session: { user: { id: 'user-1' } },
    authListeners: [],
    unsubscribe: jest.fn(),
    invoke: jest.fn().mockResolvedValue({ error: null }),
  };
  f.client = {
    from: (table: string) => makeQuery(f.tables[table] ?? { data: [] }, f.log, table),
    auth: {
      getSession: () => Promise.resolve({ data: { session: f.session } }),
      onAuthStateChange: (fn: (e: string, s: { user: { id: string } } | null) => void) => {
        f.authListeners.push(fn);
        return { data: { subscription: { unsubscribe: f.unsubscribe } } };
      },
    },
    functions: { invoke: (...a: unknown[]) => f.invoke(...a) },
  };
  return f;
}

export type StoreApi = ReturnType<typeof useStore>;

/** Renders the provider and returns a getter for the latest store value. */
export async function renderStore(children?: ReactNode) {
  let latest!: StoreApi;
  function Probe() {
    latest = useStore();
    return null;
  }
  const utils = await render(createElement(StoreProvider, null, createElement(Probe), children));
  return { ...utils, store: () => latest };
}

export const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });

/** Puts a finger down on a pressable and leaves it there, so its "pressed" look is rendered. */
export async function hold(el: Parameters<typeof fireEvent>[0]) {
  const touch = { touches: [], changedTouches: [], target: 1, timestamp: 1, identifier: 1, pageX: 0, pageY: 0, locationX: 0, locationY: 0 };
  await fireEvent(el, 'responderGrant', {
    nativeEvent: touch,
    persist() {},
    currentTarget: 1,
    touchHistory: { touchBank: [], numberActiveTouches: 0, indexOfSingleActiveTouch: -1, mostRecentTimeStamp: 0 },
  });
  await new Promise((r) => setTimeout(r, 0));
}
