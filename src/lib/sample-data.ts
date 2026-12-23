// Made-up transactions for the last six months so the app is usable before a
// bank is linked, and for demo mode. Nothing here is real data.
import { addDays, addMonths, monthStart, todayLondon, weekStart } from '@shared/week';

import type { Account, Transaction } from './types';

export const SAMPLE_ACCOUNTS: Account[] = [
  { id: 'acc_lloyds', institution: 'Lloyds', name: 'Classic current account', account_type: 'current', masked_identifier: '••4821', balance: 1843.22, last_synced_at: null, consent_renewal_due: null, connection_status: null, connection_expires_at: null },
  { id: 'acc_monzo', institution: 'Monzo', name: 'Personal account', account_type: 'current', masked_identifier: '••1190', balance: 312.5, last_synced_at: null, consent_renewal_due: null, connection_status: null, connection_expires_at: null },
  { id: 'acc_revolut', institution: 'Revolut', name: 'GBP account', account_type: 'current', masked_identifier: '••7733', balance: 96.1, last_synced_at: null, consent_renewal_due: null, connection_status: null, connection_expires_at: null },
  { id: 'acc_amex', institution: 'American Express', name: 'Amex card', account_type: 'credit_card', masked_identifier: '••1005', balance: -427.8, last_synced_at: null, consent_renewal_due: null, connection_status: null, connection_expires_at: null },
];

type Seed = [dayOffset: number, account: string, merchant: string, amount: number, category: string, domain?: string];

// This month's everyday spending, so the month looks full whatever day it is
// opened (a demo on the 3rd should look as busy as one on the 28th). Each item
// lands on the day that is its fraction of the way through the days so far, and
// the last ones are still pending. The amounts are chosen so the budgets show
// every state: comfortably under, close (Transport), and over (Eating Out).
type MonthSeed = [fraction: number, account: string, merchant: string, amount: number, category: string, domain?: string, pending?: boolean];
const THIS_MONTH: MonthSeed[] = [
  // Groceries £236 of £300
  [0.05, 'acc_amex', 'Tesco Stores', -54.2, 'groceries', 'tesco.com'],
  [0.2, 'acc_amex', "Sainsbury's", -38.75, 'groceries', 'sainsburys.co.uk'],
  [0.3, 'acc_monzo', 'Lidl', -27.6, 'groceries', 'lidl.co.uk'],
  [0.5, 'acc_amex', 'Tesco Stores', -61.35, 'groceries', 'tesco.com'],
  [0.6, 'acc_monzo', 'Waitrose', -14.8, 'groceries', 'waitrose.com'],
  [0.85, 'acc_amex', "Sainsbury's", -39.3, 'groceries', 'sainsburys.co.uk'],
  // Eating Out £315.80 of £300 (over)
  [0.03, 'acc_monzo', 'Pret A Manger', -4.65, 'eating_out', 'pret.co.uk'],
  [0.1, 'acc_revolut', 'Deliveroo', -28.9, 'eating_out', 'deliveroo.co.uk'],
  [0.18, 'acc_monzo', 'Wagamama', -42.5, 'eating_out', 'wagamama.com'],
  [0.25, 'acc_monzo', 'Greggs', -3.85, 'eating_out', 'greggs.co.uk'],
  [0.4, 'acc_monzo', 'Dishoom', -68, 'eating_out', 'dishoom.com'],
  [0.55, 'acc_monzo', "Nando's", -31.2, 'eating_out', 'nandos.co.uk'],
  [0.62, 'acc_amex', 'Franco Manca', -36.8, 'eating_out', 'francomanca.co.uk'],
  [0.7, 'acc_revolut', 'Uber Eats', -24.6, 'eating_out', 'ubereats.com'],
  [0.8, 'acc_monzo', 'Five Guys', -18.75, 'eating_out', 'fiveguys.co.uk'],
  [0.9, 'acc_amex', 'Pizza Express', -47, 'eating_out', 'pizzaexpress.com'],
  [0.95, 'acc_monzo', 'Pret A Manger', -5.15, 'eating_out', 'pret.co.uk'],
  [1, 'acc_monzo', 'Costa Coffee', -4.4, 'eating_out', 'costa.co.uk', true],
  // Transport £196.30 of £215 (close to budget)
  [0.05, 'acc_monzo', 'TfL Travel', -40, 'transport', 'tfl.gov.uk'],
  [0.2, 'acc_monzo', 'Trainline', -48.6, 'transport', 'thetrainline.com'],
  [0.3, 'acc_revolut', 'Uber', -14.2, 'transport', 'uber.com'],
  [0.45, 'acc_monzo', 'TfL Travel', -40, 'transport', 'tfl.gov.uk'],
  [0.6, 'acc_revolut', 'Uber', -18.9, 'transport', 'uber.com'],
  [0.75, 'acc_monzo', 'TfL Travel', -25, 'transport', 'tfl.gov.uk'],
  [1, 'acc_revolut', 'Uber', -9.6, 'transport', 'uber.com', true],
  // Entertainment £56 of £110
  [0.3, 'acc_revolut', 'Odeon Cinemas', -13.5, 'entertainment', 'odeon.co.uk'],
  [0.6, 'acc_revolut', 'Ticketmaster', -42.5, 'entertainment', 'ticketmaster.co.uk'],
  // Health £35 of £65
  [0.2, 'acc_amex', 'Boots', -9.49, 'health', 'boots.com'],
  [0.7, 'acc_amex', 'Smile Dental', -25.51, 'health'],
  // Shopping £189 of £260
  [0.1, 'acc_amex', 'Amazon', -17.99, 'shopping', 'amazon.co.uk'],
  [0.35, 'acc_amex', 'ASOS', -46, 'shopping', 'asos.com'],
  [0.5, 'acc_amex', 'Argos', -24.99, 'shopping', 'argos.co.uk'],
  [0.7, 'acc_amex', 'IKEA', -64, 'shopping', 'ikea.com'],
  [0.88, 'acc_amex', 'Zara', -36.02, 'shopping', 'zara.com'],
  // Car £134.40 (no budget): petrol and parking
  [0.25, 'acc_amex', 'Shell', -62.4, 'car', 'shell.co.uk'],
  [0.5, 'acc_amex', 'Just Park', -14, 'car', 'justpark.com'],
  [0.65, 'acc_amex', 'BP', -58, 'car', 'bp.com'],
  // Other £42 (no budget), and a little money in
  [0.45, 'acc_monzo', 'Post Office', -12.4, 'other', 'postoffice.co.uk'],
  [0.65, 'acc_monzo', 'Cash withdrawal', -29.6, 'other'],
  [0.55, 'acc_monzo', 'Vinted', 32.5, 'income', 'vinted.co.uk'],
];

