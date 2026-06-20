# Stripe Full Sync Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Pull all payment history, subscriptions, invoices, refunds, and disputes from Stripe into the CRM database. Surface per-contact payment history and real revenue numbers on the dashboard.

**Architecture:** A new `stripe_payments` table stores every Stripe charge/refund/dispute. A `stripe_customer_id` column on `contacts` links CRM contacts to Stripe customers (matched by email). A daily cron job syncs recent activity from the Stripe API. The existing `FinancialSummaryCard` and `RevenueSummaryPanel` are updated to include real Stripe data. A new `PaymentHistory` section on the contact detail shows the chronological transaction list.

**Tech Stack:** Stripe SDK v22 (`stripe` package already installed), Next.js 16 App Router, Neon PostgreSQL, Vercel Cron.

## Global Constraints

- Stripe SDK already installed (`stripe@^22.0.2`)
- `STRIPE_SECRET_KEY` env var already set in production
- Auth on all API routes: `auth()` + 401 if null
- DB: `sql` tagged template from `@/lib/db`
- Monetary values stored as cents (INTEGER)
- Cron routes authenticated via `CRON_SECRET` bearer token (existing pattern)
- No breaking changes to existing financial summary or webhook behavior
- Match by email: Stripe customer email -> contacts.email (case-insensitive)

---

## File Structure

| File | Action | Responsibility |
|------|--------|---------------|
| `app/api/cron/stripe-sync/route.ts` | Create | Daily cron: pull charges, subscriptions, refunds, disputes from Stripe, match to contacts, write to DB |
| `app/api/contacts/[id]/payments/route.ts` | Create | GET: return payment history for a contact |
| `components/contacts-view.tsx` | Modify | Add PaymentHistory section to contact detail |
| `components/crm-dashboard.tsx` | Modify | Update RevenueSummaryPanel to include Stripe data |
| `app/api/dashboard/revenue-summary/route.ts` | Modify | Query stripe_payments for real collected/MRR numbers |
| `vercel.json` | Modify | Add stripe-sync cron |
| `boxford-schema.sql` | Modify | Add stripe_payments table + stripe_customer_id column |

---

### Task 1: Create `stripe_payments` table and add `stripe_customer_id` to contacts

**Files:**
- Modify: `boxford-schema.sql`

**Interfaces:**
- Produces: `stripe_payments` table, `contacts.stripe_customer_id` column

- [ ] **Step 1: Create the table in Neon**

Run this SQL directly (via node script since we have the connection string):

```sql
ALTER TABLE contacts ADD COLUMN IF NOT EXISTS stripe_customer_id TEXT;
CREATE INDEX IF NOT EXISTS contacts_stripe_customer_id_idx ON contacts(stripe_customer_id);

CREATE TABLE IF NOT EXISTS stripe_payments (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  stripe_id             TEXT UNIQUE NOT NULL,
  contact_id            UUID REFERENCES contacts(id) ON DELETE SET NULL,
  stripe_customer_id    TEXT,
  type                  TEXT NOT NULL CHECK (type IN ('charge', 'refund', 'dispute', 'subscription_payment')),
  status                TEXT NOT NULL,
  amount_cents          INTEGER NOT NULL,
  currency              TEXT NOT NULL DEFAULT 'usd',
  description           TEXT,
  invoice_id            TEXT,
  subscription_id       TEXT,
  metadata              JSONB DEFAULT '{}',
  stripe_created_at     TIMESTAMPTZ NOT NULL,
  synced_at             TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS stripe_payments_contact_id_idx ON stripe_payments(contact_id);
CREATE INDEX IF NOT EXISTS stripe_payments_stripe_customer_idx ON stripe_payments(stripe_customer_id);
CREATE INDEX IF NOT EXISTS stripe_payments_type_idx ON stripe_payments(type);
CREATE INDEX IF NOT EXISTS stripe_payments_created_idx ON stripe_payments(stripe_created_at DESC);

CREATE TABLE IF NOT EXISTS stripe_subscriptions (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  stripe_id             TEXT UNIQUE NOT NULL,
  contact_id            UUID REFERENCES contacts(id) ON DELETE SET NULL,
  stripe_customer_id    TEXT NOT NULL,
  status                TEXT NOT NULL,
  amount_cents          INTEGER NOT NULL,
  currency              TEXT NOT NULL DEFAULT 'usd',
  interval              TEXT NOT NULL DEFAULT 'month',
  current_period_start  TIMESTAMPTZ,
  current_period_end    TIMESTAMPTZ,
  canceled_at           TIMESTAMPTZ,
  metadata              JSONB DEFAULT '{}',
  synced_at             TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS stripe_subscriptions_contact_id_idx ON stripe_subscriptions(contact_id);
CREATE INDEX IF NOT EXISTS stripe_subscriptions_status_idx ON stripe_subscriptions(status);
```

- [ ] **Step 2: Update boxford-schema.sql with the new tables**

