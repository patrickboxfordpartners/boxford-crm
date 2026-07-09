# Home View: Copilot + Needs Attention

**Date:** 2026-07-09
**Status:** Approved

## Problem

The CRM opens to a dashboard of charts. Charts describe the past. The first question every morning is: what needs my attention right now? That answer is buried across five different views.

Additionally, Ask Copilot is a sidebar navigation item — discoverable only if you know it's there, and context-free when you arrive.

## Goal

Make the CRM actionable from the first second: attention items on the left, Copilot on the right, ready to act on whatever you click.

## Scope

- New `HomeView` component as the default landing page
- `CrmDashboard` moved to Insights group in sidebar (still accessible)
- `/api/dashboard/attention` endpoint aggregating five signal types
- `lastContactAt` chip on pipeline kanban cards
- `seedMessage` prop on `AskCopilot` wired to attention item clicks

No new database tables. No changes to existing views.

---

## Layout

Split pane, fixed viewport height (no full-page scroll).

### Left column — 40% width

Header: "Needs Attention" with a live count badge (sum of all items).

Five collapsible category groups rendered in priority order:

1. **Cold Deals** — pipeline items in non-closed stages with no activity in 7+ days
2. **Proposals Viewed, Not Accepted** — proposals with `first_viewed_at` set, status `sent` or `viewed`
3. **Overdue Tasks** — incomplete tasks past due date
4. **Unhandled Inbox** — inbox items where `handled = false`
5. **Unmatched Payments** — Stripe payments not yet assigned to a contact

Each category group:
- Shows a count badge; collapses entirely when count is zero
- Renders items as compact rows: company logo + name, signal description, time elapsed
- Clicking a row: opens contact/deal detail in right-side slide panel AND injects a context seed into the Copilot input field (not auto-sent)

Empty state for the entire left column: "Nothing needs attention." No cards shown.

### Right column — 60% width

The existing `AskCopilot` component, full height.

New `seedMessage?: string` prop: when set, the value is placed into the input field so the user sees it and can edit or send. It is not auto-sent.

A single subheader line above the input: `"Ask about any deal, contact, or proposal"`.

The context seed prepended to API calls (stripped from display):
```
[CONTEXT] {category}: {company_name} ({deal_value · stage}) — {signal_description}.
```

---

## Data Layer

### `/api/dashboard/attention` (GET)

Single endpoint, one round-trip. Returns:

```ts
{
  coldDeals: Array<{
    id: string
    company_name: string
    stage: string
    deal_value: number | null
    days_since_contact: number
    contact_id: string | null
  }>
  viewedProposals: Array<{
    id: string
    company_name: string
    contact_name: string
    days_since_viewed: number
  }>
  overdueTasks: Array<{
    id: string
    title: string
    due_date: string
    contact_id: string | null
    company_name: string | null
  }>
  unhandledInbox: Array<{
    id: string
    subject: string | null
    from_name: string | null
    received_at: string
  }>
  unmatchedPayments: Array<{
    id: string
    amount_cents: number
    description: string | null
    payment_date: string
  }>
}
```

**Cold deals query:** pipeline items with `stage NOT IN ('closed', 'lost')`, left-joined to activities on `contact_id`, grouped to find `MAX(activities.created_at)`. Items where max is NULL or older than 7 days qualify. Ordered by `deal_value DESC NULLS LAST`.

**Viewed proposals query:** `SELECT * FROM proposals WHERE status IN ('sent', 'viewed') AND first_viewed_at IS NOT NULL ORDER BY first_viewed_at ASC`.

**Overdue tasks query:** `SELECT * FROM tasks WHERE completed = false AND due_date < NOW() ORDER BY due_date ASC`.

**Unhandled inbox:** `SELECT * FROM inbox_items WHERE handled = false ORDER BY created_at DESC LIMIT 20`.

**Unmatched payments:** proxied from existing `/api/stripe/unmatched` logic, capped at 10 items.

### `lastContactAt` on pipeline cards

After loading pipeline items, a single batched query:
```sql
SELECT contact_id, MAX(created_at) as last_contact_at
FROM activities
WHERE contact_id = ANY($1)
GROUP BY contact_id
```

Rendered on each kanban card as a chip: `"Last touch: 4d ago"` using a muted style. Red tint when > 7 days. No chip when no activities exist yet.

---

## Component Changes

### `components/home-view.tsx` (new)

- Fetches `/api/dashboard/attention` on mount
- Renders split layout
- Manages `seedMessage` state, passed to `AskCopilot`
- Manages `detailPanel` state (contact/deal id + type) for slide panel

### `components/ask-copilot.tsx` (modified)

- Add `seedMessage?: string` prop
- `useEffect` on `seedMessage`: when it changes and is non-empty, set input value
- Context seed prepended to API payload before send, not shown in chat thread

### `components/pipeline-view.tsx` (modified)

- Batch-fetch last contact dates after pipeline items load
- Render `LastTouchChip` on each kanban card

### `components/crm-shell.tsx` (modified)

- Add `case "home": return <HomeView />` as the default case
- Change `default:` fallback from `<CommandCenter />` to `<HomeView />`

### `components/sidebar.tsx` (modified)

- Change CRM group default item order: "Home" replaces "Dashboard" as first item
- Move `{ id: "dashboard", label: "Dashboard", icon: LayoutDashboard }` into the Insights group

### `lib/crm-context.tsx` (no change)

### `app/api/dashboard/attention/route.ts` (new)

Single GET handler. Runs all five queries in parallel via `Promise.all`. Returns JSON.

---

## Sidebar Navigation After Change

**CRM group:**
- Home (new default)
- Contacts
- Pipeline
- Deal Health
- Proposals
- Prospecting
- Tasks
- Inbox

**Finance group:** unchanged

**Insights group:**
- Dashboard (moved here)
- Analytics
- Referrals

---

## What Is Not In Scope

- Auto-generated daily briefing on load (deferred — adds latency, can be added later)
- Snooze/dismiss on attention items (deferred)
- Cmd+K command palette (separate initiative)
- Saving Copilot conversations (existing behavior unchanged)
