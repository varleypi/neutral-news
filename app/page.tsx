import type { Metadata } from 'next'
import Link from 'next/link'
import { getTodaysArticles, getLatestDate, getAllArticleRefs, isDemoMode } from '@/lib/supabase'
import { alternatesFor } from '@/lib/site'
import { LIST_RECENT } from '@/lib/analytics'
import ArticleCard from '@/components/ArticleCard'
import AdSlot from '@/components/AdSlot'
import HeadlineList from '@/components/HeadlineList'

// Hourly, so a new edition shows up promptly even without the pipeline's
// redeploy. One route, so the short window costs little.
export const revalidate = 3600

export const metadata: Metadata = {
  alternates: alternatesFor('/'),
}

/**
 * How many earlier stories to list under today's five.
 *
 * The front page is the one page on this site with any standing in search, and
 * until now it passed that on to exactly five URLs — everything else was two
 * or three clicks away behind the archive index. Listing the last few weeks
 * here puts them one click from the strongest page on the site.
 */
const RECENT_COUNT = 24

export default async function HomePage() {
  const date = await getLatestDate()
  const articles = await getTodaysArticles(date)

  const todaysIds = new Set(articles.map(a => a.id))
  const recent = (await getAllArticleRefs())
    .filter(a => !todaysIds.has(a.id))
    .slice(0, RECENT_COUNT)

  const displayDate = new Date(date + 'T12:00:00Z').toLocaleDateString('en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  })

  return (
    <div>
      {isDemoMode && (
        <div className="mb-8 px-3 py-2 bg-amber-50 border border-amber-200 rounded text-xs text-amber-700">
          Demo mode — displaying sample articles. Connect Supabase to show live AI-generated news.
        </div>
      )}

      <div className="mb-8 flex items-baseline justify-between border-b border-slate-200 pb-3">
        <h2 className="font-serif text-2xl text-slate-900">Today&apos;s Top Stories</h2>
        <span className="text-xs text-slate-400">{displayDate}</span>
      </div>

      {articles.length === 0 ? (
        <div className="py-20 text-center text-slate-400">
          <p className="text-sm">No articles available for {displayDate}.</p>
          <p className="text-xs mt-1">The next edition publishes at 08:00 EST.</p>
        </div>
      ) : (
        <div>
          {articles.map((article, i) => (
            <div key={article.id}>
              <ArticleCard article={article} rank={i + 1} />
              {i === 1 && <AdSlot slot="home-infeed" format="horizontal" />}
            </div>
          ))}
        </div>
      )}

      {recent.length > 0 && (
        <section className="mt-14">
          <h2 className="text-[11px] uppercase tracking-widest text-slate-500 font-semibold mb-3 pb-2 border-b border-slate-100">
            Earlier stories
          </h2>
          <HeadlineList articles={recent} listName={LIST_RECENT} showDate />
          <Link
            href="/archive"
            className="mt-4 inline-block text-xs text-slate-500 hover:text-slate-900 transition-colors"
          >
            Every edition we have published →
          </Link>
        </section>
      )}

      <AdSlot slot="home-footer" format="horizontal" />

      <div className="mt-12 pt-6 border-t border-slate-100 text-xs text-slate-400 leading-relaxed space-y-2">
        <p>
          Stories are selected by breadth of coverage across major outlets, written from verifiable
          facts only, independently fact-checked, and validated before publication.{' '}
          <Link href="/about" className="underline decoration-slate-300 underline-offset-2 hover:text-slate-600">
            Read our full methodology
          </Link>
          .
        </p>
        <p>
          Looking for an earlier edition?{' '}
          <Link href="/archive" className="underline decoration-slate-300 underline-offset-2 hover:text-slate-600">
            Browse the full archive
          </Link>
          .
        </p>
      </div>
    </div>
  )
}
