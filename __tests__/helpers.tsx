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
