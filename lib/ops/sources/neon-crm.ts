import { sql } from '@/lib/db'
import type { SourceResult } from '@/types/ops'

interface CrmMetrics {
  totalContacts: number
  leadsThisWeek: number
  pipelineItems: number
  pipelineValue: number
  pendingInbox: number
  tasksOverdue: number
}

export async function fetchCrmMetrics(): Promise<SourceResult<CrmMetrics>> {
  try {
    const [contacts, leadsWeek, pipeline, pipelineVal, inbox, overdue] = await Promise.all([
      sql`SELECT COUNT(*)::int AS count FROM contacts WHERE status = 'active'`,
      sql`SELECT COUNT(*)::int AS count FROM contacts WHERE created_at >= NOW() - INTERVAL '7 days'`,
      sql`SELECT COUNT(*)::int AS count FROM pipeline_items`,
      sql`SELECT COALESCE(SUM(deal_value), 0)::int AS total FROM pipeline_items`,
      sql`SELECT COUNT(*)::int AS count FROM inbox_items WHERE handled = false`,
      sql`SELECT COUNT(*)::int AS count FROM tasks WHERE completed = false AND due_date < CURRENT_DATE`,
    ])

    return {
      status: 'ok',
      data: {
        totalContacts: contacts[0].count,
        leadsThisWeek: leadsWeek[0].count,
        pipelineItems: pipeline[0].count,
        pipelineValue: pipelineVal[0].total,
        pendingInbox: inbox[0].count,
        tasksOverdue: overdue[0].count,
      },
    }
  } catch (e) {
    return { status: 'error', error: e instanceof Error ? e.message : 'CRM query failed' }
  }
}
