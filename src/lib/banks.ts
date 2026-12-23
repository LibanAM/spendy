// Where each bank is in its 90-day cycle, for the home banner and Settings.
// The rules (10, 3 and 1 days before; stopped) are the same ones the backend
// uses to send reminders.

import { isStopped, stageFor } from '@shared/reconnect';
import type { ISODate } from '@shared/week';
import { daysBetween } from '@shared/week';

import type { Account } from './types';

export interface BankStatus {
  institution: string;
  /** ok: nothing to do. soon: 10 days or less to go. stopped: no longer updating. */
  kind: 'ok' | 'soon' | 'stopped';
  /** The next 90-day check, if the bank has one. */
  due: ISODate | null;
  /** Days until it (soon only). */
  days: number | null;
  /** When it stopped updating, if known (stopped only). */
  since: ISODate | null;
  /** The account that carries the Reconnect button, so a bank with two accounts shows it once. */
  firstAccountId: string;
}

/** One entry per bank, in the order its accounts appear. */
export function bankStatuses(accounts: Account[], today: ISODate): BankStatus[] {
  const out = new Map<string, BankStatus & { stopped: Account | null }>();
  for (const a of accounts) {
    const due = a.consent_renewal_due ? a.consent_renewal_due.slice(0, 10) : null;
    const stopper = isStopped(a.connection_status) ? a : null;
    const seen = out.get(a.institution);
    if (!seen) {
      out.set(a.institution, { institution: a.institution, kind: 'ok', due, days: null, since: null, firstAccountId: a.id, stopped: stopper });
    } else {
      if (due && (!seen.due || due < seen.due)) seen.due = due;
      seen.stopped ??= stopper;
    }
  }
  return [...out.values()].map(({ stopped, ...b }) => {
    const stage = stageFor({ institution: b.institution, due: b.due, stopped: !!stopped }, today);
    if (stage === 'stopped') {
      // The renewal date itself is when it stopped, if that has passed; otherwise the date Endute gives for the connection.
      const known = stopped?.connection_expires_at ?? stopped?.last_synced_at ?? null;
      return { ...b, kind: 'stopped' as const, since: b.due && b.due <= today ? b.due : (known?.slice(0, 10) ?? null) };
    }
    if (stage) return { ...b, kind: 'soon' as const, days: daysBetween(today, b.due!) };
    return b;
  });
}

/** "tomorrow" or "in 6 days". */
export function whenLabel(days: number): string {
  return days === 1 ? 'tomorrow' : `in ${days} days`;
}