// Offsets are days from the Monday of each sample week (0 = Mon … 6 = Sun).
const WEEKLY: Seed[] = [
  [0, 'acc_monzo', 'Pret A Manger', -4.65, 'eating_out', 'pret.co.uk'],
  [0, 'acc_monzo', 'TfL Travel', -8.1, 'transport', 'tfl.gov.uk'],
  [1, 'acc_amex', 'Tesco Stores', -23.4, 'groceries', 'tesco.com'],
  [1, 'acc_monzo', 'TfL Travel', -8.1, 'transport', 'tfl.gov.uk'],
  [2, 'acc_monzo', 'Greggs', -3.85, 'eating_out', 'greggs.co.uk'],
  [2, 'acc_monzo', 'TfL Travel', -8.1, 'transport', 'tfl.gov.uk'],
  [3, 'acc_revolut', 'Deliveroo', -21.9, 'eating_out', 'deliveroo.co.uk'],
  [3, 'acc_amex', 'Amazon', -17.99, 'shopping', 'amazon.co.uk'],
  [4, 'acc_monzo', 'TfL Travel', -8.1, 'transport', 'tfl.gov.uk'],
  [4, 'acc_monzo', 'Wagamama', -18.6, 'eating_out', 'wagamama.com'],
  [5, 'acc_amex', "Sainsbury's", -31.25, 'groceries', 'sainsburys.co.uk'],
  [5, 'acc_revolut', 'Odeon Cinemas', -13.5, 'entertainment', 'odeon.co.uk'],
  [6, 'acc_monzo', 'Lidl', -11.8, 'groceries', 'lidl.co.uk'],
];

// Extra one-offs, by week index (0 = this week, 1 = last week, …), repeating every 6 weeks.
const EXTRAS: Record<number, Seed[]> = {
  0: [
    [1, 'acc_amex', 'Boots', -9.49, 'health', 'boots.com'],
    [2, 'acc_revolut', 'Uber', -14.2, 'transport', 'uber.com'],
    [3, 'acc_monzo', 'Dishoom', -38.0, 'eating_out', 'dishoom.com'],
    [3, 'acc_amex', 'ASOS', -46.0, 'shopping', 'asos.com'],
  ],
  1: [
    [2, 'acc_amex', 'Argos', -24.99, 'shopping', 'argos.co.uk'],
    [4, 'acc_revolut', 'Ticketmaster', -42.5, 'entertainment', 'ticketmaster.co.uk'],
    [1, 'acc_monzo', 'Post Office', -12.4, 'other', 'postoffice.co.uk'],
  ],
  2: [
    [1, 'acc_monzo', 'Trainline', -36.4, 'transport', 'thetrainline.com'],
    [5, 'acc_amex', 'Specsavers', -25.0, 'health', 'specsavers.co.uk'],
  ],
  3: [[3, 'acc_amex', 'IKEA', -64.0, 'shopping', 'ikea.com']],
  4: [
    [6, 'acc_monzo', 'Five Guys', -16.75, 'eating_out', 'fiveguys.co.uk'],
    [3, 'acc_monzo', 'Cash withdrawal', -30, 'other'],
  ],
  5: [],
};

