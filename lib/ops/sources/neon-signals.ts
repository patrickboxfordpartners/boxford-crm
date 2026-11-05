import { neon } from '@neondatabase/serverless'
import type { SourceResult } from '@/types/ops'

interface SignalsMetrics {
  totalMentions: number
  mentionsThisWeek: number
  predictions: number
  validatedPredictions: number
  trackedTickers: number
}

function getSql() {
  const url = process.env.MARKET_SIGNALS_DATABASE_URL
  if (!url) return null
  return neon(url)
}

export async function fetchSignalsMetrics(): Promise<SourceResult<SignalsMetrics>> {
  const sql = getSql()
  if (!sql) return { status: 'error', error: 'Market Signals database URL not set' }

  try {
    const [mentions, weekMentions, predictions, validated, tickers] = await Promise.all([
      sql`SELECT COUNT(*)::int AS count FROM mentions`,
      sql`SELECT COUNT(*)::int AS count FROM mentions WHERE mentioned_at >= NOW() - INTERVAL '7 days'`,
      sql`SELECT COUNT(*)::int AS count FROM predictions`,
      sql`SELECT COUNT(*)::int AS count FROM validations`,
      sql`SELECT COUNT(*)::int AS count FROM tickers WHERE is_active = true`,
    ])

    return {
      status: 'ok',
      data: {
        totalMentions: mentions[0]?.count ?? 0,
        mentionsThisWeek: weekMentions[0]?.count ?? 0,
        predictions: predictions[0]?.count ?? 0,
        validatedPredictions: validated[0]?.count ?? 0,
        trackedTickers: tickers[0]?.count ?? 0,
      },
    }
  } catch (e) {
    return { status: 'error', error: e instanceof Error ? e.message : 'Market Signals query failed' }
  }
}
