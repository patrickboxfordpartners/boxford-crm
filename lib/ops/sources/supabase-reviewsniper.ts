import { createClient } from '@supabase/supabase-js'
import type { SourceResult } from '@/types/ops'

interface ReviewSniperMetrics {
  totalAccounts: number
  activeAccounts: number
  reviewRequests: number
  requestsThisWeek: number
}

function getClient() {
  const url = process.env.REVIEWSNIPER_SUPABASE_URL
  const key = process.env.REVIEWSNIPER_SUPABASE_SERVICE_KEY
  if (!url || !key) return null
  return createClient(url, key)
}

export async function fetchReviewSniperMetrics(): Promise<SourceResult<ReviewSniperMetrics>> {
  const client = getClient()
  if (!client) return { status: 'error', error: 'ReviewSniper Supabase credentials not set' }

  try {
    const [total, active, requests, weekRequests] = await Promise.all([
      client.from('accounts').select('id', { count: 'exact', head: true }),
      client.from('accounts').select('id', { count: 'exact', head: true }).eq('is_active', true),
      client.from('review_requests').select('id', { count: 'exact', head: true }),
      client.from('review_requests').select('id', { count: 'exact', head: true }).gte('created_at', new Date(Date.now() - 7 * 86400000).toISOString()),
    ])

    return {
      status: 'ok',
      data: {
        totalAccounts: total.count ?? 0,
        activeAccounts: active.count ?? 0,
        reviewRequests: requests.count ?? 0,
        requestsThisWeek: weekRequests.count ?? 0,
      },
    }
  } catch (e) {
    return { status: 'error', error: e instanceof Error ? e.message : 'ReviewSniper query failed' }
  }
}
