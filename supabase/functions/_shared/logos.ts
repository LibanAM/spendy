// Shop logos: which websites to look up, and how to fetch one from Logo.dev.
// Logo.dev's API for logos you keep: GET api.logo.dev/v2/brands/logo?domain=…
// with a secret key (sk_…, only ever in Supabase secrets) returns
// {"data": {"url", "etag"}}: a short-lived download link and an etag. The image
// itself is then downloaded from that link.
// https://www.logo.dev/docs/platform/self-hosting

const API = 'https://api.logo.dev/v2/brands/logo';

/** Endute's guesses below this score get no logo. */
export const MIN_CONFIDENCE = 0.6;
/** A shop with no logo is asked about again after this long. */
export const RETRY_MISSING_DAYS = 30;
/** Logo.dev's free plan allows 100 API requests a minute; stay under it per sync. */
export const MAX_LOOKUPS_PER_SYNC = 80;
/** This many "no logo" answers in one run, with none found, looks like a fault rather than a coincidence. */
export const SUSPICIOUS_MISSES = 10;

export interface LogoRow {
  domain: string;
  status: 'found' | 'missing';
  retry_after: string | null;
}

/** "https://www.Tesco.com/groceries" → "tesco.com"; null for anything that isn't a website name. */
export function cleanDomain(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const host = raw.trim().toLowerCase().replace(/^[a-z]+:\/\//, '').split(/[/?#]/)[0].replace(/^www\./, '');
  return /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(host) ? host : null;
}

/**
 * The websites worth looking up: those on payments where Endute was sure (or
 * didn't say), not already held, and not a "no logo" answer that is still fresh.
 */
export function domainsToLookUp(
  txns: { brand_domain: string | null; brand_confidence: number | string | null }[],
  known: LogoRow[],
  now: Date,
): string[] {
  const skip = new Set(known.filter((k) => k.status === 'found' || (k.retry_after && new Date(k.retry_after) > now)).map((k) => k.domain));
  const out = new Set<string>();
  for (const t of txns) {
    const d = cleanDomain(t.brand_domain);
    if (!d || skip.has(d)) continue;
    if (t.brand_confidence != null && Number(t.brand_confidence) < MIN_CONFIDENCE) continue;
    out.add(d);
  }
  return [...out];
}

export type LogoResult =
  | { kind: 'found'; bytes: Uint8Array; etag: string | null }
  | { kind: 'missing' }
  | { kind: 'later'; why: string } // still being prepared, or something unexpected: not remembered, tried again next sync
  | { kind: 'stop'; reason: string }; // the key is wrong or the limit is hit: no point asking more

/**
 * Looks one website up and downloads its logo as a small WebP. Never throws.
 * Only a plain "not found" counts as "no logo": anything unexpected comes back
 * as 'later' (with the reason), so a wrong guess about Logo.dev's answers can
 * never be remembered as "this shop has no logo".
 */
export async function fetchLogo(domain: string, secretKey: string): Promise<LogoResult> {
  try {
    const res = await fetch(`${API}?domain=${encodeURIComponent(domain)}`, { headers: { Authorization: `Bearer ${secretKey}`, Accept: 'application/json' } });
    if (res.status === 404) return { kind: 'missing' };
    if (res.status === 401 || res.status === 403) return { kind: 'stop', reason: `Logo.dev refused the key (${res.status}). Check LOGO_DEV_SECRET_KEY.` };
    if (res.status === 429) return { kind: 'stop', reason: 'Logo.dev says slow down (429). The rest will be looked up on the next sync.' };
    if (res.status !== 200) return { kind: 'later', why: `lookup answered ${res.status}` }; // 202 is "still indexing"
    // The answer is {"data": {"url": "<temporary download link>", "etag": "…"}}.
    const body = await res.json();
    const file = body?.data;
    if (typeof file?.url !== 'string') return { kind: 'later', why: `lookup answer had no data.url (keys: ${Object.keys(body ?? {}).join(',') || 'none'})` };
    const link = new URL(file.url);
    if (link.protocol !== 'https:') return { kind: 'later', why: 'download link was not https' };
    link.searchParams.set('format', 'webp');
    link.searchParams.set('size', '256');
    const img = await fetch(link);
    if (!img.ok) return { kind: 'later', why: `download answered ${img.status}` };
    if (!(img.headers.get('content-type') ?? '').startsWith('image/')) return { kind: 'later', why: 'download was not an image' };
    return { kind: 'found', bytes: new Uint8Array(await img.arrayBuffer()), etag: typeof file.etag === 'string' ? file.etag : null };
  } catch (e) {
    return { kind: 'later', why: e instanceof Error ? e.message : String(e) };
  }
}
