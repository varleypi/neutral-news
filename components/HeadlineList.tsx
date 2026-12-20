import { articlePath } from '@/lib/slug'
import ArticleLink from './ArticleLink'

export interface HeadlineItem {
  id: number
  headline: string
  topic_label?: string | null
  date: string
}

interface Props {
  articles: HeadlineItem[]
  /** One of the LIST_* constants in `lib/analytics`. */
  listName: string
  /** Show each story's edition date. Off within a single edition's own list. */
  showDate?: boolean
}

function shortDate(date: string): string {
  return new Date(`${date}T12:00:00Z`).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  })
}

/**
 * A compact list of headlines, used wherever a page points at other stories.
 *
 * `prefetch={false}` throughout: these lists are long — up to thirty links on
 * the front page — and Next prefetches every link that scrolls into view. For
 * a secondary list most of those fetches are for pages nobody opens, and each
 * one is a function invocation. It costs the links nothing as navigation, and
 * nothing at all as crawl signal: the `<a href>` is in the server-rendered
 * HTML either way, which is the only part a crawler reads.
 */
export default function HeadlineList({ articles, listName, showDate = false }: Props) {
  if (articles.length === 0) return null

  return (
    <ul className="divide-y divide-slate-100 border-t border-slate-100">
      {articles.map((article, i) => (
        <li key={article.id} className="py-3">
          <ArticleLink
            href={articlePath(article)}
            articleId={article.id}
            headline={article.headline}
            rank={i + 1}
            listName={listName}
            prefetch={false}
            className="group block"
          >
            <span className="font-serif text-[15px] leading-snug text-slate-800 group-hover:text-slate-500 transition-colors">
              {article.headline}
            </span>
            <span className="mt-1 flex flex-wrap items-center gap-x-3 text-[11px] text-slate-400">
              {article.topic_label && (
                <span className="uppercase tracking-widest">{article.topic_label}</span>
              )}
              {showDate && <span>{shortDate(article.date)}</span>}
            </span>
          </ArticleLink>
        </li>
      ))}
    </ul>
  )
}
