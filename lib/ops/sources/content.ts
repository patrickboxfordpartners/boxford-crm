import { createClient } from '@supabase/supabase-js'
import type { SourceResult } from '@/types/ops'

export interface ContentDraft {
  id: string
  source: string
  type: string
  title: string | null
  body: string
  status: string
  metadata: Record<string, unknown>
  created_at: string
  updated_at: string
}

function getClient() {
  const url = process.env.MARKET_SIGNALS_SUPABASE_URL
  const key = process.env.MARKET_SIGNALS_SUPABASE_SERVICE_KEY
  if (!url || !key) return null
  return createClient(url, key)
}

export async function fetchContentDrafts(
  status?: string,
  limit = 20
): Promise<SourceResult<ContentDraft[]>> {
  const client = getClient()
  if (!client) return { status: 'error', error: 'Market Signals Supabase credentials not set' }

  try {
    let query = client
      .from('content_drafts')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(limit)

    if (status) {
      query = query.eq('status', status)
    }

    const { data, error } = await query
    if (error) throw error

    return { status: 'ok', data: data || [] }
  } catch (e) {
    return { status: 'error', error: e instanceof Error ? e.message : 'Content query failed' }
  }
}

export async function updateDraftStatus(
  id: string,
  newStatus: 'approved' | 'rejected' | 'published'
): Promise<SourceResult<ContentDraft>> {
  const client = getClient()
  if (!client) return { status: 'error', error: 'Market Signals Supabase credentials not set' }

  try {
    const { data, error } = await client
      .from('content_drafts')
      .update({ status: newStatus, updated_at: new Date().toISOString() })
      .eq('id', id)
      .select()
      .single()

    if (error) throw error
    return { status: 'ok', data }
  } catch (e) {
    return { status: 'error', error: e instanceof Error ? e.message : 'Update failed' }
  }
}
