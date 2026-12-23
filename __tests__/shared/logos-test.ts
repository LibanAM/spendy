import { cleanDomain, domainsToLookUp, fetchLogo, MIN_CONFIDENCE } from '@shared/logos';

describe('cleanDomain', () => {
  it('reduces an address to the bare website', () => {
    expect(cleanDomain('Tesco.com')).toBe('tesco.com');
    expect(cleanDomain(' https://www.Tesco.com/groceries?x=1 ')).toBe('tesco.com');
    expect(cleanDomain('costa.co.uk')).toBe('costa.co.uk');
  });
  it('refuses anything that is not a website name', () => {
    expect(cleanDomain(null)).toBeNull();
    expect(cleanDomain(undefined)).toBeNull();
    expect(cleanDomain('')).toBeNull();
    expect(cleanDomain('not a site')).toBeNull();
    expect(cleanDomain('localhost')).toBeNull();
    expect(cleanDomain('../etc/passwd')).toBeNull();
  });
});

describe('domainsToLookUp', () => {
  const now = new Date('2026-12-23T12:00:00Z');
  const t = (brand_domain: string | null, brand_confidence: number | string | null = null) => ({ brand_domain, brand_confidence });

  it('lists each new shop once', () => {
    expect(domainsToLookUp([t('tesco.com'), t('www.tesco.com'), t('costa.co.uk'), t(null), t('junk')], [], now)).toEqual(['tesco.com', 'costa.co.uk']);
  });
  it('skips shops already held, and "no logo" answers that are still fresh', () => {
    const known = [
      { domain: 'tesco.com', status: 'found' as const, retry_after: null },
      { domain: 'fresh.com', status: 'missing' as const, retry_after: '2027-01-10T00:00:00Z' },
      { domain: 'stale.com', status: 'missing' as const, retry_after: '2026-12-01T00:00:00Z' },
      { domain: 'odd.com', status: 'missing' as const, retry_after: null },
    ];
    expect(domainsToLookUp([t('tesco.com'), t('fresh.com'), t('stale.com'), t('odd.com')], known, now)).toEqual(['stale.com', 'odd.com']);
  });
  it('ignores weak guesses but accepts older payments with no score', () => {
    expect(domainsToLookUp([t('weak.com', MIN_CONFIDENCE - 0.1), t('ok.com', '0.9'), t('old.com', null), t('edge.com', MIN_CONFIDENCE)], [], now)).toEqual(['ok.com', 'old.com', 'edge.com']);
  });
});

describe('fetchLogo', () => {
  const json = (status: number, body: unknown = {}) => ({ status, ok: status >= 200 && status < 300, json: async () => body });
  let fetchMock: jest.Mock;
  beforeEach(() => {
    fetchMock = jest.fn();
    global.fetch = fetchMock as unknown as typeof fetch;
  });

  const answer = (url: unknown = 'https://cdn.example.com/x', etag?: unknown) => json(200, { data: { url, ...(etag === undefined ? {} : { etag }) } });
  const image = (bytes: number[] = [], type = 'image/webp') => ({ ok: true, status: 200, headers: { get: () => type }, arrayBuffer: async () => new Uint8Array(bytes).buffer });

  it('looks the website up with the secret key, then downloads a WebP', async () => {
    fetchMock.mockResolvedValueOnce(answer('https://cdn.example.com/tesco?sig=abc', 'e1')).mockResolvedValueOnce(image([1, 2, 3]));
    const r = await fetchLogo('tesco.com', 'sk_1');
    expect(r).toEqual({ kind: 'found', bytes: new Uint8Array([1, 2, 3]), etag: 'e1' });
    expect(fetchMock.mock.calls[0][0]).toBe('https://api.logo.dev/v2/brands/logo?domain=tesco.com');
    expect(fetchMock.mock.calls[0][1].headers.Authorization).toBe('Bearer sk_1');
    const link = String(fetchMock.mock.calls[1][0]);
    expect(link).toContain('format=webp');
    expect(link).toContain('size=256');
    expect(link).toContain('sig=abc');
  });
  it('copes with an answer that has no etag', async () => {
    fetchMock.mockResolvedValueOnce(answer()).mockResolvedValueOnce(image());
    expect(await fetchLogo('x.com', 'k')).toMatchObject({ kind: 'found', etag: null });
    fetchMock.mockResolvedValueOnce(answer('https://cdn.example.com/x', 42)).mockResolvedValueOnce(image());
    expect(await fetchLogo('x.com', 'k')).toMatchObject({ kind: 'found', etag: null });
  });
  it('says "no logo" only for a plain "not found"', async () => {
    fetchMock.mockResolvedValueOnce(json(404));
    expect(await fetchLogo('nobody.com', 'k')).toEqual({ kind: 'missing' });
  });
  it('stops everything when the key is refused or the limit is hit', async () => {
    fetchMock.mockResolvedValueOnce(json(401));
    expect(await fetchLogo('a.com', 'k')).toMatchObject({ kind: 'stop', reason: expect.stringContaining('LOGO_DEV_SECRET_KEY') });
    fetchMock.mockResolvedValueOnce(json(403));
    expect(await fetchLogo('a.com', 'k')).toMatchObject({ kind: 'stop' });
    fetchMock.mockResolvedValueOnce(json(429));
    expect(await fetchLogo('a.com', 'k')).toMatchObject({ kind: 'stop', reason: expect.stringContaining('429') });
  });
  it('tries again later, saying why, when the brand is still being prepared or something goes wrong', async () => {
    fetchMock.mockResolvedValueOnce(json(202));
    expect(await fetchLogo('a.com', 'k')).toEqual({ kind: 'later', why: 'lookup answered 202' });
    fetchMock.mockResolvedValueOnce(json(500));
    expect(await fetchLogo('a.com', 'k')).toEqual({ kind: 'later', why: 'lookup answered 500' });
    fetchMock.mockResolvedValueOnce(json(200, { url: 'https://old-shape.example.com/x', other: 1 }));
    expect(await fetchLogo('a.com', 'k')).toEqual({ kind: 'later', why: 'lookup answer had no data.url (keys: url,other)' });
    fetchMock.mockResolvedValueOnce(json(200, null));
    expect(await fetchLogo('a.com', 'k')).toEqual({ kind: 'later', why: 'lookup answer had no data.url (keys: none)' });
    fetchMock.mockResolvedValueOnce(answer('http://insecure.example.com/x'));
    expect(await fetchLogo('a.com', 'k')).toEqual({ kind: 'later', why: 'download link was not https' });
    fetchMock.mockResolvedValueOnce(answer()).mockResolvedValueOnce({ ok: false, status: 403 });
    expect(await fetchLogo('a.com', 'k')).toEqual({ kind: 'later', why: 'download answered 403' });
    fetchMock.mockResolvedValueOnce(answer()).mockResolvedValueOnce(image([1], 'text/html'));
    expect(await fetchLogo('a.com', 'k')).toEqual({ kind: 'later', why: 'download was not an image' });
    fetchMock.mockResolvedValueOnce(answer()).mockResolvedValueOnce({ ok: true, status: 200, headers: { get: () => null }, arrayBuffer: async () => new ArrayBuffer(0) });
    expect(await fetchLogo('a.com', 'k')).toEqual({ kind: 'later', why: 'download was not an image' });
    fetchMock.mockRejectedValueOnce(new Error('offline'));
    expect(await fetchLogo('a.com', 'k')).toEqual({ kind: 'later', why: 'offline' });
    fetchMock.mockRejectedValueOnce('odd');
    expect(await fetchLogo('a.com', 'k')).toEqual({ kind: 'later', why: 'odd' });
  });
});
