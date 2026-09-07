import { NextRequest, NextResponse } from 'next/server'
import { sql } from '@/lib/db'

export const dynamic = 'force-dynamic'

/**
 * Internal API for server-to-server access from chatBOXFORD
 * Auth: X-Internal-Key header must match INTERNAL_API_KEY env var
 */
export async function POST(request: NextRequest) {
  // Validate internal API key
  const apiKey = request.headers.get('X-Internal-Key')
  if (!apiKey || apiKey !== process.env.INTERNAL_API_KEY) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const body = await request.json()
    const { action } = body

    switch (action) {
      case 'add-note':
        return await addNote(body)

      case 'update-pipeline':
        return await updatePipeline(body)

      case 'search-contacts':
        return await searchContacts(body)

      case 'get-pipeline':
        return await getPipeline(body)

      case 'get-dashboard':
        return await getDashboard()

      case 'get-tasks':
        return await getTasks(body)

      case 'create-task':
        return await createTask(body)

      case 'get-proposals':
        return await getProposals(body)

      case 'get-revenue':
        return await getRevenue()

      case 'get-signals':
        return await getSignals(body)

      case 'get-watchlist':
        return await getWatchlist(body)

      default:
        return NextResponse.json({ error: 'Unknown action' }, { status: 400 })
    }
  } catch (error) {
    console.error('POST /api/internal error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

async function addNote(params: { contactId: string; content: string }) {
  const { contactId, content } = params

  if (!contactId || !content) {
    return NextResponse.json({ error: 'contactId and content required' }, { status: 400 })
  }

  const today = new Date().toISOString().split('T')[0]
  const result = await sql`
    INSERT INTO activities (contact_id, type, description, date)
    VALUES (${contactId}, 'note', ${content}, ${today})
    RETURNING *`

  await sql`UPDATE contacts SET last_activity_at = NOW(), updated_at = NOW() WHERE id = ${contactId}`

  return NextResponse.json({ success: true, activity: result[0] })
}

async function updatePipeline(params: { contactId: string; stage: string }) {
  const { contactId, stage } = params

  if (!contactId || !stage) {
    return NextResponse.json({ error: 'contactId and stage required' }, { status: 400 })
  }

  const today = new Date().toISOString().split('T')[0]

  // Find existing pipeline item for this contact
  const existing = await sql`SELECT id FROM pipeline_items WHERE contact_id = ${contactId} LIMIT 1`

  if (existing.length === 0) {
    return NextResponse.json({ error: 'No pipeline item found for this contact' }, { status: 404 })
  }

  await sql`
    UPDATE pipeline_items SET
      stage = ${stage},
      last_touch = ${today},
      updated_at = NOW()
    WHERE id = ${existing[0].id}`

  return NextResponse.json({ success: true, pipelineItemId: existing[0].id })
}

async function searchContacts(params: { query: string }) {
  const { query } = params

  if (!query) {
    return NextResponse.json({ error: 'query required' }, { status: 400 })
  }

  const contacts = await sql`
    SELECT c.*,
      COALESCE(json_agg(
        json_build_object('id', a.id, 'type', a.type, 'description', a.description, 'date', a.date)
        ORDER BY a.date DESC
      ) FILTER (WHERE a.id IS NOT NULL), '[]') AS activities
    FROM contacts c
    LEFT JOIN activities a ON a.contact_id = c.id
    WHERE c.name ILIKE ${'%' + query + '%'} OR c.email ILIKE ${'%' + query + '%'} OR c.company ILIKE ${'%' + query + '%'}
    GROUP BY c.id
    ORDER BY c.created_at DESC
    LIMIT 50`

  return NextResponse.json({ success: true, contacts })
}

async function getPipeline(params: { workspace?: string; stage?: string }) {
  const { workspace, stage } = params || {}

  const items = await sql`
    SELECT p.id, p.stage, p.deal_name, p.deal_value, p.probability, p.close_date,
           p.next_action, p.last_touch, p.communication_status, p.sla_status,
           c.name AS contact_name, c.email AS contact_email, c.company, c.gravitas_score
    FROM pipeline_items p
    JOIN contacts c ON c.id = p.contact_id
    WHERE (${workspace ?? null}::text IS NULL OR p.workspace = ${workspace})
      AND (${stage ?? null}::text IS NULL OR p.stage = ${stage})
      AND p.stage NOT IN ('lost')
    ORDER BY p.deal_value DESC NULLS LAST, p.created_at DESC
    LIMIT 50`

  return NextResponse.json({ success: true, items })
}

async function getDashboard() {
  const [pipeline, overdue, coldDeals] = await Promise.all([
    sql`
      SELECT p.stage, COUNT(*)::int AS count,
             COALESCE(SUM(p.deal_value), 0)::int AS total_value
      FROM pipeline_items p
      WHERE p.stage NOT IN ('lost')
      GROUP BY p.stage
      ORDER BY CASE p.stage
        WHEN 'lead' THEN 1 WHEN 'qualified' THEN 2
        WHEN 'proposal' THEN 3 WHEN 'negotiation' THEN 4
        WHEN 'closed' THEN 5 ELSE 6 END`.catch(() => []),
    sql`
      SELECT t.id, t.description, t.due_date, t.priority,
             c.name AS contact_name
      FROM tasks t
      LEFT JOIN contacts c ON c.id = t.linked_contact_id
      WHERE t.completed = false AND t.due_date < NOW()
      ORDER BY t.due_date ASC
      LIMIT 10`.catch(() => []),
    sql`
      SELECT p.id, COALESCE(p.deal_name, c.company, c.name) AS name,
             p.stage, p.deal_value,
             EXTRACT(EPOCH FROM (NOW() - p.updated_at)) / 86400 AS days_stale
      FROM pipeline_items p
      JOIN contacts c ON c.id = p.contact_id
      WHERE p.stage NOT IN ('closed', 'lost')
        AND p.updated_at < NOW() - INTERVAL '7 days'
      ORDER BY p.deal_value DESC NULLS LAST
      LIMIT 10`.catch(() => []),
  ])

  return NextResponse.json({
    success: true,
    pipeline,
    overdueTasks: overdue,
    coldDeals: (coldDeals as Array<Record<string, unknown>>).map(d => ({
      ...d,
      days_stale: Math.round(Number(d.days_stale)),
    })),
  })
}

async function getTasks(params: { workspace?: string; completed?: boolean }) {
  const { workspace, completed } = params || {}
  const isCompleted = completed ?? false

  const tasks = await sql`
    SELECT t.id, t.description, t.due_date, t.priority, t.completed, t.workspace,
           c.name AS contact_name
    FROM tasks t
    LEFT JOIN contacts c ON c.id = t.linked_contact_id
    WHERE (${workspace ?? null}::text IS NULL OR t.workspace = ${workspace})
      AND t.completed = ${isCompleted}
    ORDER BY t.due_date ASC
    LIMIT 30`

  return NextResponse.json({ success: true, tasks })
}

async function createTask(params: {
  description: string
  due_date: string
  workspace?: string
  priority?: string
  linked_contact_id?: string
}) {
  const { description, due_date, workspace, priority, linked_contact_id } = params

  if (!description || !due_date) {
    return NextResponse.json({ error: 'description and due_date required' }, { status: 400 })
  }

  const result = await sql`
    INSERT INTO tasks (description, due_date, workspace, priority, linked_contact_id)
    VALUES (${description}, ${due_date}, ${workspace || null}, ${priority || 'medium'}, ${linked_contact_id || null})
    RETURNING *`

  return NextResponse.json({ success: true, task: result[0] })
}

async function getProposals(params: { status?: string; contactId?: string }) {
  const { status, contactId } = params || {}

  if (contactId) {
    const rows = await sql`
      SELECT id, company_name, contact_name, status, created_at, first_viewed_at, selected_tier_name, deposit_amount_cents
      FROM proposals WHERE contact_id = ${contactId}
      ORDER BY created_at DESC`
    return NextResponse.json({ success: true, proposals: rows })
  }

  const rows = await sql`
    SELECT id, company_name, contact_name, contact_email, status, created_at, updated_at,
           first_viewed_at, selected_tier_name, deposit_amount_cents
    FROM proposals
    WHERE (${status ?? null}::text IS NULL OR status = ${status})
    ORDER BY created_at DESC
    LIMIT 50`
  return NextResponse.json({ success: true, proposals: rows })
}

async function getRevenue() {
  const stripeKey = process.env.STRIPE_SECRET_KEY
  if (!stripeKey) return NextResponse.json({ error: 'Stripe not configured' }, { status: 500 })

  const res = await fetch(
    'https://api.stripe.com/v1/subscriptions?status=active&limit=100&expand[]=data.customer&expand[]=data.items.data.price',
    { headers: { Authorization: `Bearer ${stripeKey}` } }
  )
  const data = await res.json()
  const subscriptions = data.data || []

  let totalMrr = 0
  const clients: Array<{ name: string; product: string; mrr: number; cancel_pending: boolean }> = []

  for (const sub of subscriptions) {
    let subMrr = 0
    let productName = 'Unknown'
    for (const item of sub.items?.data || []) {
      const price = item.price
      if (!price) continue
      const amount = price.unit_amount || 0
      const interval = price.recurring?.interval
      if (interval === 'month') subMrr += amount
      else if (interval === 'year') subMrr += Math.round(amount / 12)
      if (price.product?.name) productName = price.product.name
    }
    totalMrr += subMrr
    const customer = sub.customer
    clients.push({
      name: customer?.name || customer?.email || 'Unknown',
      product: productName,
      mrr: subMrr / 100,
      cancel_pending: sub.cancel_at_period_end,
    })
  }

  const churnRisk = clients.filter(c => c.cancel_pending)

  return NextResponse.json({
    success: true,
    mrr: totalMrr / 100,
    arr: (totalMrr * 12) / 100,
    active_subscriptions: subscriptions.length,
    churn_risk_count: churnRisk.length,
    churn_risk: churnRisk,
    clients,
  })
}

async function getSignals(params: { limit?: number }) {
  const limit = params?.limit || 20

  const rows = await sql`
    SELECT se.id, se.signal_type, se.title, se.description, se.url, se.severity, se.created_at,
           pw.company_name, pw.website_url
    FROM signal_events se
    JOIN prospect_watchlist pw ON pw.id = se.prospect_id
    ORDER BY se.created_at DESC
    LIMIT ${limit}`

  return NextResponse.json({ success: true, signals: rows })
}

async function getWatchlist(params: { status?: string; limit?: number }) {
  const status = params?.status || 'active'
  const limit = params?.limit || 20

  const rows = await sql`
    SELECT pw.id, pw.company_name, pw.website_url, pw.industry, pw.location,
           pw.contact_name, pw.contact_email, pw.prospect_score, pw.status,
           (SELECT COUNT(*) FROM signal_events se WHERE se.prospect_id = pw.id AND se.processed = false)::int as pending_signals,
           (SELECT MAX(se.created_at) FROM signal_events se WHERE se.prospect_id = pw.id) as latest_signal_at
    FROM prospect_watchlist pw
    WHERE pw.status = ${status}
    ORDER BY pw.prospect_score DESC, pw.created_at DESC
    LIMIT ${limit}`

  return NextResponse.json({ success: true, prospects: rows })
}
