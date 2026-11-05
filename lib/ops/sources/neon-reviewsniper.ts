import { neon } from '@neondatabase/serverless'
import type { SourceResult } from '@/types/ops'

interface ReviewSniperMetrics {
  totalAccounts: number
  activeAccounts: number
  reviewRequests: number
  requestsThisWeek: number
}

function getSql() {
  const url = process.env.REVIEWSNIPER_DATABASE_URL
  if (!url) return null
  return neon(url)
}

export async function fetchReviewSniperMetrics(): Promise<SourceResult<ReviewSniperMetrics>> {
  const sql = getSql()
  if (!sql) return { status: 'error', error: 'ReviewSniper database URL not set' }

  try {
    const [businesses, active, reviews, weekReviews] = await Promise.all([
      sql`SELECT COUNT(*)::int AS count FROM businesses`,
      sql`SELECT COUNT(*)::int AS count FROM businesses WHERE plan <> 'free'`,
      sql`SELECT COUNT(*)::int AS count FROM reviews`,
      sql`SELECT COUNT(*)::int AS count FROM reviews WHERE created_at >= NOW() - INTERVAL '7 days'`,
    ])

    return {
      status: 'ok',
      data: {
        totalAccounts: businesses[0]?.count ?? 0,
        activeAccounts: active[0]?.count ?? 0,
        reviewRequests: reviews[0]?.count ?? 0,
        requestsThisWeek: weekReviews[0]?.count ?? 0,
      },
    }
  } catch (e) {
    return { status: 'error', error: e instanceof Error ? e.message : 'ReviewSniper query failed' }
  }
}
