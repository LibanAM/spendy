import { fetchAll } from '@shared/paged';

const table = (n: number) => Array.from({ length: n }, (_, i) => ({ id: i }));
const reader = (rows: { id: number }[], error?: string) => jest.fn(async (from: number, to: number) => (error ? { data: null, error: { message: error } } : { data: rows.slice(from, to + 1), error: null }));

describe('fetchAll', () => {
  it('reads page after page until a short one, so nothing is lost to the 1,000 row limit', async () => {
    const page = reader(table(2350));
    const { data, error } = await fetchAll(page);
    expect(error).toBeNull();
    expect(data).toHaveLength(2350);
    expect(page.mock.calls).toEqual([[0, 999], [1000, 1999], [2000, 2999]]);
  });

  it('asks once more when the last page is exactly full', async () => {
    const page = reader(table(2000));
    expect((await fetchAll(page))!.data).toHaveLength(2000);
    expect(page).toHaveBeenCalledTimes(3);
  });

  it('handles an empty table and a missing list', async () => {
    expect((await fetchAll(reader([])))!.data).toEqual([]);
    expect((await fetchAll(async () => ({ data: null, error: null })))!.data).toEqual([]);
  });

  it('gives back the error instead of a partial list', async () => {
    expect(await fetchAll(reader(table(5), 'rls says no'))).toEqual({ data: null, error: { message: 'rls says no' } });
  });
});
