/**
 * Picking the other stories an article should link to.
 *
 * Until now an article page was a dead end: it linked to `/`, `/about`,
 * `/archive` and nothing else. Every story therefore had exactly one inbound
 * internal link — its edition page, three clicks from the homepage — and no
 * outbound ones. Google read that as 900-odd leaf pages of equal, minimal
 * importance and left them in *Discovered – currently not indexed*: known from
 * the sitemap, never fetched.
 *
 * Two kinds of link fix that, and this module picks both:
 *
 * - **Topical.** Stories that share distinctive words with this one. Scored by
 *   inverse document frequency, so "Senate" counts for more than "after" and a
 *   word that appears in every headline counts for nothing at all.
 * - **Adjacent in time.** Whatever ran either side of this story in the
 *   publishing order, used to pad the list when there aren't enough topical
 *   matches. That padding is deliberate rather than cosmetic: walking outward
 *   from each article chains the whole archive together, so a crawler that
 *   reaches any one story can reach every other without returning to an index.
 *
 * No database involved and no imports — the scoring is pure, so it can be
 * tested directly and run inside a cached server render without a round trip.
 */

/** The fields related-article scoring needs. A superset is fine. */
export interface RelatableArticle {
  id: number
  headline: string
  topic_label?: string | null
  date: string
}

/**
 * Words carrying no topical signal, dropped before scoring.
 *
 * Inverse document frequency would discount most of these on its own, but only
 * once the archive is large enough for the counts to mean something. The list
 * stays short on purpose: anything that could distinguish one story from
 * another — place names, institutions, verbs of action — belongs in the index.
 */
const STOPWORDS = new Set([
  'the', 'and', 'for', 'with', 'from', 'that', 'this', 'these', 'those', 'into',
  'over', 'after', 'amid', 'says', 'said', 'say', 'new', 'more', 'most', 'than',
  'its', 'his', 'her', 'their', 'our', 'has', 'have', 'had', 'was', 'were',
  'are', 'but', 'not', 'out', 'off', 'per', 'via', 'how', 'why', 'what', 'when',
  'who', 'will', 'would', 'could', 'should', 'may', 'might', 'can', 'about',
  'against', 'between', 'during', 'under', 'before', 'while', 'amid', 'ahead',
  'first', 'second', 'third', 'two', 'three', 'four', 'five', 'report',
  'reports', 'reported', 'announce', 'announces', 'announced',
])

/** Shortest word kept. Two-letter tokens are almost all noise ("us" aside). */
const MIN_TOKEN_LENGTH = 3

/**
 * Distinctive words in a headline, lowercased and de-accented.
 *
 * Returns a set: a word repeated in one headline is still one piece of
 * evidence about what the story is, and counting it twice would let a clumsy
 * headline outrank a precise match.
 */
export function tokenize(text: string): Set<string> {
  const words = String(text ?? '')
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/['‘’ʼ`]/g, '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)

  const tokens = new Set<string>()
  for (const word of words) {
    if (word.length < MIN_TOKEN_LENGTH) continue
    if (STOPWORDS.has(word)) continue
    // Bare numbers: vote tallies, dollar figures, ages. Two stories about
    // unrelated subjects routinely share "2026" or "100".
    if (/^\d+$/.test(word)) continue
    tokens.add(word)
  }
  return tokens
}

/** Headline plus topic label — everything we hold about an article's subject. */
function subjectTokens(article: RelatableArticle): Set<string> {
  return tokenize(`${article.headline} ${article.topic_label ?? ''}`)
}

/**
 * How many of the pool's articles each word appears in.
 *
 * The weight a shared word earns is `log(N / df)`, the standard inverse
 * document frequency: a word in one story out of 900 is strong evidence two
 * articles are about the same thing, a word in every story is none at all and
 * scores exactly zero.
 */
function documentFrequency(tokenSets: Set<string>[]): Map<string, number> {
  const df = new Map<string, number>()
  for (const tokens of tokenSets) {
    for (const token of tokens) {
      df.set(token, (df.get(token) ?? 0) + 1)
    }
  }
  return df
}

/**
 * Stories to link from `target`'s page, best match first.
 *
 * `pool` is the whole publishable archive, newest first — the order
 * `getAllArticleRefs` returns, which is also the order the padding walks.
 * Articles from the target's own edition are left out: those are listed
 * separately on the page, under the edition they ran in, and repeating them
 * here would spend the article's outbound links on five pages it already
 * links to.
 */
export function relatedArticles<T extends RelatableArticle>(
  target: RelatableArticle,
  pool: T[],
  limit = 5
): T[] {
  if (limit <= 0) return []

  const candidates = pool.filter(a => a.id !== target.id && a.date !== target.date)
  if (candidates.length === 0) return []

  // Tokenised once and used for both passes: over a whole archive this is most
  // of the CPU an article page spends.
  const tokenSets = candidates.map(subjectTokens)
  const df = documentFrequency(tokenSets)
  const total = candidates.length
  const targetTokens = subjectTokens(target)

  const scored: { article: T; score: number }[] = []
  for (const [i, article] of candidates.entries()) {
    let score = 0
    for (const token of tokenSets[i]) {
      if (!targetTokens.has(token)) continue
      const frequency = df.get(token) ?? 1
      score += Math.log(total / frequency)
    }
    if (score > 0) scored.push({ article, score })
  }

  // Ties break towards the more recent story, then the higher id, so the same
  // inputs always produce the same list — a page whose links shuffle between
  // renders teaches a crawler nothing about which of them matter.
  scored.sort(
    (a, b) =>
      b.score - a.score ||
      b.article.date.localeCompare(a.article.date) ||
      b.article.id - a.article.id
  )

  const picked: T[] = []
  const seen = new Set<number>([target.id])
  for (const { article } of scored) {
    if (picked.length >= limit) break
    if (seen.has(article.id)) continue
    seen.add(article.id)
    picked.push(article)
  }

  if (picked.length < limit) {
    for (const article of timeNeighbours(target, pool)) {
      if (picked.length >= limit) break
      if (seen.has(article.id) || article.date === target.date) continue
      seen.add(article.id)
      picked.push(article)
    }
  }

  return picked
}

/**
 * The pool walked outward from the target's position, nearest first.
 *
 * Alternating older/newer rather than taking the most recent articles is what
 * keeps the link graph connected. Padding every page with the latest five
 * stories would point the whole archive at one end of itself; stepping outward
 * means each story links to its neighbours in time and the chain runs from the
 * first edition to the current one.
 */
function timeNeighbours<T extends RelatableArticle>(
  target: RelatableArticle,
  pool: T[]
): T[] {
  let start = pool.findIndex(a => a.id === target.id)

  // A duplicate article is kept out of the index it is being matched against,
  // so fall back to where it would have sat by date.
  if (start === -1) {
    start = pool.findIndex(a => a.date <= target.date)
    if (start === -1) start = pool.length - 1
  }

  const out: T[] = []
  for (let step = 1; step <= pool.length; step++) {
    const after = pool[start + step]
    if (after) out.push(after)
    const before = pool[start - step]
    if (before) out.push(before)
  }
  return out
}
