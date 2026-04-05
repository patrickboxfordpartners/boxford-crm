import { neon } from '@neondatabase/serverless'
import type { SourceResult } from '@/types/ops'

interface RealtyCrmMetrics {
  totalContacts: number
  leadsThisWeek: number
  pipelineItems: number
  activeBuyers: number
  activeSellers: number
}

export async function fetchRealtyCrmMetrics(): Promise<SourceResult<RealtyCrmMetrics>> {
  const url = process.env.REALTY_CRM_DATABASE_URL
  if (!url) return { status: 'error', error: 'REALTY_CRM_DATABASE_URL not set' }

  try {
    const sql = neon(url)

    const [contacts, leadsWeek, pipeline, buyers, sellers] = await Promise.all([
      sql`SELECT COUNT(*)::int AS count FROM contacts WHERE status = 'active'`,
      sql`SELECT COUNT(*)::int AS count FROM contacts WHERE created_at >= NOW() - INTERVAL '7 days'`,
      sql`SELECT COUNT(*)::int AS count FROM pipeline_items`,
      sql`SELECT COUNT(*)::int AS count FROM contacts WHERE contact_type = 'buyer' AND status = 'active'`,
      sql`SELECT COUNT(*)::int AS count FROM contacts WHERE contact_type = 'seller' AND status = 'active'`,
    ])

    return {
      status: 'ok',
      data: {
        totalContacts: contacts[0].count,
        leadsThisWeek: leadsWeek[0].count,
        pipelineItems: pipeline[0].count,
        activeBuyers: buyers[0].count,
        activeSellers: sellers[0].count,
      },
    }
  } catch (e) {
    return { status: 'error', error: e instanceof Error ? e.message : 'Realty CRM query failed' }
  }
}
