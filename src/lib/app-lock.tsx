// Face ID lock. When it is on, Spendy asks for Face ID (or the phone's
// passcode) when it opens and when you come back after the "lock after" time.
// The choice lives on the phone only; it is not saved to your account.

import AsyncStorage from '@react-native-async-storage/async-storage';
import * as LocalAuthentication from 'expo-local-authentication';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState, type AppStateStatus } from 'react-native';

const LOCK_KEY = 'spendy/lock-v1';

export type LockAfter = 0 | 60 | 300;

export const LOCK_AFTER_OPTIONS: { seconds: LockAfter; label: string }[] = [
  { seconds: 0, label: 'Straight away' },
  { seconds: 60, label: 'After 1 minute' },
  { seconds: 300, label: 'After 5 minutes' },
];

export type EnableResult = 'ok' | 'cancelled' | 'unavailable';

interface Lock {
  /** The saved choice has been read. */
  ready: boolean;
  enabled: boolean;
  after: LockAfter;
  /** Spendy is locked and the lock screen should show. */
  locked: boolean;
  /** Spendy is not the active app (app switcher, Control Centre), so hide the numbers. */
  covered: boolean;
  setEnabled(on: boolean): Promise<EnableResult>;
  setAfter(seconds: LockAfter): Promise<void>;
  unlock(): Promise<boolean>;
}

const Ctx = createContext<Lock | null>(null);

export function useLock(): Lock {
  const l = useContext(Ctx);
  if (!l) throw new Error('useLock outside LockProvider');
  return l;
}

export function LockProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [enabled, setEnabledState] = useState(false);
  const [after, setAfterState] = useState<LockAfter>(0);
  const [locked, setLocked] = useState(false);
  const [appState, setAppState] = useState<AppStateStatus>('active');
  const leftAt = useRef<number | null>(null);
  const asking = useRef(false);
  const latest = useRef({ enabled, after });
  useEffect(() => {
    latest.current = { enabled, after };
  });

  useEffect(() => {
    AsyncStorage.getItem(LOCK_KEY)
      .then((raw) => {
        const saved = raw ? (JSON.parse(raw) as { enabled?: boolean; after?: LockAfter }) : {};
        setEnabledState(!!saved.enabled);
        setAfterState(saved.after ?? 0);
        setLocked(!!saved.enabled); // a fresh start is always locked
      })
      .catch(() => {})
      .finally(() => setReady(true));
  }, []);

  // Lock when you come back after being away for at least the chosen time.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (next) => {
      setAppState(next);
      if (next === 'background') leftAt.current = Date.now();
      if (next === 'active') {
        const left = leftAt.current;
        leftAt.current = null;
        const { enabled: on, after: wait } = latest.current;
        if (on && left != null && Date.now() - left >= wait * 1000) setLocked(true);
      }
    });
    return () => sub.remove();
  }, []);

  const save = useCallback((next: { enabled: boolean; after: LockAfter }) => AsyncStorage.setItem(LOCK_KEY, JSON.stringify(next)).catch(() => {}), []);

  const ask = useCallback(async (promptMessage: string): Promise<boolean> => {
    if (asking.current) return false;
    asking.current = true;
    try {
      return (await LocalAuthentication.authenticateAsync({ promptMessage, fallbackLabel: 'Enter passcode' })).success;
    } finally {
      asking.current = false;
    }
  }, []);

  const unlock = useCallback(async () => {
    const ok = await ask('Unlock Spendy').catch(() => false);
    if (ok) setLocked(false);
    return ok;
  }, [ask]);

  const setEnabled = useCallback(
    async (on: boolean): Promise<EnableResult> => {
      if (on) {
        // Check it works before turning it on, so you can't lock yourself out.
        if ((await LocalAuthentication.getEnrolledLevelAsync()) === LocalAuthentication.SecurityLevel.NONE) return 'unavailable';
        if (!(await ask('Turn on Face ID lock'))) return 'cancelled';
      }
      setEnabledState(on);
      setLocked(false);
      await save({ enabled: on, after: latest.current.after });
      return 'ok';
    },
    [ask, save],
  );

  const setAfter = useCallback(
    async (seconds: LockAfter) => {
      setAfterState(seconds);
      await save({ enabled: latest.current.enabled, after: seconds });
    },
    [save],
  );

  const value = useMemo<Lock>(
    () => ({ ready, enabled, after, locked, covered: enabled && appState !== 'active', setEnabled, setAfter, unlock }),
    [ready, enabled, after, locked, appState, setEnabled, setAfter, unlock],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
