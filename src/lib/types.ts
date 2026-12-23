import type { ISODate } from '@shared/week';

export interface Category {
  id: string;
  name: string;
  emoji: string;
  color: string;
  monthly_budget: number | null;
  spread_monthly: boolean;
  sort: number;
  builtin: boolean;
}

export interface Account {
  id: string;
  institution: string;
  name: string;
  account_type: string | null;
  masked_identifier: string | null;
  balance: number | null;
  last_synced_at: string | null;
  consent_renewal_due: string | null;
  /** Endute's view of the bank connection: linked, expired, suspended, ... */
  connection_status: string | null;
  connection_expires_at: string | null;
}

export interface Transaction {
  id: string;
  account_id: string;
  booking_date: ISODate;
  amount: number; // negative = money out
  description: string;
  merchant: string; // best display name
  category_id: string;
  is_transfer: boolean;
  pending: boolean;
  brand_domain: string | null;
  /** Months you've spread it over, counting the one it was paid in. Empty: not spread. */
  spread_months?: number | null;
}

export interface Rule {
  id: string;
  match: string;
  category_id: string;
}

export interface Settings {
  warn_at: number; // 0.5 – 0.95
  notify_warning: boolean;
  notify_over: boolean;
  notify_reconnect: boolean;
}

export type DataSource = 'sample' | 'live';
