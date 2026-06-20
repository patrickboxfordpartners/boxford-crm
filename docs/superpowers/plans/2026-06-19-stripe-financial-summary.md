# Stripe Financial Summary Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Surface financial data from the DB (proposals, contracts, invoices) as a summary card on each contact detail panel and as a revenue overview panel on the main dashboard — no external Stripe API calls, pure DB aggregation.

**Architecture:** Two new API routes aggregate financial data from the existing `proposals` and `invoices` tables. A `FinancialSummaryCard` component is inserted into `ContactDetail` below the action buttons. A `RevenueSummaryPanel` is added to `CrmDashboard` as a new KPI row. All queries are read-only aggregations — no writes.

**Tech Stack:** Next.js 16 App Router, TypeScript, Tailwind CSS, Neon PostgreSQL (`sql` from `@/lib/db`), Clerk auth, Recharts (already installed), lucide-react icons.

## Global Constraints

- TypeScript strict — no `any`
- Auth: every API route must call `const { userId } = await auth()` and return 401 if null
- DB: use `sql` tagged template from `@/lib/db`
- All monetary values stored as cents (INTEGER) in DB — display as dollars in UI
- No external Stripe API calls — DB aggregation only
- Tailwind dark mode classes required (`dark:` variants)
- Follow existing KPI card pattern in `crm-dashboard.tsx` for dashboard panel
- Follow existing section pattern in `contacts-view.tsx` for contact card
- `selected_tier_price` is a TEXT column containing strings like `"$8,500"` or `"$8,500 (F&F: $5,525)"` — parse with regex `\$([0-9,]+)` taking the first match

---

## File Structure

| File | Action | Responsibility |
|------|--------|---------------|
| `app/api/contacts/[id]/financial-summary/route.ts` | Create | Aggregate financial data for one contact |
| `app/api/dashboard/revenue-summary/route.ts` | Create | Aggregate revenue data across all proposals/invoices |
| `components/contacts-view.tsx` | Modify | Add `FinancialSummaryCard` to `ContactDetail` |
| `components/crm-dashboard.tsx` | Modify | Add `RevenueSummaryPanel` to dashboard |

---

### Task 4: Contact financial summary API + card

**Files:**
- Create: `app/api/contacts/[id]/financial-summary/route.ts`
- Modify: `components/contacts-view.tsx`

**Interfaces:**
- Produces: `GET /api/contacts/[id]/financial-summary` →
```typescript
{
  total_contract_value_cents: number   // sum of parsed selected_tier_price where status='accepted'
  total_collected_cents: number        // sum of deposit_amount_cents where status='accepted'
  balance_owed_cents: number           // total_contract_value - total_collected
  active_retainer: boolean             // true if any proposal has stripe_subscription_id non-null
  retainer_amount_cents: number | null // sum of retainer_amount_cents
  proposal_count: number               // total proposals for contact
  accepted_count: number               // proposals with status='accepted'
  invoice_total_cents: number          // sum of total_cents from invoices
  invoice_paid_cents: number           // sum of total_cents from invoices where status='paid'
}
```

- [ ] **Step 1: Create the API route**

Create `app/api/contacts/[id]/financial-summary/route.ts`:

```typescript
import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { sql } from '@/lib/db'

export const dynamic = 'force-dynamic'

function parsePriceCents(priceStr: string | null | undefined): number {
  if (!priceStr) return 0
  const m = priceStr.match(/\$([0-9,]+)/)
  if (!m) return 0
  return parseInt(m[1].replace(/,/g, ''), 10) * 100
}

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { id } = await params

  const proposals = await sql`
    SELECT
      status,
      deposit_amount_cents,
      selected_tier_price,
      retainer_amount_cents,
      stripe_subscription_id
    FROM proposals
    WHERE contact_id = ${id}
  ` as Array<{
    status: string
    deposit_amount_cents: number | null
    selected_tier_price: string | null
    retainer_amount_cents: number | null
    stripe_subscription_id: string | null
  }>

  const invoices = await sql`
    SELECT status, total_cents
    FROM invoices
    WHERE contact_id = ${id}
  ` as Array<{ status: string; total_cents: number }>

  const accepted = proposals.filter(p => p.status === 'accepted')

  const total_contract_value_cents = accepted.reduce(
    (sum, p) => sum + parsePriceCents(p.selected_tier_price), 0
  )
  const total_collected_cents = accepted.reduce(
    (sum, p) => sum + (p.deposit_amount_cents ?? 0), 0
  )
  const balance_owed_cents = Math.max(0, total_contract_value_cents - total_collected_cents)

  const retainerProposal = accepted.find(p => p.stripe_subscription_id)
  const active_retainer = !!retainerProposal
  const retainer_amount_cents = retainerProposal?.retainer_amount_cents ?? null

  const invoice_total_cents = invoices.reduce((sum, i) => sum + (i.total_cents ?? 0), 0)
  const invoice_paid_cents = invoices
    .filter(i => i.status === 'paid')
    .reduce((sum, i) => sum + (i.total_cents ?? 0), 0)

  return NextResponse.json({
    total_contract_value_cents,
    total_collected_cents,
    balance_owed_cents,
    active_retainer,
    retainer_amount_cents,
    proposal_count: proposals.length,
    accepted_count: accepted.length,
    invoice_total_cents,
    invoice_paid_cents,
  })
}
```

