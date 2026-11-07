// app/api/dashboard/attention/route.ts
import { NextResponse } from "next/server"
import { auth } from "@clerk/nextjs/server"
import { sql } from "@/lib/db"

export const dynamic = "force-dynamic"

interface ColdDeal {
  id: string
  company_name: string
  stage: string
  deal_value: number | null
  days_since_contact: number
  contact_id: string | null
}

interface ViewedProposal {
  id: string
  company_name: string
  contact_name: string
  days_since_viewed: number
}

interface OverdueTask {
  id: string
  title: string
  due_date: string
  contact_id: string | null
  company_name: string | null
}

interface UnhandledInboxItem {
  id: string
  subject: string | null
  from_name: string | null
  received_at: string
}

interface UnmatchedPayment {
  id: string
  amount_cents: number
  description: string | null
  payment_date: string
}

export async function GET() {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  const failedSources: string[] = []
  const [coldDealsRaw, viewedProposalsRaw, overdueTasksRaw, unhandledInboxRaw, unmatchedPaymentsRaw] =
    await Promise.all([
      // Cold deals: active stages with no activity in 7+ days (or never)
      sql`
        SELECT
          p.id,
          COALESCE(p.deal_name, c.company, c.name, 'Unnamed Deal') AS company_name,
          p.stage,
          p.deal_value,
          p.contact_id,
          COALESCE(
            EXTRACT(EPOCH FROM (NOW() - MAX(a.created_at))) / 86400,
            999
          )::int AS days_since_contact
        FROM pipeline_items p
        LEFT JOIN contacts c ON c.id = p.contact_id
        LEFT JOIN activities a ON (
          a.pipeline_item_id = p.id
          OR (a.pipeline_item_id IS NULL AND a.contact_id = p.contact_id)
        )
        WHERE p.stage NOT IN ('closed', 'lost')
        GROUP BY p.id, c.company, c.name
        HAVING MAX(a.created_at) IS NULL OR MAX(a.created_at) < NOW() - INTERVAL '7 days'
        ORDER BY p.deal_value DESC NULLS LAST
        LIMIT 20
      `.catch(() => { failedSources.push("coldDeals"); return [] }),
      // Proposals viewed but not accepted
      sql`
        SELECT
          id,
          company_name,
          contact_name,
          EXTRACT(EPOCH FROM (NOW() - first_viewed_at)) / 86400 AS days_since_viewed
        FROM proposals
        WHERE status IN ('sent', 'viewed')
          AND first_viewed_at IS NOT NULL
        ORDER BY first_viewed_at ASC
        LIMIT 20
      `.catch(() => { failedSources.push("viewedProposals"); return [] }),
      // Overdue tasks
      sql`
        SELECT
          t.id,
          t.description AS title,
          t.due_date,
          t.linked_contact_id AS contact_id,
          c.company AS company_name
        FROM tasks t
        LEFT JOIN contacts c ON c.id = t.linked_contact_id
        WHERE t.completed = false
          AND t.due_date < NOW()
        ORDER BY t.due_date ASC
        LIMIT 20
      `.catch(() => { failedSources.push("overdueTasks"); return [] }),
      // Unhandled inbox
      sql`
        SELECT id, subject, from_name, created_at AS received_at
        FROM inbox_items
        WHERE handled = false
        ORDER BY created_at DESC
        LIMIT 20
      `.catch(() => { failedSources.push("unhandledInbox"); return [] }),
      // Unmatched Stripe payments (cap at 10)
      sql`
        SELECT id, amount_cents, description, stripe_created_at AS payment_date
        FROM stripe_payments
        WHERE contact_id IS NULL
        ORDER BY stripe_created_at DESC
        LIMIT 10
      `.catch(() => { failedSources.push("unmatchedPayments"); return [] }),
    ])

  // True totals for the money desk (#49 finding 2): the lists above are capped
  // samples (20 viewed proposals, 10 unmatched payments), so a plain length
  // understates the queue. Counts run over the same predicates, uncapped.
  // A failed count stays null — coercing it to 0 would dress pending work up
  // as an empty queue (PR51 finding 1).
  const [viewedProposalsTotal, unmatchedPaymentsTotal] = await Promise.all([
    sql`SELECT COUNT(*)::int AS total FROM proposals WHERE status IN ('sent', 'viewed') AND first_viewed_at IS NOT NULL`
      .then(rows => (rows[0] as { total?: number } | undefined)?.total ?? null)
      .catch(() => null),
    sql`SELECT COUNT(*)::int AS total FROM stripe_payments WHERE contact_id IS NULL`
      .then(rows => (rows[0] as { total?: number } | undefined)?.total ?? null)
      .catch(() => null),
  ])

  return NextResponse.json({
    failedSources,
    coldDeals: coldDealsRaw as ColdDeal[],
    viewedProposals: (viewedProposalsRaw as Array<ViewedProposal & { days_since_viewed: string }>).map(r => ({
      ...r,
      days_since_viewed: Math.round(Number(r.days_since_viewed)),
    })),
    viewedProposalsTotal,
    unmatchedPaymentsTotal,
    overdueTasks: overdueTasksRaw as OverdueTask[],
    unhandledInbox: unhandledInboxRaw as UnhandledInboxItem[],
    unmatchedPayments: unmatchedPaymentsRaw as UnmatchedPayment[],
  })
}
