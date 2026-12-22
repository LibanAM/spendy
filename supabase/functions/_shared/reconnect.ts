// Bank reconnect reminders. UK banks make you confirm access every 90 days;
// until you do, that bank stops sending new transactions. Endute tells us the
// date (consent_renewal_due on each account) and when a connection has stopped
// (status expired or suspended on /connections). Pure logic lives here so it
// can be tested without a database.

import type { EnduteAccount, EnduteConnection } from './endute.ts';
import { daysBetween, type ISODate } from './week.ts';

export type ReminderStage = 'd10' | 'd3' | 'd1' | 'stopped';

export interface Bank {
  institution: string;
  /** Earliest renewal date across the bank's accounts, or null if it never expires. */
  due: ISODate | null;
  /** Endute reports the connection as expired or suspended. */
  stopped: boolean;
}

export interface SentReminder {
  institution: string;
  cycle: string;
  stage: string;
  last_sent_at: string;
}

export interface Reminder {
  bank: Bank;
  stage: ReminderStage;
  cycle: string;
}

/** Reminders go out between 9am and 8pm London time, never overnight. */
const FIRST_HOUR = 9;
const LAST_HOUR = 20; // exclusive
/** After a bank stops updating, remind again this often until it is fixed. */
export const REPEAT_DAYS = 3;

export function inDaytime(hour: number): boolean {
  return hour >= FIRST_HOUR && hour < LAST_HOUR;
}

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** The connection for a bank; if there are several, one that has stopped wins. */
export function connectionFor(connections: EnduteConnection[], institution: string): EnduteConnection | undefined {
  const mine = connections.filter((c) => same(c.institution, institution));
  return mine.find((c) => isStopped(c.status)) ?? mine[0];
}

export function isStopped(status: string | null | undefined): boolean {
  return status === 'expired' || status === 'suspended';
}

/** One entry per bank, however many accounts it has. */
export function banksFrom(accounts: EnduteAccount[], connections: EnduteConnection[]): Bank[] {
  const byBank = new Map<string, Bank>();
  for (const a of accounts) {
    const due = a.consent_renewal_due ? a.consent_renewal_due.slice(0, 10) : null;
    const seen = byBank.get(a.institution);
    if (!seen) {
      byBank.set(a.institution, { institution: a.institution, due, stopped: isStopped(connectionFor(connections, a.institution)?.status) });
    } else if (due && (!seen.due || due < seen.due)) {
      seen.due = due;
    }
  }
  return [...byBank.values()];
}

/** Where a bank is in its 90-day cycle, or null when there is nothing to say yet. */
export function stageFor(bank: Bank, today: ISODate): ReminderStage | null {
  const days = bank.due ? daysBetween(today, bank.due) : null;
  if (bank.stopped || (days !== null && days <= 0)) return 'stopped';
  if (days === null) return null;
  if (days <= 1) return 'd1';
  if (days <= 3) return 'd3';
  if (days <= 10) return 'd10';
  return null;
}

/**
 * The reminders to send now. The 10, 3 and 1 day reminders go once per cycle
 * (a cycle is one renewal date, so a fresh 90 days starts afresh). A bank that
 * has stopped gets one now and again every REPEAT_DAYS days until fixed.
 */
export function dueReminders(banks: Bank[], sent: SentReminder[], today: ISODate): Reminder[] {
  const out: Reminder[] = [];
  for (const bank of banks) {
    const stage = stageFor(bank, today);
    if (!stage) continue;
    const cycle = bank.due ?? 'no-date';
    // Reminders only go out in the daytime, so the UTC date of a send is also its London date.
    const last = sent.find((s) => s.institution === bank.institution && s.cycle === cycle && s.stage === stage);
    const repeat = stage === 'stopped' && last && daysBetween(last.last_sent_at.slice(0, 10), today) >= REPEAT_DAYS;
    if (!last || repeat) out.push({ bank, stage, cycle });
  }
  return out;
}

const fmt = (d: ISODate, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', ...options }).format(new Date(`${d}T12:00:00Z`));

/** "A and B", or "A, B and C". For two or more names. */
function names(list: string[]): string {
  return `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}`;
}

/** One notification: specific for a single bank, combined when several are due together. */
export function reminderMessage(reminders: Reminder[]): { title: string; body: string } {
  if (reminders.length > 1) {
    const list = names(reminders.map((r) => r.bank.institution));
    const allSoon = reminders.every((r) => r.stage !== 'stopped');
    return {
      title: `${reminders.length} banks need reconnecting`,
      body: `${list} ${allSoon ? 'are due soon' : 'need reconnecting'}. Tap to reconnect.`,
    };
  }
  const { bank, stage } = reminders[0];
  const name = bank.institution;
  // A single reminder always has a date unless it is a stopped bank, which does not use it.
  const due = bank.due ?? '';
  switch (stage) {
    case 'd10':
      return { title: `Reconnect ${name} by ${fmt(due, { day: 'numeric', month: 'short' })}`, body: 'Your bank asks you to confirm access every 90 days. It takes about a minute.' };
    case 'd3':
      return { title: `${name} needs reconnecting in 3 days`, body: `Confirm by ${fmt(due, { weekday: 'short' })} ${fmt(due, { day: 'numeric', month: 'short' })} so Spendy keeps updating.` };
    case 'd1':
      return { title: `${name} needs reconnecting tomorrow`, body: 'After that, new transactions stop arriving until you reconnect.' };
    default:
      return { title: `${name} has stopped updating`, body: 'Reconnect to catch up. Everything you have so far is kept.' };
  }
}
