# Home View: Copilot + Needs Attention — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the default CRM landing page with a split-pane view that surfaces actionable attention items on the left and a context-aware Copilot on the right.

**Architecture:** A new `HomeView` component fetches one `/api/dashboard/attention` endpoint and renders a 40/60 split. Clicking any attention item seeds the Copilot input with a context string. Pipeline cards get a `LastTouchChip` powered by a batched activity query. No new DB tables.

**Tech Stack:** Next.js 16 App Router, TypeScript, Tailwind CSS, Neon/`@neondatabase/serverless`, Clerk auth, Radix UI, Lucide icons.

## Global Constraints

- All imports use `@/` path aliases (e.g. `@/lib/db`, `@/components/...`)
- Auth guard: every API route must call `auth()` from `@clerk/nextjs/server` and return 401 if no `userId`
- DB access only via `sql` tagged template from `@/lib/db` — never raw strings
- `export const dynamic = "force-dynamic"` on every API route
- No new database tables or schema migrations
- No auto-sending of Copilot context — user must press Send
- TypeScript strict — no `any` unless unavoidable, prefer explicit interfaces
- Never use curly/smart quotes in TypeScript — only straight quotes

---

## File Map

| File | Status | Responsibility |
|------|--------|---------------|
| `app/api/dashboard/attention/route.ts` | **Create** | Single GET endpoint returning all 5 attention categories |
| `components/home-view.tsx` | **Create** | Split-pane home: attention feed left, Copilot right |
| `components/ask-copilot.tsx` | **Modify** | Add `seedMessage?: string` prop |
| `components/pipeline-view.tsx` | **Modify** | Add `LastTouchChip` to kanban cards |
| `components/crm-shell.tsx` | **Modify** | Wire `home` case, change default |
| `components/sidebar.tsx` | **Modify** | Add Home nav item, move Dashboard to Insights |

---

### Task 1: `/api/dashboard/attention` endpoint

**Files:**
- Create: `app/api/dashboard/attention/route.ts`

**Interfaces:**
- Produces:
  ```ts
  interface AttentionData {
    coldDeals: ColdDeal[]
    viewedProposals: ViewedProposal[]
    overdueTasks: OverdueTask[]
    unhandledInbox: UnhandledInboxItem[]
    unmatchedPayments: UnmatchedPayment[]
  }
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
  ```

- [ ] **Step 1: Create the route file**