Add the above to the schema file after the `invoices` table section.

- [ ] **Step 3: Commit**

```bash
git add boxford-schema.sql
git commit -m "chore: add stripe_payments, stripe_subscriptions tables and contacts.stripe_customer_id"
```

---

### Task 2: Build the Stripe sync cron job

**Files:**
- Create: `app/api/cron/stripe-sync/route.ts`
- Modify: `vercel.json` (add cron entry)

**Interfaces:**
- Consumes: `STRIPE_SECRET_KEY`, `CRON_SECRET` env vars, `stripe_payments` and `stripe_subscriptions` tables, `contacts.stripe_customer_id`
- Produces: Populated `stripe_payments` and `stripe_subscriptions` tables, matched `contact_id` on each row

The cron should:
1. Verify `CRON_SECRET` bearer token
2. Fetch all Stripe customers, match to contacts by email, store `stripe_customer_id`
3. Fetch charges from last 7 days (or all if first run — check if table is empty)
4. Fetch refunds from last 7 days
5. Fetch active subscriptions
6. Upsert all into the DB with `ON CONFLICT (stripe_id) DO UPDATE`
7. Return summary of what was synced

- [ ] **Step 1: Create the sync route**

```typescript
import { NextRequest, NextResponse } from 'next/server'
import { sql } from '@/lib/db'
import Stripe from 'stripe'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, {
  apiVersion: '2026-03-25.dahlia',
})

export async function GET(request: NextRequest) {
  const authHeader = request.headers.get('authorization')
  const cronSecret = process.env.CRON_SECRET
  if (cronSecret && authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const stats = { customers_matched: 0, charges: 0, refunds: 0, subscriptions: 0 }

  // 1. Sync customers → match to contacts by email
  const customers: Stripe.Customer[] = []
  for await (const customer of stripe.customers.list({ limit: 100 })) {
    if (customer.email) customers.push(customer)
  }

  for (const customer of customers) {
    const matched = await sql`
      UPDATE contacts SET stripe_customer_id = ${customer.id}, updated_at = NOW()
      WHERE LOWER(email) = LOWER(${customer.email!}) AND stripe_customer_id IS NULL
      RETURNING id
    `
    if (matched.length > 0) stats.customers_matched++
  }

  // 2. Determine sync window — if table is empty, pull all; otherwise last 7 days
  const existing = await sql`SELECT COUNT(*) as c FROM stripe_payments`
  const isFirstRun = Number(existing[0].c) === 0
  const since = isFirstRun ? undefined : Math.floor((Date.now() - 7 * 86400 * 1000) / 1000)

  // 3. Sync charges
  const chargeParams: Stripe.ChargeListParams = { limit: 100 }
  if (since) chargeParams.created = { gte: since }

  for await (const charge of stripe.charges.list(chargeParams)) {
    const contactRow = charge.customer
      ? await sql`SELECT id FROM contacts WHERE stripe_customer_id = ${charge.customer as string} LIMIT 1`
      : []
    const contactId = contactRow.length > 0 ? contactRow[0].id : null

    await sql`
      INSERT INTO stripe_payments (stripe_id, contact_id, stripe_customer_id, type, status, amount_cents, currency, description, invoice_id, metadata, stripe_created_at)
      VALUES (
        ${charge.id},
        ${contactId},
        ${(charge.customer as string) ?? null},
        'charge',
        ${charge.status},
        ${charge.amount},
        ${charge.currency},
        ${charge.description ?? null},
        ${(charge.invoice as string) ?? null},
        ${JSON.stringify(charge.metadata ?? {})},
        ${new Date(charge.created * 1000).toISOString()}
      )
      ON CONFLICT (stripe_id) DO UPDATE SET
        status = EXCLUDED.status,
        contact_id = COALESCE(EXCLUDED.contact_id, stripe_payments.contact_id),
        synced_at = NOW()
    `
    stats.charges++
  }

  // 4. Sync refunds
  const refundParams: Stripe.RefundListParams = { limit: 100 }
  if (since) refundParams.created = { gte: since }

  for await (const refund of stripe.refunds.list(refundParams)) {
    const chargeId = typeof refund.charge === 'string' ? refund.charge : refund.charge?.id
    const chargeRow = chargeId
      ? await sql`SELECT contact_id, stripe_customer_id FROM stripe_payments WHERE stripe_id = ${chargeId} LIMIT 1`
      : []
    const contactId = chargeRow.length > 0 ? chargeRow[0].contact_id : null
    const customerId = chargeRow.length > 0 ? chargeRow[0].stripe_customer_id : null

    await sql`
      INSERT INTO stripe_payments (stripe_id, contact_id, stripe_customer_id, type, status, amount_cents, currency, description, metadata, stripe_created_at)
      VALUES (
        ${refund.id},
        ${contactId},
        ${customerId},
        'refund',
        ${refund.status ?? 'succeeded'},
        ${-(refund.amount)},
        ${refund.currency},
        ${refund.reason ?? 'Refund'},
        ${JSON.stringify(refund.metadata ?? {})},
        ${new Date(refund.created * 1000).toISOString()}
      )
      ON CONFLICT (stripe_id) DO UPDATE SET
        status = EXCLUDED.status,
        synced_at = NOW()
    `
    stats.refunds++
  }

  // 5. Sync subscriptions
  for await (const sub of stripe.subscriptions.list({ limit: 100, status: 'all' })) {
    const customerId = typeof sub.customer === 'string' ? sub.customer : sub.customer.id
    const contactRow = await sql`SELECT id FROM contacts WHERE stripe_customer_id = ${customerId} LIMIT 1`
    const contactId = contactRow.length > 0 ? contactRow[0].id : null

    const item = sub.items.data[0]
    const amountCents = item?.price?.unit_amount ?? 0

    await sql`
      INSERT INTO stripe_subscriptions (stripe_id, contact_id, stripe_customer_id, status, amount_cents, currency, interval, current_period_start, current_period_end, canceled_at, metadata)
      VALUES (
        ${sub.id},
        ${contactId},
        ${customerId},
        ${sub.status},
        ${amountCents},
        ${sub.currency},
        ${item?.price?.recurring?.interval ?? 'month'},
        ${new Date(sub.current_period_start * 1000).toISOString()},
        ${new Date(sub.current_period_end * 1000).toISOString()},
        ${sub.canceled_at ? new Date(sub.canceled_at * 1000).toISOString() : null},
        ${JSON.stringify(sub.metadata ?? {})}
      )
      ON CONFLICT (stripe_id) DO UPDATE SET
        status = EXCLUDED.status,
        amount_cents = EXCLUDED.amount_cents,
        current_period_start = EXCLUDED.current_period_start,
        current_period_end = EXCLUDED.current_period_end,
        canceled_at = EXCLUDED.canceled_at,
        contact_id = COALESCE(EXCLUDED.contact_id, stripe_subscriptions.contact_id),
        synced_at = NOW()
    `
    stats.subscriptions++
  }

  return NextResponse.json({ ok: true, stats })
}
```

