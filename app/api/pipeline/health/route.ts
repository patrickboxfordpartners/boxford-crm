import { NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { sql } from '@/lib/db'

export const dynamic = 'force-dynamic'

export type DealHealthStatus = 'healthy' | 'at_risk' | 'stale' | 'no_activity'

export interface DealHealth {
  id: string
  deal_name: string | null
  stage: string
  workspace: string
  deal_value: number | null
  probability: number | null
  last_touch: string | null
  days_since_touch: number | null
  contact_name: string
  contact_id: string
  health: DealHealthStatus
  health_reason: string
}

export async function GET() {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  try {
    const items = await sql`
      SELECT
        p.id,
        p.deal_name,
        p.stage,
        p.workspace,
        p.deal_value,
        p.probability,
        p.last_touch,
        p.contact_id,
        c.name AS contact_name,
        CASE
          WHEN p.last_touch IS NULL THEN NULL
          ELSE (CURRENT_DATE - p.last_touch)
        END AS days_since_touch
      FROM pipeline_items p
      JOIN contacts c ON c.id = p.contact_id
      WHERE p.stage NOT IN ('won', 'lost', 'closed', 'dead')
        AND c.status = 'active'
      ORDER BY p.last_touch ASC NULLS FIRST`

    const deals: DealHealth[] = items.map((row: any) => {
      const days = row.days_since_touch !== null ? Number(row.days_since_touch) : null

      let health: DealHealthStatus
      let health_reason: string

      if (days === null || row.last_touch === null) {
        health = 'no_activity'
        health_reason = 'No activity recorded'
      } else if (days >= 14) {
        health = 'stale'
        health_reason = `No touch in ${days} days`
      } else if (days >= 7) {
        health = 'at_risk'
        health_reason = `${days} days since last touch`
      } else {
        health = 'healthy'
        health_reason = `Touched ${days === 0 ? 'today' : `${days}d ago`}`
      }

      return {
        id: row.id,
        deal_name: row.deal_name,
        stage: row.stage,
        workspace: row.workspace,
        deal_value: row.deal_value,
        probability: row.probability,
        last_touch: row.last_touch,
        days_since_touch: days,
        contact_name: row.contact_name,
        contact_id: row.contact_id,
        health,
        health_reason,
      }
    })

    const summary = {
      total: deals.length,
      healthy: deals.filter(d => d.health === 'healthy').length,
      at_risk: deals.filter(d => d.health === 'at_risk').length,
      stale: deals.filter(d => d.health === 'stale').length,
      no_activity: deals.filter(d => d.health === 'no_activity').length,
    }

    return NextResponse.json({ deals, summary })
  } catch (error) {
    console.error('GET /api/pipeline/health error:', error)
    return NextResponse.json({ error: 'Failed to fetch deal health' }, { status: 500 })
  }
}