- [ ] **Step 2: Add `FinancialSummaryCard` component to contacts-view.tsx**

Find the type definitions near the top of `components/contacts-view.tsx`. After the existing types, add:

```typescript
interface ContactFinancialSummary {
  total_contract_value_cents: number
  total_collected_cents: number
  balance_owed_cents: number
  active_retainer: boolean
  retainer_amount_cents: number | null
  proposal_count: number
  accepted_count: number
  invoice_total_cents: number
  invoice_paid_cents: number
}
```

Then add the `FinancialSummaryCard` component just before the `ContactDetail` function:

```typescript
function FinancialSummaryCard({ contactId }: { contactId: string }) {
  const [data, setData] = useState<ContactFinancialSummary | null>(null)
  const [open, setOpen] = useState(true)

  useEffect(() => {
    fetch(`/api/contacts/${contactId}/financial-summary`)
      .then(r => r.json())
      .then(setData)
      .catch(() => {})
  }, [contactId])

  if (!data || data.proposal_count === 0) return null

  function fmt(cents: number): string {
    return `$${(cents / 100).toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`
  }

  return (
    <div className="border-t border-border/50">
      <button
        onClick={() => setOpen(o => !o)}
        className="w-full flex items-center justify-between px-4 py-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground hover:text-foreground transition-colors"
      >
        <span>Financials</span>
        <svg className={`h-3.5 w-3.5 transition-transform ${open ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      {open && (
        <div className="px-4 pb-4 space-y-2">
          <div className="grid grid-cols-2 gap-2">
            <div className="p-3 rounded-lg bg-secondary/40">
              <p className="text-[10px] text-muted-foreground mb-0.5">Contract Value</p>
              <p className="text-sm font-semibold">{fmt(data.total_contract_value_cents)}</p>
            </div>
            <div className="p-3 rounded-lg bg-secondary/40">
              <p className="text-[10px] text-muted-foreground mb-0.5">Collected</p>
              <p className="text-sm font-semibold text-emerald-600 dark:text-emerald-400">{fmt(data.total_collected_cents)}</p>
            </div>
            {data.balance_owed_cents > 0 && (
              <div className="p-3 rounded-lg bg-secondary/40">
                <p className="text-[10px] text-muted-foreground mb-0.5">Balance Owed</p>
                <p className="text-sm font-semibold text-amber-600 dark:text-amber-400">{fmt(data.balance_owed_cents)}</p>
              </div>
            )}
            {data.active_retainer && data.retainer_amount_cents && (
              <div className="p-3 rounded-lg bg-purple-50 dark:bg-purple-950/30 border border-purple-200 dark:border-purple-800">
                <p className="text-[10px] text-purple-600 dark:text-purple-400 mb-0.5">Retainer / mo</p>
                <p className="text-sm font-semibold text-purple-700 dark:text-purple-300">{fmt(data.retainer_amount_cents)}</p>
              </div>
            )}
          </div>
          <p className="text-[10px] text-muted-foreground px-1">
            {data.accepted_count} of {data.proposal_count} proposal{data.proposal_count !== 1 ? 's' : ''} accepted
            {data.invoice_total_cents > 0 && ` · ${fmt(data.invoice_paid_cents)} of ${fmt(data.invoice_total_cents)} invoiced`}
          </p>
        </div>
      )}
    </div>
  )
}
```

- [ ] **Step 3: Mount FinancialSummaryCard in ContactDetail**

In `ContactDetail`, find the action buttons row (around line 697-740 — the div containing Log, Pipeline, Prep Call buttons). Add `<FinancialSummaryCard contactId={contact.id} />` immediately after the closing tag of that action buttons section:

```tsx
{/* Financial Summary — only renders if contact has proposals */}
<FinancialSummaryCard contactId={contact.id} />
```

- [ ] **Step 4: Verify TypeScript**

```bash
cd /Users/patrickmitchell/boxford-crm && npx tsc --noEmit 2>&1 | grep "error TS" | grep -v contract-pdf
```

Expected: no output.

- [ ] **Step 5: Commit**

```bash
git add app/api/contacts/[id]/financial-summary/route.ts components/contacts-view.tsx
git commit -m "feat: add financial summary card to contact detail panel"
```

---

### Task 5: Dashboard revenue summary API + panel

**Files:**
- Create: `app/api/dashboard/revenue-summary/route.ts`
- Modify: `components/crm-dashboard.tsx`

**Interfaces:**
- Produces: `GET /api/dashboard/revenue-summary` →
```typescript
{
  total_pipeline_value_cents: number      // sum of parsed selected_tier_price for all non-declined proposals
  total_collected_cents: number           // sum of deposit_amount_cents across all accepted proposals
  total_outstanding_cents: number         // pipeline_value - collected for accepted proposals
  active_retainer_count: number           // count of proposals with stripe_subscription_id
  monthly_retainer_cents: number          // sum of retainer_amount_cents for active retainers
  proposals_accepted: number              // count of accepted proposals
  proposals_total: number                 // total proposals
  invoices_outstanding_cents: number      // sum of total_cents for sent/overdue invoices
  invoices_paid_cents: number             // sum of total_cents for paid invoices (last 90 days)
}
```

- [ ] **Step 1: Create the revenue summary API route**

Create `app/api/dashboard/revenue-summary/route.ts`:

```typescript
import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { sql } from '@/lib/db'

