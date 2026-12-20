import Link from 'next/link'
import { LIST_EDITION, LIST_RELATED } from '@/lib/analytics'
import HeadlineList, { type HeadlineItem } from './HeadlineList'

interface Props {
  /** Edition date of the article this sits under, `YYYY-MM-DD`. */
  edition: string
  /** The rest of that edition, in the order the edition ranks them. */
  sameEdition: HeadlineItem[]
  /** Stories from other editions on the same subject, best match first. */
  related: HeadlineItem[]
}

function formatDate(date: string): string {
  return new Date(`${date}T12:00:00Z`).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    timeZone: 'UTC',
  })
}

/**
 * Where an article page sends a reader next.
 *
 * It also gives every story the inbound links it never had. Before this, an
 * article linked to `/`, `/about` and `/archive` and nothing else, which left
 * each one holding a single internal link — from its edition page — and
 * passing none on. The edition link here is the visible counterpart of the
 * breadcrumb already in the page's structured data, which claimed a trail
 * through `/archive/<date>` that no link on the page actually offered.
 */
export default function ArticleFooterNav({ edition, sameEdition, related }: Props) {
  if (sameEdition.length === 0 && related.length === 0) return null

  const editionLabel = formatDate(edition)

  return (
    <nav aria-label="More stories" className="mt-12 pt-8 border-t border-slate-200 space-y-10">
      {sameEdition.length > 0 && (
        <section>
          <h2 className="text-[11px] uppercase tracking-widest text-slate-500 font-semibold mb-3">
            Also in the {editionLabel} edition
          </h2>
          <HeadlineList articles={sameEdition} listName={LIST_EDITION} />
          <Link
            href={`/archive/${edition}`}
            className="mt-3 inline-block text-xs text-slate-500 hover:text-slate-900 transition-colors"
          >
            The full {editionLabel} edition →
          </Link>
        </section>
      )}

      {related.length > 0 && (
        <section>
          <h2 className="text-[11px] uppercase tracking-widest text-slate-500 font-semibold mb-3">
            Related coverage
          </h2>
          <HeadlineList articles={related} listName={LIST_RELATED} showDate />
        </section>
      )}
    </nav>
  )
}
