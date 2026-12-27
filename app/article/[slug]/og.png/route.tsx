import { ImageResponse } from 'next/og'
import { getArticleCard } from '@/lib/supabase'
import { parseArticleParam } from '@/lib/slug'
import { OG_SIZE, OgCard } from '@/lib/og'

/*
 * Served at /article/<slug>/og.png — the card for one story.
 *
 * Drawing a card is the most CPU-hungry thing this site does, so the CDN keeps
 * it for as long as it will. That is safe because the URL carries the headline:
 * a re-worded story gets a new slug and with it a new card.
 *
 * Cached by header rather than ISR on purpose. An ISR entry would be written to
 * storage at some 40 KB per story, again after every deploy; a CDN entry costs
 * no ISR writes at all.
 */
const CARD_CACHE = 'public, max-age=86400, s-maxage=2592000, stale-while-revalidate=2592000'

/** No such story — yet, perhaps. */
const MISSING_CACHE = 'public, max-age=300, s-maxage=3600'

/** The database could not be read. Long enough to absorb a burst, no longer. */
const FAILED_CACHE = 'public, max-age=0, s-maxage=60'

export async function GET(_request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const id = parseArticleParam(slug)

  let article: Awaited<ReturnType<typeof getArticleCard>> = null
  let cacheControl = MISSING_CACHE
  try {
    article = id === null ? null : await getArticleCard(id)
    if (article) cacheControl = CARD_CACHE
  } catch (error) {
    console.error('og.png:', error)
    cacheControl = FAILED_CACHE
  }

  // A scraper that asks for a card we cannot build gets the generic one rather
  // than a 404 — a missing image is what makes a shared link look broken.
  const card = article
    ? <OgCard headline={article.headline} kicker={article.topic_label} />
    : <OgCard headline="Five top stories. Zero spin." kicker="Today's edition" />

  return new ImageResponse(card, { ...OG_SIZE, headers: { 'Cache-Control': cacheControl } })
}
