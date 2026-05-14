import { NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { sql } from '@/lib/db'

export const dynamic = 'force-dynamic'

export async function GET() {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  try {
    const [stageCounts, ageByStage, recentActivity, funnelByWorkspace] = await Promise.all([

      // Stage counts with avg age (days in pipeline from created_at)
      sql`
        SELECT
          stage,
          COUNT(*) AS count,
          SUM(deal_value) AS total_value,
          AVG(deal_value) AS avg_value,
          AVG(CURRENT_DATE - created_at::date) AS avg_age_days,
          MIN(CURRENT_DATE - created_at::date) AS min_age_days,
          MAX(CURRENT_DATE - created_at::date) AS max_age_days
        FROM pipeline_items
        WHERE stage NOT IN ('lost', 'closed-lost', 'dead')
        GROUP BY stage
        ORDER BY
          CASE stage
            WHEN 'lead'        THEN 1
            WHEN 'discovery'   THEN 2
            WHEN 'qualified'   THEN 3
            WHEN 'proposal'    THEN 4
            WHEN 'negotiation' THEN 5
            WHEN 'closed-won'  THEN 6
            WHEN 'won'         THEN 6
            WHEN 'closed'      THEN 6
            ELSE 7
          END`,

      // Avg days per stage for open deals (where last_touch exists)
      sql`
        SELECT
          stage,
          AVG(CASE WHEN last_touch IS NOT NULL THEN (last_touch - created_at::date) ELSE NULL END) AS avg_days_to_first_touch,
          AVG(CURRENT_DATE - created_at::date) AS avg_total_age
        FROM pipeline_items
        WHERE stage NOT IN ('closed-won','won','closed','lost','closed-lost','dead')
        GROUP BY stage`,

      // Deals created and touched in last 30 days
      sql`
        SELECT
          COUNT(*) FILTER (WHERE created_at >= NOW() - INTERVAL '30 days') AS created_30d,
          COUNT(*) FILTER (WHERE last_touch >= CURRENT_DATE - INTERVAL '30 days') AS touched_30d,
          COUNT(*) FILTER (WHERE stage IN ('closed-won','won','closed') AND updated_at >= NOW() - INTERVAL '30 days') AS won_30d,
          COUNT(*) FILTER (WHERE stage IN ('lost','closed-lost','dead') AND updated_at >= NOW() - INTERVAL '30 days') AS lost_30d
        FROM pipeline_items`,

      // Funnel counts per workspace
      sql`
        SELECT
          workspace,
          COUNT(*) FILTER (WHERE stage = 'lead') AS leads,
          COUNT(*) FILTER (WHERE stage IN ('discovery','qualified')) AS qualified,
          COUNT(*) FILTER (WHERE stage IN ('proposal','negotiation')) AS proposals,
          COUNT(*) FILTER (WHERE stage IN ('closed-won','won','closed')) AS won,
          SUM(deal_value) FILTER (WHERE stage NOT IN ('closed-won','won','closed','lost','closed-lost','dead')) AS open_value
        FROM pipeline_items
        GROUP BY workspace
        ORDER BY workspace`,
    ])

    // Compute conversion ratios between stages
    const stageOrder = ['lead', 'discovery', 'qualified', 'proposal', 'negotiation', 'closed-won', 'won', 'closed']
    const stageMap: Record<string, any> = {}
    for (const row of stageCounts as any[]) {
      stageMap[row.stage] = {
        stage: row.stage,
        count: Number(row.count),
        total_value: row.total_value ? Math.round(Number(row.total_value)) : 0,
        avg_value: row.avg_value ? Math.round(Number(row.avg_value)) : null,
        avg_age_days: row.avg_age_days ? Math.round(Number(row.avg_age_days)) : null,
        min_age_days: row.min_age_days ? Number(row.min_age_days) : null,
        max_age_days: row.max_age_days ? Number(row.max_age_days) : null,
      }
    }

    // Build ordered funnel
    const funnel = stageOrder
      .map(s => stageMap[s])
      .filter(Boolean)

    // Add any stages not in the predefined order
    for (const row of stageCounts as any[]) {
      if (!stageOrder.includes(row.stage)) {
        funnel.push(stageMap[row.stage])
      }
    }

    // Drop-off rates between consecutive stages
    for (let i = 1; i < funnel.length; i++) {
      const prev = funnel[i - 1].count
      const curr = funnel[i].count
      funnel[i].dropoff_pct = prev > 0 ? Math.round(((prev - curr) / prev) * 100) : null
    }

    const recent = (recentActivity as any[])[0] ?? {}

    return NextResponse.json({
      funnel,
      ageByStage: (ageByStage as any[]).map(r => ({
        stage: r.stage,
        avg_days_to_first_touch: r.avg_days_to_first_touch ? Math.round(Number(r.avg_days_to_first_touch)) : null,
        avg_total_age: r.avg_total_age ? Math.round(Number(r.avg_total_age)) : null,
      })),
      activity30d: {
        created: Number(recent.created_30d ?? 0),
        touched: Number(recent.touched_30d ?? 0),
        won: Number(recent.won_30d ?? 0),
        lost: Number(recent.lost_30d ?? 0),
      },
      funnelByWorkspace: (funnelByWorkspace as any[]).map(r => ({
        workspace: r.workspace,
        leads: Number(r.leads ?? 0),
        qualified: Number(r.qualified ?? 0),
        proposals: Number(r.proposals ?? 0),
        won: Number(r.won ?? 0),
        open_value: r.open_value ? Math.round(Number(r.open_value)) : 0,
      })),
    })
  } catch (error) {
    console.error('GET /api/pipeline/velocity error:', error)
    return NextResponse.json({ error: 'Failed to fetch velocity data' }, { status: 500 })
  }
}