export const dynamic = 'force-dynamic'

function parsePriceCents(priceStr: string | null | undefined): number {
  if (!priceStr) return 0
  const m = priceStr.match(/\$([0-9,]+)/)
  if (!m) return 0
  return parseInt(m[1].replace(/,/g, ''), 10) * 100
}

export async function GET(_req: NextRequest) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const proposals = await sql`
    SELECT
      status,
      deposit_amount_cents,
      selected_tier_price,
      retainer_amount_cents,
      stripe_subscription_id
    FROM proposals
    WHERE status != 'declined'
  ` as Array<{
    status: string
    deposit_amount_cents: number | null
    selected_tier_price: string | null
    retainer_amount_cents: number | null
    stripe_subscription_id: string | null
  }>

  const invoices = await sql`
    SELECT status, total_cents
    FROM invoices
    WHERE created_at > NOW() - INTERVAL '90 days'
  ` as Array<{ status: string; total_cents: number }>

  const accepted = proposals.filter(p => p.status === 'accepted')

  const total_pipeline_value_cents = proposals.reduce(
    (sum, p) => sum + parsePriceCents(p.selected_tier_price), 0
  )
  const total_collected_cents = accepted.reduce(
    (sum, p) => sum + (p.deposit_amount_cents ?? 0), 0
  )
  const accepted_contract_value = accepted.reduce(
    (sum, p) => sum + parsePriceCents(p.selected_tier_price), 0
  )
  const total_outstanding_cents = Math.max(0, accepted_contract_value - total_collected_cents)

  const activeRetainers = accepted.filter(p => p.stripe_subscription_id)
  const active_retainer_count = activeRetainers.length
  const monthly_retainer_cents = activeRetainers.reduce(
    (sum, p) => sum + (p.retainer_amount_cents ?? 0), 0
  )

  const invoices_outstanding_cents = invoices
    .filter(i => i.status === 'sent' || i.status === 'overdue')
    .reduce((sum, i) => sum + (i.total_cents ?? 0), 0)

  const invoices_paid_cents = invoices
    .filter(i => i.status === 'paid')
    .reduce((sum, i) => sum + (i.total_cents ?? 0), 0)

  return NextResponse.json({
    total_pipeline_value_cents,
    total_collected_cents,
    total_outstanding_cents,
    active_retainer_count,
    monthly_retainer_cents,
    proposals_accepted: accepted.length,
    proposals_total: proposals.length,
    invoices_outstanding_cents,
    invoices_paid_cents,
  })
}
```

- [ ] **Step 2: Add `RevenueSummaryPanel` component to crm-dashboard.tsx**

Read `components/crm-dashboard.tsx` to find the existing KPI card pattern. Then add the `RevenueSummaryPanel` component just before the `CrmDashboard` function:

```typescript
interface RevenueSummary {
  total_pipeline_value_cents: number
  total_collected_cents: number
  total_outstanding_cents: number
  active_retainer_count: number
  monthly_retainer_cents: number
  proposals_accepted: number
  proposals_total: number
  invoices_outstanding_cents: number
  invoices_paid_cents: number
}

