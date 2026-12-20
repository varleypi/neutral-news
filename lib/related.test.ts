import test from 'node:test'
import assert from 'node:assert/strict'
import { relatedArticles, tokenize } from './related.ts'

/** Pool rows, newest first — the order `getAllArticleRefs` returns. */
function pool(...rows: [number, string, string][]) {
  return rows.map(([id, date, headline]) => ({ id, date, headline, topic_label: '' }))
}

test('tokenize keeps distinctive words and drops filler', () => {
  assert.deepEqual(
    [...tokenize('Senate Passes the Budget Bill After Three-Day Debate')],
    ['senate', 'passes', 'budget', 'bill', 'day', 'debate']
  )
})

test('tokenize drops bare numbers, which collide across unrelated stories', () => {
  assert.deepEqual([...tokenize('Fed Holds Rate at 4.5% in 2026')], ['fed', 'holds', 'rate'])
})

test('tokenize folds accents and elides apostrophes, as the slug does', () => {
  assert.deepEqual([...tokenize("Bogotá's Mayor Resigns")], ['bogotas', 'mayor', 'resigns'])
})

test('tokenize counts a repeated word once', () => {
  assert.deepEqual([...tokenize('Tariffs on Tariffs')], ['tariffs'])
})

test('a shared subject outranks a shared common word', () => {
  const index = pool(
    [5, '2026-12-05', 'Senate Confirms New Trade Representative'],
    [4, '2026-12-04', 'Wildfires Force Evacuations Across Northern Greece'],
    [3, '2026-12-03', 'Senate Passes Tariff Relief Bill 58-41'],
    [2, '2026-12-02', 'Flooding Closes Rail Lines in Northern England']
  )
  const target = { id: 9, date: '2026-12-09', headline: 'Senate Sends Tariff Bill to the President' }

  const [first] = relatedArticles(target, index, 2)
  assert.equal(first.id, 3, 'the other tariff story should come first')
})

test('the article itself and the rest of its edition are left out', () => {
  const index = pool(
    [3, '2026-12-03', 'Senate Passes Tariff Relief Bill'],
    [2, '2026-12-03', 'Senate Opens Debate on Tariff Relief'],
    [1, '2026-12-01', 'Senate Tariff Hearing Opens']
  )
  const target = index[0]

  const ids = relatedArticles(target, index, 5).map(a => a.id)
  assert.deepEqual(ids, [1], 'same-day story 2 belongs to the edition list, not this one')
})

test('with nothing topical in common the list falls back to neighbours in time', () => {
  const index = pool(
    [5, '2026-12-05', 'Monsoon Rains Flood Dhaka'],
    [4, '2026-12-04', 'Copper Prices Hit Four-Year High'],
    [3, '2026-12-03', 'Orbital Telescope Sends First Images'],
    [2, '2026-12-02', 'Rail Strike Halts Freight in Chile'],
    [1, '2026-12-01', 'Coral Bleaching Spreads Off Queensland']
  )
  const target = index[2] // the telescope story, which shares no words with any of them

  const ids = relatedArticles(target, index, 4).map(a => a.id)
  assert.deepEqual(ids, [2, 4, 1, 5], 'outward from the target: older, newer, older, newer')
})

test('topical matches are padded out to the limit, never duplicated', () => {
  const index = pool(
    [4, '2026-12-04', 'Copper Prices Hit Four-Year High'],
    [3, '2026-12-03', 'Senate Passes Tariff Relief Bill'],
    [2, '2026-12-02', 'Rail Strike Halts Freight in Chile'],
    [1, '2026-12-01', 'Coral Bleaching Spreads Off Queensland']
  )
  const target = { id: 9, date: '2026-12-09', headline: 'Senate Tariff Bill Clears Committee' }

  const picked = relatedArticles(target, index, 3)
  assert.equal(picked.length, 3)
  assert.equal(picked[0].id, 3, 'the topical match leads')
  assert.equal(new Set(picked.map(a => a.id)).size, 3, 'no repeats')
})

test('the same inputs always produce the same list', () => {
  const index = pool(
    [4, '2026-12-04', 'Senate Debates Tariff Bill'],
    [3, '2026-12-03', 'Senate Debates Tariff Bill'],
    [2, '2026-12-02', 'Rail Strike Halts Freight'],
    [1, '2026-12-01', 'Coral Bleaching Spreads']
  )
  const target = { id: 9, date: '2026-12-09', headline: 'Senate Tariff Bill Clears Committee' }

  const once = relatedArticles(target, index, 2).map(a => a.id)
  const twice = relatedArticles(target, index, 2).map(a => a.id)
  assert.deepEqual(once, twice)
  assert.deepEqual(once, [4, 3], 'equal scores break towards the newer story')
})

test('an empty archive yields no links rather than throwing', () => {
  const target = { id: 1, date: '2026-12-01', headline: 'Senate Passes Bill' }
  assert.deepEqual(relatedArticles(target, [], 5), [])
  assert.deepEqual(relatedArticles(target, pool([1, '2026-12-01', 'Senate Passes Bill']), 5), [])
})
