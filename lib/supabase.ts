import { cache } from 'react'
import { createClient } from '@supabase/supabase-js'
import { NeutralArticle } from './types'
import { MOCK_ARTICLES } from './mockData'
import { uncachedFetch } from './uncached-fetch'

const isDemoMode =
  !process.env.NEXT_PUBLIC_SUPABASE_URL ||
  process.env.NEXT_PUBLIC_SUPABASE_URL === 'your-supabase-url'

/** What PostgREST answers when `.single()` matches no row — not a failure. */
const NO_ROWS = 'PGRST116'

/*
 * Queries throw when the database cannot be read; they never pass a failure off
 * as "nothing found". Pages are cached for hours, so an empty front page or a
 * 404 rendered during a brief outage would be served for hours too. When a
 * render throws, the cached copy stays up and the next request tries again.
 */

function getClient() {
  // Frontend uses the anon (public) key only — never the service role key.
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { global: { fetch: uncachedFetch } }
  )
}

export async function getTodaysArticles(date?: string): Promise<NeutralArticle[]> {
  if (isDemoMode) return MOCK_ARTICLES

  const targetDate = date ?? new Date().toISOString().split('T')[0]
  const supabase = getClient()

  const { data, error } = await supabase
    .from('neutral_articles')
    .select('*')
    .eq('date', targetDate)
    .eq('validation_approved', true)
    .order('outlet_count', { ascending: false })
    .limit(5)

  if (error) throw new Error(`Failed to fetch articles: ${error.message}`)
  return (data ?? []) as NeutralArticle[]
}

/**
 * One approved article by id.
 *
 * Wrapped in React's `cache` so the three things that need it while rendering
 * an article URL — `generateMetadata`, the page itself, and the JSON-LD builder
 * — share a single query per request instead of issuing three.
 */
export const getArticle = cache(async (id: number): Promise<NeutralArticle | null> => {
  // Reject anything that isn't a plausible row id before it reaches the database
  if (!Number.isInteger(id) || id < 1 || id > Number.MAX_SAFE_INTEGER) return null

  if (isDemoMode) return MOCK_ARTICLES.find(a => a.id === id) ?? null

  const supabase = getClient()
  const { data, error } = await supabase
    .from('neutral_articles')
    .select('*')
    .eq('id', id)
    .eq('validation_approved', true)
    .single()

  if (error?.code === NO_ROWS) return null
  if (error) throw new Error(`Failed to fetch article ${id}: ${error.message}`)
  return data as NeutralArticle
})

/** The two fields a social card prints, without the article body behind them. */
export async function getArticleCard(
  id: number
): Promise<Pick<NeutralArticle, 'headline' | 'topic_label'> | null> {
  if (isDemoMode) return MOCK_ARTICLES.find(a => a.id === id) ?? null

  const { data, error } = await getClient()
    .from('neutral_articles')
    .select('headline, topic_label')
    .eq('id', id)
    .eq('validation_approved', true)
    .single()

  if (error?.code === NO_ROWS) return null
  if (error) throw new Error(`Failed to fetch card for article ${id}: ${error.message}`)
  return data
}

/**
 * Latest articles for the RSS feed.
 *
 * Duplicates are excluded for the same reason they are kept out of the sitemap:
 * their pages declare a different URL as canonical, so advertising them to feed
 * readers — Spin Detector among them — would push subscribers to a page that
 * points somewhere else.
 *
 * Failure is reported to the caller rather than thrown. An empty *feed* is not
 * a reasonable thing to serve — a subscriber that fetches one while the database is unreachable sees
 * the publication go silent, and a caching proxy can hold that emptiness for as
 * long as the response says it may. Callers decide what to do with `ok: false`.
 */
export async function getRecentArticles(
  limit = 20
): Promise<{ articles: NeutralArticle[]; ok: boolean }> {
  if (isDemoMode) return { articles: MOCK_ARTICLES, ok: true }

  const supabase = getClient()
  const { data, error } = await supabase
    .from('neutral_articles')
    .select('*')
    .eq('validation_approved', true)
    .is('canonical_article_id', null)
    .order('published_at', { ascending: false })
    .limit(limit)

  if (error) {
    console.error(`Failed to fetch recent articles: ${error.message}`)
    return { articles: [], ok: false }
  }
  return { articles: (data ?? []) as NeutralArticle[], ok: true }
}

/**
 * Articles published since `since`, for the Google News sitemap.
 *
 * Filtered in the database and limited to the columns the sitemap prints. The
 * file covers two days, so fetching the whole archive with article bodies to
 * discard nearly all of it was the most expensive query on the site.
 */