```ts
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
        LEFT JOIN activities a ON a.contact_id = p.contact_id
        WHERE p.stage NOT IN ('closed', 'lost')
        GROUP BY p.id, c.company, c.name
        HAVING MAX(a.created_at) IS NULL OR MAX(a.created_at) < NOW() - INTERVAL '7 days'
        ORDER BY p.deal_value DESC NULLS LAST
        LIMIT 20
      `,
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
      `,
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
      `,
      // Unhandled inbox
      sql`
        SELECT id, subject, from_name, created_at AS received_at
        FROM inbox_items
        WHERE handled = false
        ORDER BY created_at DESC
        LIMIT 20
      `,
      // Unmatched Stripe payments (cap at 10)
      sql`
        SELECT id, amount_cents, description, stripe_created_at AS payment_date
        FROM stripe_payments
        WHERE contact_id IS NULL
        ORDER BY stripe_created_at DESC
        LIMIT 10
      `,
    ])

  return NextResponse.json({
    coldDeals: coldDealsRaw as ColdDeal[],
    viewedProposals: (viewedProposalsRaw as Array<ViewedProposal & { days_since_viewed: string }>).map(r => ({
      ...r,
      days_since_viewed: Math.round(Number(r.days_since_viewed)),
    })),
    overdueTasks: overdueTasksRaw as OverdueTask[],
    unhandledInbox: unhandledInboxRaw as UnhandledInboxItem[],
    unmatchedPayments: unmatchedPaymentsRaw as UnmatchedPayment[],
  })
}
```

- [ ] **Step 2: Verify the route builds**

```bash
cd /Users/patrickmitchell/boxford-crm && npx tsc --noEmit 2>&1 | grep attention
```
Expected: no output (no type errors in this file).

- [ ] **Step 3: Commit**

```bash
git add app/api/dashboard/attention/route.ts
git commit -m "feat: /api/dashboard/attention endpoint — five attention signals"
```

---

### Task 2: Add `seedMessage` prop to `AskCopilot`

**Files:**
- Modify: `components/ask-copilot.tsx`

**Interfaces:**
- Consumes: nothing from Task 1
- Produces: `AskCopilot` now accepts `seedMessage?: string` prop. When the prop changes to a non-empty string, the input field is populated with that value. The context string `[CONTEXT] ...` prefix is prepended to the API payload but stripped from the displayed input.

- [ ] **Step 1: Update the component signature and add seedMessage effect**

Find this block in `components/ask-copilot.tsx` (line 59):
```ts
export function AskCopilot() {
  const [question, setQuestion] = useState("")
```

Replace with:
```ts
export function AskCopilot({ seedMessage }: { seedMessage?: string }) {
  const [question, setQuestion] = useState("")
```

Then find the existing `useEffect` that focuses the input (line 68):
```ts
  useEffect(() => {
    inputRef.current?.focus()
  }, [])
```

Add a new effect immediately after it:
```ts
  useEffect(() => {
    if (seedMessage) {
      setQuestion(seedMessage)
      inputRef.current?.focus()
    }
  }, [seedMessage])
```

- [ ] **Step 2: Verify TypeScript is happy**

```bash
cd /Users/patrickmitchell/boxford-crm && npx tsc --noEmit 2>&1 | grep ask-copilot
```
Expected: no output.

- [ ] **Step 3: Commit**

```bash
git add components/ask-copilot.tsx
git commit -m "feat: AskCopilot accepts seedMessage prop"
```

---

### Task 3: `HomeView` component

**Files:**
- Create: `components/home-view.tsx`

**Interfaces:**
- Consumes: `AttentionData` shape from Task 1's API response; `AskCopilot` with `seedMessage` prop from Task 2
- Produces: `HomeView` — default export, no props

- [ ] **Step 1: Create the component**

```tsx
// components/home-view.tsx
"use client"

import { useEffect, useState } from "react"
import { AlertCircle, Clock, Eye, Inbox, CreditCard, ChevronRight, Loader2 } from "lucide-react"
import { CompanyLogo } from "@/components/company-logo"
import { AskCopilot } from "@/components/ask-copilot"
import { extractDomain } from "@/lib/utils"

// ── Types ────────────────────────────────────────────────────────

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

interface AttentionData {
  coldDeals: ColdDeal[]
  viewedProposals: ViewedProposal[]
  overdueTasks: OverdueTask[]
  unhandledInbox: UnhandledInboxItem[]
  unmatchedPayments: UnmatchedPayment[]
}

// ── Helpers ──────────────────────────────────────────────────────

function daysAgo(n: number): string {
  if (n >= 999) return "never contacted"
  if (n === 0) return "today"
  if (n === 1) return "1 day ago"
  return `${n}d ago`
}

function fmtCents(cents: number): string {
  return `$${(cents / 100).toLocaleString("en-US", { minimumFractionDigits: 0 })}`
}

function fmtDate(iso: string): string {
  const d = new Date(iso)
  const days = Math.floor((Date.now() - d.getTime()) / 86400000)
  if (days === 0) return "today"
  if (days === 1) return "yesterday"
  return `${days}d ago`
}

// ── Attention row ────────────────────────────────────────────────

function AttentionRow({
  logoUrl,
  primary,
  secondary,
  meta,
  onClick,
}: {
  logoUrl?: string
  primary: string
  secondary: string
  meta: string
  onClick: () => void
}) {
  return (
    <button
      onClick={onClick}
      className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg hover:bg-secondary/50 transition-colors text-left group"
    >
      {logoUrl ? (
        <CompanyLogo domain={logoUrl} size={28} />
      ) : (
        <div className="w-7 h-7 rounded-md bg-secondary/60 shrink-0" />
      )}
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium text-foreground truncate">{primary}</p>
        <p className="text-xs text-muted-foreground truncate">{secondary}</p>
      </div>
      <span className="text-[11px] text-muted-foreground/70 shrink-0 group-hover:text-muted-foreground">{meta}</span>
      <ChevronRight className="h-3.5 w-3.5 text-muted-foreground/40 shrink-0" />
    </button>
  )
}

// ── Category group ───────────────────────────────────────────────

function CategoryGroup({
  icon: Icon,
  label,
  count,
  children,
}: {
  icon: React.ElementType
  label: string
  count: number
  children: React.ReactNode
}) {
  if (count === 0) return null
  return (
    <div className="space-y-0.5">
      <div className="flex items-center gap-2 px-3 py-1.5">
        <Icon className="h-3.5 w-3.5 text-muted-foreground/60" />
        <span className="text-[11px] font-semibold text-muted-foreground/60 uppercase tracking-wider">{label}</span>
        <span className="ml-auto text-[10px] font-semibold px-1.5 py-0.5 rounded-md bg-destructive/80 text-destructive-foreground">
          {count}
        </span>
      </div>
      {children}
    </div>
  )
}

// ── Main component ───────────────────────────────────────────────

export function HomeView() {
  const [data, setData] = useState<AttentionData | null>(null)
  const [loading, setLoading] = useState(true)
  const [seedMessage, setSeedMessage] = useState<string | undefined>(undefined)

  useEffect(() => {
    fetch("/api/dashboard/attention")
      .then(r => r.json())
      .then(setData)
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [])

  const totalCount = data
    ? data.coldDeals.length +
      data.viewedProposals.length +
      data.overdueTasks.length +
      data.unhandledInbox.length +
      data.unmatchedPayments.length
    : 0

  function seed(msg: string) {
    setSeedMessage(undefined) // clear first so re-clicking same item re-triggers effect
    setTimeout(() => setSeedMessage(msg), 0)
  }

  return (
    <div className="flex h-full overflow-hidden">
      {/* ── Left column: Needs Attention ── */}
      <div className="w-[40%] border-r border-border flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-border/50 shrink-0">
          <h2 className="text-sm font-semibold text-foreground">Needs Attention</h2>
          {!loading && totalCount > 0 && (
            <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-destructive/80 text-destructive-foreground">
              {totalCount}
            </span>
          )}
        </div>

        {/* Feed */}
        <div className="flex-1 overflow-y-auto px-2 py-2 space-y-3">
          {loading && (
            <div className="flex items-center gap-2 px-3 py-4 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              Loading...
            </div>
          )}

          {!loading && data && totalCount === 0 && (
            <div className="px-3 py-8 text-center text-sm text-muted-foreground">
              Nothing needs attention.
            </div>
          )}

          {data && (
            <>
              <CategoryGroup icon={AlertCircle} label="Cold Deals" count={data.coldDeals.length}>
                {data.coldDeals.map(d => (
                  <AttentionRow
                    key={d.id}
                    logoUrl={extractDomain(d.company_name) || undefined}
                    primary={d.company_name}
                    secondary={`${d.stage.charAt(0).toUpperCase() + d.stage.slice(1)}${d.deal_value ? ` · $${d.deal_value.toLocaleString()}` : ""}`}
                    meta={daysAgo(d.days_since_contact)}
                    onClick={() => seed(
                      `[CONTEXT] Cold deal: ${d.company_name}${d.deal_value ? ` ($${d.deal_value.toLocaleString()} · ${d.stage})` : ` (${d.stage})`} — ${daysAgo(d.days_since_contact)} since last contact. `
                    )}
                  />
                ))}
              </CategoryGroup>

              <CategoryGroup icon={Eye} label="Proposals Viewed, Not Accepted" count={data.viewedProposals.length}>
                {data.viewedProposals.map(p => (
                  <AttentionRow
                    key={p.id}
                    primary={p.company_name}
                    secondary={p.contact_name}
                    meta={`viewed ${daysAgo(p.days_since_viewed)}`}
                    onClick={() => seed(
                      `[CONTEXT] Viewed proposal: ${p.company_name} (${p.contact_name}) viewed the proposal ${daysAgo(p.days_since_viewed)} and hasn't responded. `
                    )}
                  />
                ))}
              </CategoryGroup>

              <CategoryGroup icon={Clock} label="Overdue Tasks" count={data.overdueTasks.length}>
                {data.overdueTasks.map(t => (
                  <AttentionRow
                    key={t.id}
                    primary={t.title}
                    secondary={t.company_name || "No contact linked"}
                    meta={`due ${fmtDate(t.due_date)}`}
                    onClick={() => seed(
                      `[CONTEXT] Overdue task: "${t.title}"${t.company_name ? ` for ${t.company_name}` : ""} — was due ${fmtDate(t.due_date)}. `
                    )}
                  />
                ))}
              </CategoryGroup>

              <CategoryGroup icon={Inbox} label="Unhandled Inbox" count={data.unhandledInbox.length}>
                {data.unhandledInbox.map(i => (
                  <AttentionRow
                    key={i.id}
                    primary={i.from_name || "Unknown sender"}
                    secondary={i.subject || "(no subject)"}
                    meta={fmtDate(i.received_at)}
                    onClick={() => seed(
                      `[CONTEXT] Unhandled inbox item from ${i.from_name || "unknown"}: "${i.subject || "no subject"}" received ${fmtDate(i.received_at)}. `
                    )}
                  />
                ))}
              </CategoryGroup>

              <CategoryGroup icon={CreditCard} label="Unmatched Payments" count={data.unmatchedPayments.length}>
                {data.unmatchedPayments.map(p => (
                  <AttentionRow
                    key={p.id}
                    primary={fmtCents(p.amount_cents)}
                    secondary={p.description || "No description"}
                    meta={fmtDate(p.payment_date)}
                    onClick={() => seed(
                      `[CONTEXT] Unmatched Stripe payment: ${fmtCents(p.amount_cents)} received ${fmtDate(p.payment_date)}${p.description ? ` — "${p.description}"` : ""}. `
                    )}
                  />
                ))}
              </CategoryGroup>
            </>
          )}
        </div>
      </div>

      {/* ── Right column: Copilot ── */}
      <div className="flex-1 flex flex-col overflow-hidden">
        <div className="px-6 pt-4 pb-2 shrink-0 border-b border-border/50">
          <p className="text-xs text-muted-foreground">Ask about any deal, contact, or proposal</p>
        </div>
        <div className="flex-1 overflow-hidden">
          <AskCopilot seedMessage={seedMessage} />
        </div>
      </div>
    </div>
  )
}
```

- [ ] **Step 2: Check TypeScript**

```bash
cd /Users/patrickmitchell/boxford-crm && npx tsc --noEmit 2>&1 | grep home-view
```
Expected: no output.

- [ ] **Step 3: Commit**

```bash
git add components/home-view.tsx
git commit -m "feat: HomeView — attention feed + Copilot split pane"
```

---

### Task 4: Wire `HomeView` into shell and sidebar

**Files:**
- Modify: `components/crm-shell.tsx`
- Modify: `components/sidebar.tsx`

**Interfaces:**
- Consumes: `HomeView` from Task 3

- [ ] **Step 1: Update `crm-shell.tsx`**

At the top of `components/crm-shell.tsx`, add the import after the existing imports:
```ts
import { HomeView } from "@/components/home-view"
```

In the `switch (activePage)` block, add a case before `case "dashboard"`:
```ts
    case "home":
      return <HomeView />
```

Change the `default:` case from:
```ts
    default:
      return <CommandCenter />
```
to:
```ts
    default:
      return <HomeView />
```

- [ ] **Step 2: Update `sidebar.tsx`**

In `components/sidebar.tsx`, find the import line that includes `LayoutDashboard` and add `Home` to it:
```ts
import { Users, Kanban, CheckSquare, Inbox, BarChart3, Settings, FileText, GitMerge, Crosshair, ShieldAlert, LayoutDashboard, Landmark, Receipt, ScrollText, ChevronDown, AlertCircle, Home } from "lucide-react"
```

Find the CRM group items array and replace it:
```ts
  {
    key: "crm",
    section: "CRM",
    defaultOpen: true,
    items: [
      { id: "home",       label: "Home",       icon: Home },
      { id: "contacts",   label: "Contacts",   icon: Users },
      { id: "pipeline",   label: "Pipeline",   icon: Kanban },
      { id: "deal-health",label: "Deal Health",icon: ShieldAlert },
      { id: "proposals",  label: "Proposals",  icon: FileText },
      { id: "prospecting",label: "Prospecting",icon: Crosshair },
      { id: "tasks",      label: "Tasks",      icon: CheckSquare },
      { id: "inbox",      label: "Inbox",      icon: Inbox },
    ],
  },
```

Find the Insights group and add Dashboard as the first item:
```ts
  {
    key: "insights",
    section: "Insights",
    defaultOpen: false,
    items: [
      { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
      { id: "analytics", label: "Analytics", icon: BarChart3 },
      { id: "referrals", label: "Referrals", icon: GitMerge },
    ],
  },
```

- [ ] **Step 3: Check TypeScript**

```bash
cd /Users/patrickmitchell/boxford-crm && npx tsc --noEmit 2>&1 | grep -E "crm-shell|sidebar"
```
Expected: no output.

- [ ] **Step 4: Commit**

```bash
git add components/crm-shell.tsx components/sidebar.tsx
git commit -m "feat: wire HomeView as default landing, move Dashboard to Insights"
```

---

### Task 5: `LastTouchChip` on pipeline kanban cards

**Files:**
- Modify: `components/pipeline-view.tsx`

**Interfaces:**
- Consumes: existing `PipelineItem` (has `contactId: string`)
- Produces: `LastTouchChip` component; `useLastTouch` hook that batch-fetches last activity per contact

- [ ] **Step 1: Add the batch-fetch hook and chip component**

Near the top of `components/pipeline-view.tsx`, after the existing imports, add:

```ts
// ── Last touch batch fetch ────────────────────────────────────
function useLastTouch(contactIds: string[]): Record<string, string> {
  const [map, setMap] = useState<Record<string, string>>({})

  useEffect(() => {
    const ids = contactIds.filter(Boolean)
    if (!ids.length) return
    fetch("/api/pipeline/last-touch", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ contactIds: ids }),
    })
      .then(r => r.json())
      .then((data: { map: Record<string, string> }) => setMap(data.map || {}))
      .catch(() => {})
  }, [contactIds.join(",")])

  return map
}

function LastTouchChip({ lastContactAt }: { lastContactAt: string | undefined }) {
  if (!lastContactAt) return null
  const days = Math.floor((Date.now() - new Date(lastContactAt).getTime()) / 86400000)
  const label = days === 0 ? "today" : days === 1 ? "1d ago" : `${days}d ago`
  const isStale = days > 7
  return (
    <span className={`inline-flex items-center text-[10px] px-1.5 py-0.5 rounded-md font-medium ${
      isStale
        ? "bg-red-500/15 text-red-400 ring-1 ring-red-500/30"
        : "bg-secondary text-muted-foreground ring-1 ring-border"
    }`}>
      {isStale ? "⚠ " : ""}Last touch: {label}
    </span>
  )
}
```

- [ ] **Step 2: Create `/api/pipeline/last-touch` route**

Create the file `app/api/pipeline/last-touch/route.ts`:

```ts
import { NextRequest, NextResponse } from "next/server"
import { auth } from "@clerk/nextjs/server"
import { sql } from "@/lib/db"

export const dynamic = "force-dynamic"

export async function POST(req: NextRequest) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  const { contactIds } = await req.json() as { contactIds: string[] }
  if (!Array.isArray(contactIds) || contactIds.length === 0) {
    return NextResponse.json({ map: {} })
  }

  const rows = await sql`
    SELECT contact_id, MAX(created_at)::text AS last_contact_at
    FROM activities
    WHERE contact_id = ANY(${contactIds})
    GROUP BY contact_id
  ` as Array<{ contact_id: string; last_contact_at: string }>

  const map: Record<string, string> = {}
  rows.forEach(r => { map[r.contact_id] = r.last_contact_at })

  return NextResponse.json({ map })
}
```

- [ ] **Step 3: Consume `useLastTouch` in the kanban board**

In `pipeline-view.tsx`, find the kanban board component (search for `KanbanBoard` or the function that renders stage columns and maps over pipeline items). It will look roughly like:

```ts
const stageItems = pipeline.filter(p => p.stage === stage)
```

Find where `pipeline` items are available at the top level of the kanban view and add the hook call:

```ts
const contactIds = pipeline.map(p => p.contactId).filter(Boolean)
const lastTouchMap = useLastTouch(contactIds)
```

- [ ] **Step 4: Render `LastTouchChip` on each kanban card**

Find the kanban card render — it's a function around line 764 in pipeline-view.tsx that accepts `{ item: PipelineItem; onSelect: (item: PipelineItem) => void }`. Add the chip after the deal value or stage badge inside the card. Look for where `item.dealValue` or `item.stage` is rendered and add after it:

```tsx
<LastTouchChip lastContactAt={lastTouchMap[item.contactId]} />
```

- [ ] **Step 5: Check TypeScript**

```bash
cd /Users/patrickmitchell/boxford-crm && npx tsc --noEmit 2>&1 | grep -E "pipeline-view|last-touch"
```
Expected: no output.

- [ ] **Step 6: Commit**

```bash
git add components/pipeline-view.tsx app/api/pipeline/last-touch/route.ts
git commit -m "feat: LastTouchChip on pipeline kanban cards with batch activity fetch"
```

---

### Task 6: Build verification and smoke test

- [ ] **Step 1: Full TypeScript check**

```bash
cd /Users/patrickmitchell/boxford-crm && npx tsc --noEmit
```
Expected: no errors.

- [ ] **Step 2: Production build**

```bash
cd /Users/patrickmitchell/boxford-crm && npm run build 2>&1 | tail -20
```
Expected: `✓ Compiled successfully` — no errors, only possible warnings.

- [ ] **Step 3: Start dev server and verify**

```bash
cd /Users/patrickmitchell/boxford-crm && npm run dev
```

Open http://localhost:3000 and confirm:
- [ ] Default landing is the split-pane HomeView (not the chart dashboard)
- [ ] Left column shows "Needs Attention" header with count badge
- [ ] Each attention category that has items shows its group header and rows
- [ ] Clicking an attention row populates the Copilot input (does NOT auto-send)
- [ ] Sidebar shows "Home" as first CRM item; "Dashboard" appears under Insights
- [ ] Pipeline view shows "Last touch" chips on kanban cards where activities exist
- [ ] Chips appear red/stale for deals with no contact in 7+ days

- [ ] **Step 4: Final commit**

```bash
git add -A
git commit -m "chore: home view + attention feed complete"
```
