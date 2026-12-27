import { fetch as undiciFetch } from 'undici'

/**
 * A `fetch` that Next.js does not cache.
 *
 * Next patches the global `fetch`, and on any route that exports `revalidate`
 * it stores every response in the Data Cache. For this site that was a second
 * cache underneath the first: the rendered page is already kept by ISR (or the
 * CDN), so each database read was written to storage again, billed as ISR
 * writes, and never usefully read back.
 *
 * It also got in the way of longer windows. The Data Cache outlives a
 * deployment, so the rebuild the pipeline triggers for a new edition could be
 * handed the previous edition's query results.
 *
 * `cache: 'no-store'` is not the fix: it opts the whole route out of static
 * rendering. Going round the patched global leaves the route's own
 * `revalidate` as the only cache there is.
 */
export const uncachedFetch = undiciFetch as unknown as typeof globalThis.fetch
