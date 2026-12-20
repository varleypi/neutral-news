import Link from 'next/link'
import { NeutralArticle } from '@/lib/types'
import ValidationBadge from './ValidationBadge'
import AdSlot from './AdSlot'
import ArticleFooterNav from './ArticleFooterNav'
import type { HeadlineItem } from './HeadlineList'

interface Props {
  article: NeutralArticle
  /**
   * Path of the earlier article this one duplicates, when it duplicates one.
   * Resolved by the page, which has to load that article anyway to build the
   * canonical tag — linking `/article/<id>` here would send readers through a
   * redirect on every click.
   */
  originalPath?: string | null
  /** The rest of the edition this story ran in. */
  sameEdition?: HeadlineItem[]
  /** Stories on the same subject from other editions. */
  related?: HeadlineItem[]
}

export default function ArticleDetail({
  article,
  originalPath,
  sameEdition = [],
  related = [],
}: Props) {
  const publishedDate = new Date(article.published_at).toLocaleDateString('en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  })

  const publishedTime = new Date(article.published_at).toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    timeZoneName: 'short',
  })

  const updatedStamp = article.last_updated_at
    ? new Date(article.last_updated_at).toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      })
    : null

  const paragraphs = article.body.split('\n\n').filter(Boolean)

  return (
    <div className="max-w-2xl mx-auto">
      <Link
        href="/"
        className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-800 transition-colors mb-8"
      >
        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5L8.25 12l7.5-7.5" />
        </svg>
        Today&apos;s news
      </Link>

      {/* Published before the pipeline tracked continuing stories, so this page
          covers the same event as an earlier one. It points readers (and, via
          the canonical tag, crawlers) at the original. */}
      {originalPath && (
        <div className="mb-6 px-4 py-3 border border-slate-200 rounded bg-slate-50 text-sm text-slate-600">
          This story was also covered in an earlier edition.{' '}
          <Link
            href={originalPath}
            className="font-medium text-slate-900 underline decoration-slate-300 underline-offset-2 hover:decoration-slate-500"
          >
            Read the original report
          </Link>
          .
        </div>
      )}

      <div className="mb-2">
        <span className="text-[11px] uppercase tracking-widest text-slate-400 font-medium">
          {article.topic_label}
        </span>
      </div>

      <h1 className="font-serif text-3xl sm:text-4xl text-slate-900 leading-tight mb-5">
        {article.headline}
      </h1>

      <p className="text-lg text-slate-600 leading-relaxed border-l-2 border-slate-900 pl-4 mb-6">
        {article.summary}
      </p>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-400 mb-8 pb-6 border-b border-slate-200">
        <span>{publishedDate} · {publishedTime}</span>
        {updatedStamp && (
          <span className="text-slate-500">Updated {updatedStamp} as the story developed</span>
        )}
        <span>{article.outlet_count} outlets reporting</span>
        <span className="uppercase">Sources: {article.sources_used.join(', ')}</span>
      </div>

      {article.key_facts.length > 0 && (
        <div className="border border-slate-200 rounded p-5 bg-slate-50 mb-8">
          <h3 className="text-[11px] uppercase tracking-widest text-slate-500 font-semibold mb-3">
            Key Facts
          </h3>
          <ul className="space-y-2">
            {article.key_facts.map((fact, i) => (
              <li key={i} className="flex gap-2.5 text-sm text-slate-700">
                <span className="text-slate-300 flex-shrink-0">—</span>
                {fact}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="mb-10">
        {paragraphs.map((para, i) => (
          <p key={i} className="font-serif text-slate-800 leading-[1.8] mb-5 text-[17px]">
            {para}
          </p>
        ))}
      </div>

      {article.references?.length > 0 && (
        <div className="mb-6">
          <h3 className="text-[11px] uppercase tracking-widest text-slate-500 font-semibold mb-3">
            References
          </h3>
          <ol className="space-y-1.5">
            {article.references.map((ref, i) => (
              <li key={i} className="flex gap-2.5 text-xs text-slate-500 leading-relaxed">
                <span className="flex-shrink-0 tabular-nums text-slate-400">{i + 1}.</span>
                <span>{ref}</span>
              </li>
            ))}
          </ol>
        </div>
      )}

      <ValidationBadge article={article} />

      <ArticleFooterNav edition={article.date} sameEdition={sameEdition} related={related} />

      <AdSlot slot="article-footer" format="rectangle" />

      <div className="mt-8 pt-6 border-t border-slate-200">
        <p className="text-xs text-slate-400 leading-relaxed">
          This article was generated by an AI pipeline that identifies the most-reported stories of
          the day from SpinDetector.com, writes a neutral account using only verifiable facts from
          source coverage, and validates the result through independent review by both Claude
          (Anthropic) and Grok (xAI). No editorial judgment has been applied.{' '}
          <Link href="/about" className="underline decoration-slate-300 underline-offset-2 hover:text-slate-600">
            Read our methodology
          </Link>
          . Corrections:{' '}
          <a href="mailto:piers@spindetector.com" className="underline decoration-slate-300 underline-offset-2 hover:text-slate-600">
            piers@spindetector.com
          </a>
        </p>
      </div>
    </div>
  )
}
