// Minimal Endute Connect client (https://endute.com/connect/docs).
// Read-only. The API key (edk_…) lives only in Supabase secrets.

const BASE = 'https://api.endute.com/v1';

export interface EnduteAccount {
  id: string;
  institution: string;
  name: string;
  masked_identifier: string | null;
  account_type: string | null;
  currency: string;
  status: string;
  sandbox: boolean;
  last_synced_at: string | null;
  oldest_booking_date: string | null;
  transaction_count: number;
  consent_renewal_due: string | null;
  available_history_days: number;
}

export interface EnduteTransaction {
  id: string;
  booking_date: string;
  value_date: string;
  amount: string; // decimal string, negative = outflow
  currency: string;
  description: string;
  counterparty: string | null;
  enrichment: {
    merchant_name: string | null;
    category: string | null;
    brand_domain: string | null;
    confidence: number | null;
    source: string | null;
  };
  sandbox: boolean;
  merchant_category_code: string | null;
  pending: boolean;
}

export interface EnduteConnection {
  id: string;
  institution: string;
  /** linked, awaiting_auth, rejected, suspended, expired, error or initiated. */
  status: string;
  expires_at: string | null;
  sandbox: boolean;
}

export interface EnduteBalance {
  account_id: string;
  balance: string | null;
  currency: string;
  fetched_at: string | null;
}

export class EnduteError extends Error {
  constructor(public status: number, public code: string, message: string) {
    super(`Endute ${status} ${code}: ${message}`);
  }
}

export function enduteClient(apiKey: string) {
  async function get<T>(pathOrUrl: string, attempt = 0): Promise<T> {
    const url = pathOrUrl.startsWith('http') ? pathOrUrl : BASE + pathOrUrl;
    const res = await fetch(url, { headers: { Authorization: `Bearer ${apiKey}`, Accept: 'application/json' } });
    if (res.status === 429 && attempt < 3) {
      const wait = Number(res.headers.get('Retry-After') ?? '5');
      await new Promise((r) => setTimeout(r, Math.min(wait, 30) * 1000));
      return get<T>(pathOrUrl, attempt + 1);
    }
    if (!res.ok) {
      let code = 'unknown';
      let message = res.statusText;
      try {
        const body = await res.json();
        code = body?.error?.code ?? code;
        message = body?.error?.message ?? message;
      } catch { /* not JSON */ }
      throw new EnduteError(res.status, code, message);
    }
    return (await res.json()) as T;
  }

  return {
    accounts: async () => {
      const body = await get<EnduteAccount[] | { results: EnduteAccount[] }>('/accounts');
      return Array.isArray(body) ? body : body.results;
    },
    /** Bank connections and their status; expired or suspended means syncing has stopped. */
    connections: async () => {
      const body = await get<EnduteConnection[] | { results: EnduteConnection[] }>('/connections');
      return Array.isArray(body) ? body : body.results;
    },
    balance: (accountId: string) => get<EnduteBalance>(`/accounts/${accountId}/balances`),
    /** All transactions since `from` (YYYY-MM-DD), following cursor pages. */
    transactions: async (accountId: string, from: string): Promise<EnduteTransaction[]> => {
      const out: EnduteTransaction[] = [];
      let next: string | null = `/accounts/${accountId}/transactions?from=${from}&include_pending=true`;
      for (let page = 0; next && page < 50; page++) {
        const body: { next: string | null; results: EnduteTransaction[] } = await get(next);
        out.push(...body.results);
        next = body.next;
      }
      return out;
    },
  };
}
