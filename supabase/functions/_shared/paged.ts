// Supabase hands back at most 1,000 rows per request, however big a `limit` asks
// for, and says nothing when it cuts a list short. Anything that may hold more
// rows than that (payments, mostly) is read a page at a time with this.

export const PAGE_SIZE = 1000;

type Page<T> = PromiseLike<{ data: T[] | null; error: { message: string } | null }>;

/**
 * Reads every row of a query. `page(from, to)` must run the same ordered query
 * for rows `from` to `to` (both included), e.g. `q.order('id').range(from, to)`.
 * The order has to be total (end it with the id), or rows can repeat or go missing
 * between pages.
 */
export async function fetchAll<T>(page: (from: number, to: number) => Page<T>, size = PAGE_SIZE) {
  const rows: T[] = [];
  for (let from = 0; ; from += size) {
    const { data, error } = await page(from, from + size - 1);
    if (error) return { data: null, error };
    rows.push(...(data ?? []));
    if ((data?.length ?? 0) < size) return { data: rows, error: null };
  }
}
