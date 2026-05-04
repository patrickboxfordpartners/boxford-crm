import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { sql } from '@/lib/db'
import { getUsageSummary, checkUsageCap } from '@/lib/ai-usage'

export const dynamic = 'force-dynamic'

/**
 * GET /api/ops/ai-usage
 * Returns AI usage statistics and cost breakdown
 */
export async function GET(request: NextRequest) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  try {
    const { searchParams } = new URL(request.url)
    const days = parseInt(searchParams.get('days') || '30')

    // Get all projects with caps
    const capsRows = await sql`
      SELECT project, monthly_cap_usd, alert_threshold_pct, block_threshold_pct
      FROM ai_usage_caps
      ORDER BY project
    `

    // Get usage for each project
    const projectStats = await Promise.all(
      capsRows.map(async (cap) => {
        const summary = await getUsageSummary(cap.project, days)
        const capStatus = await checkUsageCap(cap.project)

        return {
          project: cap.project,
          monthlyCap: parseFloat(cap.monthly_cap_usd),
          currentSpend: capStatus.currentSpend,
          percentUsed: capStatus.percent,
          allowed: capStatus.allowed,
          shouldAlert: capStatus.shouldAlert,
          breakdown: summary,
        }
      })
    )

    // Get overall totals
    const now = new Date()
    const firstOfMonth = new Date(now.getFullYear(), now.getMonth(), 1)

    const totalsRows = await sql`
      SELECT
        COALESCE(SUM(cost_usd), 0) as total_month_spend,
        COUNT(*) as total_calls
      FROM ai_usage_logs
      WHERE created_at >= ${firstOfMonth.toISOString()}
    `

    const recentRows = await sql`
      SELECT
        provider,
        model,
        operation,
        cost_usd,
        project,
        feature,
        created_at
      FROM ai_usage_logs
      ORDER BY created_at DESC
      LIMIT 20
    `

    return NextResponse.json({
      projects: projectStats,
      totals: {
        monthlySpend: parseFloat(totalsRows[0].total_month_spend),
        monthlyCalls: parseInt(totalsRows[0].total_calls),
      },
      recentCalls: recentRows.map(r => ({
        provider: r.provider,
        model: r.model,
        operation: r.operation,
        cost: parseFloat(r.cost_usd),
        project: r.project,
        feature: r.feature,
        timestamp: r.created_at,
      })),
    })
  } catch (error) {
    console.error('GET /api/ops/ai-usage error:', error)
    return NextResponse.json({ error: 'Failed to fetch usage stats' }, { status: 500 })
  }
}

/**
 * PATCH /api/ops/ai-usage/caps
 * Update monthly caps for a project
 */
export async function PATCH(request: NextRequest) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  try {
    const { project, monthlyCap, alertThreshold, blockThreshold } = await request.json()

    if (!project || monthlyCap === undefined) {
      return NextResponse.json({ error: 'project and monthlyCap required' }, { status: 400 })
    }

    await sql`
      INSERT INTO ai_usage_caps (project, monthly_cap_usd, alert_threshold_pct, block_threshold_pct, updated_at)
      VALUES (
        ${project},
        ${monthlyCap},
        ${alertThreshold || 75},
        ${blockThreshold || 100},
        NOW()
      )
      ON CONFLICT (project) DO UPDATE SET
        monthly_cap_usd = EXCLUDED.monthly_cap_usd,
        alert_threshold_pct = EXCLUDED.alert_threshold_pct,
        block_threshold_pct = EXCLUDED.block_threshold_pct,
        updated_at = NOW()
    `

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('PATCH /api/ops/ai-usage error:', error)
    return NextResponse.json({ error: 'Failed to update cap' }, { status: 500 })
  }
}
