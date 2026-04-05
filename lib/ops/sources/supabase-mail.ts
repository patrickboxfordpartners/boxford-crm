import { createClient } from '@supabase/supabase-js'
import type { SourceResult } from '@/types/ops'

interface MailMetrics {
  totalEmails: number
  unreadEmails: number
  emailsThisWeek: number
  accountCount: number
}

function getClient() {
  const url = process.env.MAILBOXFORD_SUPABASE_URL
  const key = process.env.MAILBOXFORD_SUPABASE_SERVICE_KEY
  if (!url || !key) return null
  return createClient(url, key)
}

export async function fetchMailMetrics(): Promise<SourceResult<MailMetrics>> {
  const client = getClient()
  if (!client) return { status: 'error', error: 'mailBOXFORD Supabase credentials not set' }

  try {
    const [totalRes, unreadRes, weekRes, accountsRes] = await Promise.all([
      client.from('emails').select('id', { count: 'exact', head: true }),
      client.from('emails').select('id', { count: 'exact', head: true }).eq('read', false),
      client.from('emails').select('id', { count: 'exact', head: true }).gte('created_at', new Date(Date.now() - 7 * 86400000).toISOString()),
      client.from('email_accounts').select('id', { count: 'exact', head: true }),
    ])

    return {
      status: 'ok',
      data: {
        totalEmails: totalRes.count ?? 0,
        unreadEmails: unreadRes.count ?? 0,
        emailsThisWeek: weekRes.count ?? 0,
        accountCount: accountsRes.count ?? 0,
      },
    }
  } catch (e) {
    return { status: 'error', error: e instanceof Error ? e.message : 'mailBOXFORD query failed' }
  }
}