- [ ] **Step 2: Add cron to vercel.json**

Add to the crons array:
```json
{
  "path": "/api/cron/stripe-sync",
  "schedule": "0 6 * * *"
}
```

- [ ] **Step 3: Commit**

```bash
git add app/api/cron/stripe-sync/route.ts vercel.json
git commit -m "feat: add daily Stripe sync cron — charges, refunds, subscriptions"
```

---

### Task 3: Payment history API route + contact detail UI

**Files:**
- Create: `app/api/contacts/[id]/payments/route.ts`
- Modify: `components/contacts-view.tsx`

**Interfaces:**
- Consumes: `stripe_payments` table, `stripe_subscriptions` table
- Produces: `GET /api/contacts/[id]/payments` → `{ payments: StripePayment[], subscriptions: StripeSubscription[] }`

The API route returns all stripe_payments and stripe_subscriptions for a contact.

The UI adds a `PaymentHistory` collapsible section in the contact detail panel (between FinancialSummaryCard and DocumentsSection) showing:
- Active subscriptions at the top (green badge, amount/mo)
- Chronological list of charges/refunds with date, amount, status, description

- [ ] **Step 1: Create the payments API route**

- [ ] **Step 2: Add PaymentHistory component to contacts-view.tsx**

- [ ] **Step 3: Verify TypeScript and commit**

---

### Task 4: Update revenue dashboard with real Stripe data

**Files:**
- Modify: `app/api/dashboard/revenue-summary/route.ts`

**Interfaces:**
- Consumes: `stripe_payments` table (for real collected amounts), `stripe_subscriptions` table (for real MRR)

Update the revenue summary API to:
- `total_collected_cents`: sum of `amount_cents` from `stripe_payments` where `type = 'charge'` and `status = 'succeeded'`
- `monthly_retainer_cents`: sum of `amount_cents` from `stripe_subscriptions` where `status = 'active'`
- Keep existing proposal-based pipeline value calculation
- Add `last_synced_at` to the response (latest `synced_at` from stripe_payments)

- [ ] **Step 1: Update the route**
- [ ] **Step 2: Update RevenueSummaryPanel to show last synced timestamp**
- [ ] **Step 3: Commit**

---

## Self-Review

**Spec coverage:**
- ✅ Full charge history synced
- ✅ Refunds synced (negative amounts)
- ✅ Subscriptions synced with status
- ✅ Customer → contact matching by email
- ✅ Daily cron at 6 AM
- ✅ First-run pulls all history; subsequent runs pull last 7 days
- ✅ Per-contact payment history in UI
- ✅ Real revenue numbers on dashboard
- ✅ Upsert logic prevents duplicates

**Not included (future):**
- Disputes (Stripe disputes API is different — can add later)
- Real-time webhook expansion (charges already come through checkout.session.completed — this sync catches anything outside that flow)