export async function getArticlesPublishedSince(since: Date): Promise<ArticleRef[]> {
  if (isDemoMode) return MOCK_ARTICLES

  const { data, error } = await getClient()
    .from('neutral_articles')
    .select('id, headline, topic_label, date, published_at')
    .eq('validation_approved', true)
    .is('canonical_article_id', null)
    .gte('published_at', since.toISOString())
    .order('published_at', { ascending: false })
    // Google's own cap for the file. Five stories a day never approaches it.
    .limit(1000)

  if (error) throw new Error(`Failed to fetch newly published articles: ${error.message}`)
  return (data ?? []) as ArticleRef[]
}

/** Every approved article for one edition date, ranked as the homepage ranks them. */
export async function getArticlesByDate(date: string): Promise<NeutralArticle[]> {
  if (isDemoMode) return MOCK_ARTICLES

  const supabase = getClient()
  const { data, error } = await supabase
    .from('neutral_articles')
    .select('*')
    .eq('date', date)
    .eq('validation_approved', true)
    .order('outlet_count', { ascending: false })

  if (error) throw new Error(`Failed to fetch articles for ${date}: ${error.message}`)
  return (data ?? []) as NeutralArticle[]
}

export interface ArchiveDay {
  date: string
  count: number
  headlines: string[]
}

/**
 * Every edition date that has published articles, newest first.
 *
 * Supabase has no DISTINCT/GROUP BY over the REST API, so we pull the light
 * columns for all approved rows and group in memory. At five articles a day
 * this stays in the low thousands of rows for years.
 */
export async function getArchiveDays(): Promise<ArchiveDay[]> {
  if (isDemoMode) {
    return [{ date: '2026-06-03', count: MOCK_ARTICLES.length, headlines: MOCK_ARTICLES.map(a => a.headline) }]
  }

  const supabase = getClient()
  const { data, error } = await supabase
    .from('neutral_articles')
    .select('date, headline, outlet_count')
    .eq('validation_approved', true)
    .order('date', { ascending: false })
    .order('outlet_count', { ascending: false })
    .limit(5000)

  if (error) throw new Error(`Failed to fetch archive days: ${error.message}`)

  const byDate = new Map<string, string[]>()
  for (const row of (data ?? []) as { date: string; headline: string }[]) {
    const list = byDate.get(row.date)
    if (list) list.push(row.headline)
    else byDate.set(row.date, [row.headline])
  }

  return [...byDate.entries()].map(([date, headlines]) => ({
    date,
    count: headlines.length,
    headlines,
  }))
}

/**
 * Minimal article rows for the sitemap — id and dates only, no bodies.
 *
 * Articles flagged as duplicates of an earlier story are excluded: they declare
 * the original as their canonical URL, so listing them here would ask crawlers
 * to index pages we have already told them not to treat as authoritative.
 */
export interface ArticleRef {
  id: number
  /** Needed to build the URL: article paths are `/article/<headline-slug>-<id>`. */
  headline: string
  /** Carried for related-article scoring, which weighs it alongside the headline. */
  topic_label: string
  date: string
  published_at: string
  last_updated_at?: string | null
}

/**
 * Cached per request, because two different parts of one render want it: the
 * sitemap lists these rows, and an article page picks the stories it links to
 * out of them. At five stories a day the table stays in the low thousands of
 * rows for years, and these columns are small enough that matching in memory
 * costs less than a second round trip to the database.
 */
export const getAllArticleRefs = cache(async (): Promise<ArticleRef[]> => {
  if (isDemoMode) {
    return MOCK_ARTICLES.map(a => ({
      id: a.id,
      headline: a.headline,
      topic_label: a.topic_label,
      date: a.date,
      published_at: a.published_at,
    }))
  }

  const supabase = getClient()
  const { data, error } = await supabase
    .from('neutral_articles')
    .select('id, headline, topic_label, date, published_at, last_updated_at')
    .eq('validation_approved', true)
    .is('canonical_article_id', null)
    .order('published_at', { ascending: false })
    .limit(5000)

  if (error) throw new Error(`Failed to fetch article refs: ${error.message}`)
  return (data ?? []) as ArticleRef[]
})

export async function getLatestDate(): Promise<string> {
  if (isDemoMode) return '2026-06-03'

  const supabase = getClient()
  const { data, error } = await supabase
    .from('neutral_articles')
    .select('date')
    .eq('validation_approved', true)
    .order('date', { ascending: false })
    .limit(1)
    .single()

  if (error && error.code !== NO_ROWS) {
    throw new Error(`Failed to fetch the latest edition date: ${error.message}`)
  }
  return data?.date ?? new Date().toISOString().split('T')[0]
}

export { isDemoMode }