// Monthly items by day of month: [day, account, merchant, amount, category, domain].
const MONTHLY: Seed[] = [
  [1, 'acc_lloyds', 'Rent', -650, 'bills'],
  [3, 'acc_lloyds', 'Octopus Energy', -78.0, 'bills', 'octopus.energy'],
  [5, 'acc_lloyds', 'Council Tax', -121.0, 'bills'],
  [8, 'acc_lloyds', 'Thames Water', -32.4, 'bills', 'thameswater.co.uk'],
  [12, 'acc_lloyds', 'Virgin Media', -38.0, 'bills', 'virginmedia.com'],
  [14, 'acc_amex', 'Netflix', -10.99, 'subscriptions', 'netflix.com'],
  [16, 'acc_amex', 'Spotify', -11.99, 'subscriptions', 'spotify.com'],
  [20, 'acc_lloyds', 'EE Mobile', -18.0, 'bills', 'ee.co.uk'],
  [22, 'acc_amex', 'PureGym', -24.99, 'subscriptions', 'puregym.com'],
  [1, 'acc_lloyds', 'Salary', 2350, 'income'],
  [27, 'acc_amex', 'iCloud+', -2.99, 'subscriptions', 'apple.com'],
  [26, 'acc_lloyds', 'Monzo Holiday Pot', -150, 'savings'],
  [27, 'acc_lloyds', 'Vanguard ISA', -200, 'investments', 'vanguard.co.uk'],
  [28, 'acc_lloyds', 'Admiral Insurance', -86, 'bills', 'admiral.com'],
];

export function buildSampleTransactions(today = todayLondon()): Transaction[] {
  const thisWeek = weekStart(today);
  const from = monthStart(addMonths(today, -5));
  const out: Transaction[] = [];
  const thisMonth = today.slice(0, 7);
  const dayToday = Number(today.slice(8, 10));
  let n = 0;
  const push = (date: string, [, account, merchant, amount, category, domain]: Seed, isTransfer = false, pending = false) => {
    if (date > today || date < from) return;
    out.push({
      id: `sample_${n++}`,
      account_id: account,
      booking_date: date,
      amount,
      description: merchant.toUpperCase(),
      merchant,
      category_id: isTransfer ? 'transfer' : category,
      is_transfer: isTransfer,
      pending,
      brand_domain: domain ?? null,
    });
  };

  for (let w = 0; addDays(thisWeek, -7 * w + 6) >= from; w++) {
    const monday = addDays(thisWeek, -7 * w);
    for (const s of [...WEEKLY, ...EXTRAS[w % 6]]) {
      const date = addDays(monday, s[0]);
      if (date.startsWith(thisMonth)) continue; // this month comes from THIS_MONTH, below
      push(date, s);
    }
    // Monthly top-up from Lloyds to Monzo (a transfer, excluded from spending).
    if (w % 2 === 0) {
      const d = addDays(monday, 0);
      push(d, [0, 'acc_lloyds', 'To Monzo', -150, 'transfer'], true);
      push(d, [0, 'acc_monzo', 'From Lloyds', 150, 'transfer'], true);
    }
  }
  for (const [fraction, account, merchant, amount, category, domain, pending] of THIS_MONTH) {
    const day = Math.min(dayToday, Math.max(1, Math.ceil(fraction * dayToday)));
    push(`${thisMonth}-${String(day).padStart(2, '0')}`, [0, account, merchant, amount, category, domain], false, pending);
  }
  // Monthly items over the last six months.
  for (let m = 0; m < 6; m++) {
    const [y, mo] = today.split('-').map(Number);
    const base = new Date(Date.UTC(y, mo - 1 - m, 1));
    for (const s of MONTHLY) {
      const d = new Date(base);
      d.setUTCDate(s[0]);
      push(d.toISOString().slice(0, 10), s);
    }
  }
  return out.sort((a, b) => (a.booking_date < b.booking_date ? 1 : -1));
}
