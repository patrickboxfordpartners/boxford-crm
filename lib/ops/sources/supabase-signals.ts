import { createClient } from '@supabase/supabase-js'
import type { SourceResult } from '@/types/ops'

interface SignalsMetrics {
  totalMentions: number
  mentionsThisWeek: number
  predictions: number
  validatedPredictions: number
  trackedTickers: number
}

function getClient() {
  const url = process.env.MARKET_SIGNALS_SUPABASE_URL
  const key = process.env.MARKET_SIGNALS_SUPABASE_SERVICE_KEY
  if (!url || !key) return null
  return createClient(url, key)
}

export async function fetchSignalsMetrics(): Promise<SourceResult<SignalsMetrics>> {
  const client = getClient()
  if (!client) return { status: 'error', error: 'Market Signals Supabase credentials not set' }

  try {
    const [mentions, weekMentions, predictions, validated, tickers] = await Promise.all([
      client.from('mentions').select('id', { count: 'exact', head: true }),
      client.from('mentions').select('id', { count: 'exact', head: true }).gte('found_at', new Date(Date.now() - 7 * 86400000).toISOString()),
      client.from('predictions').select('id', { count: 'exact', head: true }),
      client.from('validations').select('id', { count: 'exact', head: true }),
      client.from('tickers').select('id', { count: 'exact', head: true }).eq('active', true),
    ])

    return {
      status: 'ok',
      data: {
        totalMentions: mentions.count ?? 0,
        mentionsThisWeek: weekMentions.count ?? 0,
        predictions: predictions.count ?? 0,
        validatedPredictions: validated.count ?? 0,
        trackedTickers: tickers.count ?? 0,
      },
    }
  } catch (e) {
    return { status: 'error', error: e instanceof Error ? e.message : 'Market Signals query failed' }
  }
}
