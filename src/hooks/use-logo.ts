import { logoUrl } from '@/lib/logos';
import { useHeldLogos, useMerchantDomains } from '@/lib/store';

/** The logo for a shop website, or null when there isn't one to show. */
export function useLogo(domain: string | null | undefined): string | null {
  return logoUrl(domain, useHeldLogos());
}

/**
 * The logo for a payment known only by its name (the Upcoming list), found via
 * the website of any past payment to the same shop.
 */
export function useMerchantLogo(name: string): string | null {
  return useLogo(useMerchantDomains().get(name.toLowerCase()));
}
