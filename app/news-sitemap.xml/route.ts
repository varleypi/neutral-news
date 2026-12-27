import { getArticlesPublishedSince } from '@/lib/supabase'
import { articlePath } from '@/lib/slug'
import { escapeXml, w3cDate } from '@/lib/xml'
import { SITE_NAME, canonical } from '@/lib/site'

/**
 * Served at /news-sitemap.xml — the Google News sitemap.
 *
 * Separate from /sitemap.xml because Google News reads a different document to
 * the general crawler: only articles published in the last two days belong in
 * it, and each entry carries the publication name, language and headline. A
 * regular sitemap listing every article ever published is the wrong shape for
 * it, and an oversized one is ignored.
 *
 * Registered in robots.txt, and the file Publisher Center is pointed at.
 */
export const revalidate = 3600

/** Google drops anything older than 48 hours from a news sitemap. */
const MAX_AGE_MS = 48 * 60 * 60 * 1000

export async function GET() {
  // As with the feed: an empty sitemap is a claim that nothing was published,
  // which is worse than briefly serving the previous one from cache. The query
  // throws on failure, which is what keeps the previous one up.
  const articles = await getArticlesPublishedSince(new Date(Date.now() - MAX_AGE_MS))

  const entries = articles
    .map(article => ({
      article,
      published: w3cDate(article.published_at) ?? w3cDate(`${article.date}T12:00:00Z`),
    }))
    .filter(
      (entry): entry is typeof entry & { published: string } =>
        Boolean(entry.article.headline && entry.published)
    )
    .map(({ article, published }) =>
      [
        '  <url>',
        `    <loc>${escapeXml(canonical(articlePath(article)))}</loc>`,
        '    <news:news>',
        '      <news:publication>',
        `        <news:name>${escapeXml(SITE_NAME)}</news:name>`,
        '        <news:language>en</news:language>',
        '      </news:publication>',
        `      <news:publication_date>${escapeXml(published)}</news:publication_date>`,
        `      <news:title>${escapeXml(article.headline)}</news:title>`,
        '    </news:news>',
        '  </url>',
      ].join('\n')
    )

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
        xmlns:news="http://www.google.com/schemas/sitemap-news/0.9">
${entries.join('\n')}
</urlset>
`

  return new Response(xml, {
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control':
        'public, max-age=600, s-maxage=3600, stale-while-revalidate=86400, stale-if-error=604800',
      'X-Content-Type-Options': 'nosniff',
    },
  })
}