function RevenueSummaryPanel() {
  const [data, setData] = useState<RevenueSummary | null>(null)

  useEffect(() => {
    fetch('/api/dashboard/revenue-summary')
      .then(r => r.json())
      .then(setData)
      .catch(() => {})
  }, [])

  function fmt(cents: number): string {
    if (cents >= 100000) return `$${(cents / 100000).toFixed(1)}K`
    return `$${(cents / 100).toLocaleString('en-US', { minimumFractionDigits: 0 })}`
  }

  if (!data) return null

  const acceptance_rate = data.proposals_total > 0
    ? Math.round((data.proposals_accepted / data.proposals_total) * 100)
    : 0

  return (
    <div className="col-span-2 lg:col-span-4">
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-sm font-semibold text-foreground">Revenue</h3>
        <span className="text-xs text-muted-foreground">{data.proposals_accepted}/{data.proposals_total} proposals accepted ({acceptance_rate}%)</span>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="p-4 rounded-xl bg-card border border-border/50">
          <p className="text-xs text-muted-foreground mb-1">Pipeline Value</p>
          <p className="text-xl font-bold">{fmt(data.total_pipeline_value_cents)}</p>
          <p className="text-[10px] text-muted-foreground mt-0.5">all active proposals</p>
        </div>
        <div className="p-4 rounded-xl bg-card border border-border/50">
          <p className="text-xs text-muted-foreground mb-1">Collected</p>
          <p className="text-xl font-bold text-emerald-600 dark:text-emerald-400">{fmt(data.total_collected_cents)}</p>
          <p className="text-[10px] text-muted-foreground mt-0.5">deposits received</p>
        </div>
        <div className="p-4 rounded-xl bg-card border border-border/50">
          <p className="text-xs text-muted-foreground mb-1">Outstanding</p>
          <p className="text-xl font-bold text-amber-600 dark:text-amber-400">{fmt(data.total_outstanding_cents)}</p>
          <p className="text-[10px] text-muted-foreground mt-0.5">
            {data.invoices_outstanding_cents > 0 ? `${fmt(data.invoices_outstanding_cents)} invoiced` : 'balance owed'}
          </p>
        </div>
        <div className="p-4 rounded-xl bg-card border border-border/50">
          <p className="text-xs text-muted-foreground mb-1">Monthly Retainer</p>
          <p className="text-xl font-bold text-purple-600 dark:text-purple-400">
            {data.active_retainer_count > 0 ? fmt(data.monthly_retainer_cents) : '—'}
          </p>
          <p className="text-[10px] text-muted-foreground mt-0.5">
            {data.active_retainer_count > 0 ? `${data.active_retainer_count} active` : 'no retainers'}
          </p>
        </div>
      </div>
    </div>
  )
}
```

- [ ] **Step 3: Mount RevenueSummaryPanel in CrmDashboard**

In `components/crm-dashboard.tsx`, find the KPI cards grid (the `grid grid-cols-2 lg:grid-cols-4 gap-4` div). Add `<RevenueSummaryPanel />` as the **first child** of that grid, before the existing KPI cards:

```tsx
<div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
  <RevenueSummaryPanel />
  {/* existing KPI cards follow */}
  ...
</div>
```

- [ ] **Step 4: Add `useState` and `useEffect` imports to crm-dashboard.tsx if not present**

Check the React import at the top of `crm-dashboard.tsx`. Ensure `useState` and `useEffect` are imported.

- [ ] **Step 5: Verify TypeScript**

```bash
cd /Users/patrickmitchell/boxford-crm && npx tsc --noEmit 2>&1 | grep "error TS" | grep -v contract-pdf
```

Expected: no output.

- [ ] **Step 6: Commit**

```bash
git add app/api/dashboard/revenue-summary/route.ts components/crm-dashboard.tsx
git commit -m "feat: add revenue summary panel to CRM dashboard"
```

---

## Self-Review

**Spec coverage:**
- ✅ Per-contact financial summary card (contract value, collected, balance, retainer)
- ✅ Only renders when contact has proposals (hidden for contacts with no financial history)
- ✅ Dashboard revenue panel (pipeline, collected, outstanding, retainer)
- ✅ No external Stripe API calls — pure DB aggregation
- ✅ `selected_tier_price` parsed with regex — handles F&F format
- ✅ Auth on both API routes
- ✅ Dark mode Tailwind variants throughout

**Placeholder scan:** Clean — all code complete.

**Type consistency:**
- `ContactFinancialSummary` defined in Task 4, used in `FinancialSummaryCard`
- `RevenueSummary` defined in Task 5, used in `RevenueSummaryPanel`
- Both API routes return shapes that exactly match their interface definitions
- `parsePriceCents` duplicated in both routes — intentional (YAGNI, routes are independent)
