import { NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { sql } from '@/lib/db'
import { neon } from '@neondatabase/serverless'
import { createClient } from '@supabase/supabase-js'

export const dynamic = 'force-dynamic'

interface DayBucket {
  date: string
  count: number
}

interface WorkspacePipeline {
  workspace: string
  stage: string
  count: number
  value: number
}

interface ProductLeads {
  product: string
  data: DayBucket[]
}

interface AnalyticsResponse {
  leadsByProduct: ProductLeads[]
  pipelineByWorkspace: WorkspacePipeline[]
  activityByDay: DayBucket[]
  reviewSniper: { label: string; value: number }[]
  signals: { label: string; value: number }[]
}

async function queryCrmLeads(days: number): Promise<DayBucket[]> {
  try {
    const rows = await sql`
      SELECT DATE(created_at) AS date, COUNT(*)::int AS count
      FROM contacts
      WHERE created_at >= NOW() - MAKE_INTERVAL(days => ${days})
      GROUP BY DATE(created_at)
      ORDER BY date
    `
    return rows.map((r: Record<string, unknown>) => ({ date: String(r.date), count: Number(r.count) }))
  } catch {
    return []
  }
}

async function queryRealtyLeads(days: number): Promise<DayBucket[]> {
  const url = process.env.REALTY_CRM_DATABASE_URL
  if (!url) return []
  try {
    const realtySql = neon(url)
    const rows = await realtySql`
      SELECT DATE(created_at) AS date, COUNT(*)::int AS count
      FROM contacts
      WHERE created_at >= NOW() - MAKE_INTERVAL(days => ${days})
      GROUP BY DATE(created_at)
      ORDER BY date
    `
    return rows.map((r: Record<string, unknown>) => ({ date: String(r.date), count: Number(r.count) }))
  } catch {
    return []
  }
}

async function queryCrmPipeline(): Promise<WorkspacePipeline[]> {
  try {
    const rows = await sql`
      SELECT workspace, stage, COUNT(*)::int AS count, COALESCE(SUM(deal_value), 0)::int AS value
      FROM pipeline_items
      GROUP BY workspace, stage
      ORDER BY workspace, stage
    `
    return rows.map((r: Record<string, unknown>) => ({
      workspace: String(r.workspace),
      stage: String(r.stage),
      count: Number(r.count),
      value: Number(r.value),
    }))
  } catch {
    return []
  }
}

async function queryCrmActivity(days: number): Promise<DayBucket[]> {
  try {
    const rows = await sql`
      SELECT DATE(created_at) AS date, COUNT(*)::int AS count
      FROM activities
      WHERE created_at >= NOW() - MAKE_INTERVAL(days => ${days})
      GROUP BY DATE(created_at)
      ORDER BY date
    `
    return rows.map((r: Record<string, unknown>) => ({ date: String(r.date), count: Number(r.count) }))
  } catch {
    return []
  }
}

async function queryReviewSniper(): Promise<{ label: string; value: number }[]> {
  const url = process.env.REVIEWSNIPER_SUPABASE_URL
  const key = process.env.REVIEWSNIPER_SUPABASE_SERVICE_KEY
  if (!url || !key) return []
  try {
    const client = createClient(url, key)
    const [accounts, active, requests] = await Promise.all([
      client.from('accounts').select('id', { count: 'exact', head: true }),
      client.from('accounts').select('id', { count: 'exact', head: true }).eq('is_active', true),
      client.from('review_requests').select('id', { count: 'exact', head: true })
        .gte('created_at', new Date(Date.now() - 7 * 86400000).toISOString()),
    ])
    return [
      { label: 'Total Accounts', value: accounts.count ?? 0 },
      { label: 'Active Accounts', value: active.count ?? 0 },
      { label: 'Requests (7d)', value: requests.count ?? 0 },
    ]
  } catch {
    return []
  }
}

async function querySignals(): Promise<{ label: string; value: number }[]> {
  const url = process.env.MARKET_SIGNALS_SUPABASE_URL
  const key = process.env.MARKET_SIGNALS_SUPABASE_SERVICE_KEY
  if (!url || !key) return []
  try {
    const client = createClient(url, key)
    const [mentions, predictions, tickers] = await Promise.all([
      client.from('mentions').select('id', { count: 'exact', head: true })
        .gte('found_at', new Date(Date.now() - 7 * 86400000).toISOString()),
      client.from('predictions').select('id', { count: 'exact', head: true }),
      client.from('tickers').select('id', { count: 'exact', head: true }).eq('active', true),
    ])
    return [
      { label: 'Mentions (7d)', value: mentions.count ?? 0 },
      { label: 'Predictions', value: predictions.count ?? 0 },
      { label: 'Tracked Tickers', value: tickers.count ?? 0 },
    ]
  } catch {
    return []
  }
}

export async function GET(request: Request) {
  const { userId } = await auth()
  if (!userId) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const { searchParams } = new URL(request.url)
  const days = Math.min(Number(searchParams.get('days') || 30), 90)

  const [crmLeads, realtyLeads, pipeline, activity, reviewSniper, signals] = await Promise.allSettled([
    queryCrmLeads(days),
    queryRealtyLeads(days),
    queryCrmPipeline(),
    queryCrmActivity(days),
    queryReviewSniper(),
    querySignals(),
  ])

  const response: AnalyticsResponse = {
    leadsByProduct: [
      { product: 'Boxford CRM', data: crmLeads.status === 'fulfilled' ? crmLeads.value : [] },
      { product: 'Realty CRM', data: realtyLeads.status === 'fulfilled' ? realtyLeads.value : [] },
    ],
    pipelineByWorkspace: pipeline.status === 'fulfilled' ? pipeline.value : [],
    activityByDay: activity.status === 'fulfilled' ? activity.value : [],
    reviewSniper: reviewSniper.status === 'fulfilled' ? reviewSniper.value : [],
    signals: signals.status === 'fulfilled' ? signals.value : [],
  }

  return NextResponse.json(response)
}
