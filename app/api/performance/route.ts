import { NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { sql } from '@/lib/db'

export const dynamic = 'force-dynamic'

export async function GET() {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  try {
    const [
      stageBreakdown,
      activityMix,
      velocityByWorkspace,
      contactsByType,
      taskCompletion,
      recentWins,
      stalledDeals,
    ] = await Promise.all([

      // Stage funnel across all workspaces
      sql`
        SELECT workspace, stage, COUNT(*) AS count,
          SUM(deal_value) AS total_value,
          AVG(deal_value) AS avg_value
        FROM pipeline_items
        GROUP BY workspace, stage
        ORDER BY workspace, count DESC`,

      // Activity mix — what types are being logged most
      sql`
        SELECT type, COUNT(*) AS count,
          COUNT(DISTINCT contact_id) AS unique_contacts
        FROM activities
        WHERE date >= CURRENT_DATE - INTERVAL '60 days'
        GROUP BY type
        ORDER BY count DESC`,

      // Avg days from creation to last touch per workspace (proxy for velocity)
      sql`
        SELECT workspace,
          COUNT(*) AS total_deals,
          COUNT(*) FILTER (WHERE stage IN ('closed-won','won','closed')) AS won,
          COUNT(*) FILTER (WHERE stage IN ('lost','closed-lost','dead')) AS lost,
          AVG(deal_value) FILTER (WHERE stage IN ('closed-won','won','closed')) AS avg_won_value,
          AVG(CASE WHEN last_touch IS NOT NULL THEN (last_touch - created_at::date) ELSE NULL END) AS avg_days_to_touch,
          SUM(deal_value) FILTER (WHERE stage NOT IN ('closed-won','won','closed','lost','closed-lost','dead')) AS open_pipeline_value
        FROM pipeline_items
        GROUP BY workspace
        ORDER BY total_deals DESC`,

      // Contact source breakdown
      sql`
        SELECT workspace, source, contact_type,
          COUNT(*) AS count,
          COUNT(*) FILTER (WHERE gravitas_score = 'opportunity') AS opportunities
        FROM contacts
        WHERE status = 'active'
        GROUP BY workspace, source, contact_type
        ORDER BY count DESC
        LIMIT 20`,

      // Task completion rate
      sql`
        SELECT
          COUNT(*) AS total,
          COUNT(*) FILTER (WHERE completed = true) AS done,
          COUNT(*) FILTER (WHERE completed = false AND due_date < CURRENT_DATE) AS overdue,
          COUNT(*) FILTER (WHERE completed = false AND due_date >= CURRENT_DATE) AS upcoming
        FROM tasks`,

      // Recent won deals for "clone the playbook"
      sql`
        SELECT p.deal_name, p.deal_value, p.stage, p.workspace,
          c.name AS contact_name, c.gravitas_score, c.source,
          p.created_at, p.updated_at,
          (SELECT COUNT(*) FROM activities a WHERE a.contact_id = p.contact_id) AS activity_count
        FROM pipeline_items p
        JOIN contacts c ON c.id = p.contact_id
        WHERE p.stage IN ('closed-won', 'won', 'closed')
        ORDER BY p.updated_at DESC
        LIMIT 5`,

      // Deals stalled in same stage > 14 days
      sql`
        SELECT p.workspace, p.stage, COUNT(*) AS count,
          AVG(CURRENT_DATE - p.last_touch) AS avg_days_stalled
        FROM pipeline_items p
        WHERE p.stage NOT IN ('closed-won','won','closed','lost','closed-lost','dead')
          AND p.last_touch < CURRENT_DATE - INTERVAL '14 days'
        GROUP BY p.workspace, p.stage
        ORDER BY avg_days_stalled DESC`,
    ])

    // Compute total activity count for percentages
    const totalActivities = (activityMix as any[]).reduce((s, r) => s + Number(r.count), 0)

    return NextResponse.json({
      stageBreakdown,
      activityMix: (activityMix as any[]).map(r => ({
        ...r,
        count: Number(r.count),
        unique_contacts: Number(r.unique_contacts),
        pct: totalActivities > 0 ? Math.round((Number(r.count) / totalActivities) * 100) : 0,
      })),
      velocityByWorkspace: (velocityByWorkspace as any[]).map(r => ({
        workspace: r.workspace,
        total_deals: Number(r.total_deals),
        won: Number(r.won),
        lost: Number(r.lost),
        avg_won_value: r.avg_won_value ? Math.round(Number(r.avg_won_value)) : null,
        avg_days_to_touch: r.avg_days_to_touch ? Math.round(Number(r.avg_days_to_touch)) : null,
        open_pipeline_value: r.open_pipeline_value ? Math.round(Number(r.open_pipeline_value)) : 0,
        win_rate: Number(r.total_deals) > 0 ? Math.round((Number(r.won) / Number(r.total_deals)) * 100) : 0,
      })),
      contactsByType,
      taskCompletion: {
        total: Number((taskCompletion as any[])[0]?.total ?? 0),
        done: Number((taskCompletion as any[])[0]?.done ?? 0),
        overdue: Number((taskCompletion as any[])[0]?.overdue ?? 0),
        upcoming: Number((taskCompletion as any[])[0]?.upcoming ?? 0),
        completionRate: (taskCompletion as any[])[0]?.total > 0
          ? Math.round((Number((taskCompletion as any[])[0].done) / Number((taskCompletion as any[])[0].total)) * 100)
          : 0,
      },
      recentWins: (recentWins as any[]).map(r => ({
        ...r,
        deal_value: r.deal_value ? Number(r.deal_value) : null,
        activity_count: Number(r.activity_count),
      })),
      stalledDeals: (stalledDeals as any[]).map(r => ({
        workspace: r.workspace,
        stage: r.stage,
        count: Number(r.count),
        avg_days_stalled: Math.round(Number(r.avg_days_stalled)),
      })),
    })
  } catch (error) {
    console.error('GET /api/performance error:', error)
    return NextResponse.json({ error: 'Failed to fetch performance data' }, { status: 500 })
  }
}
