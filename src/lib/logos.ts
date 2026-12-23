// Where a shop's logo lives: the sync keeps each one in Supabase storage as
// <website>.webp. The app only shows a logo it knows is there.

import { cleanDomain } from '@shared/logos';

/** The logo's address for a shop website, or null when we hold none (or there is no backend). */
export function logoUrl(domain: string | null | undefined, held: ReadonlySet<string>): string | null {
  const base = process.env.EXPO_PUBLIC_SUPABASE_URL;
  const d = cleanDomain(domain);
  return base && d && held.has(d) ? `${base}/storage/v1/object/public/merchant-logos/${d}.webp` : null;
}
