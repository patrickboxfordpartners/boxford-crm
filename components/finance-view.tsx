"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import Link from "next/link"
import {
  FileText, Receipt, ScrollText, AlertCircle, Landmark, ArrowRight,
} from "lucide-react"

interface MercuryCash {
  totalCash: number
  cashIn: number
  cashOut: number
  netFlow: number
  period: { start: string; end: string }
  accounts: Array<{ id: string; name: string; kind: string; availableBalance: number }>
  topInbound: Array<{ name: string; total: number }>
  topOutbound: Array<{ name: string; total: number }>
  recentTransactions: Array<{
    id: string; date: string; amount: number
    direction: "credit" | "debit"; counterparty: string; note: string | null; status: string
  }>
}

interface RevenueData {
  mrr: number
  arr: number
  active_subscriptions: number
  churned_mrr_90d: number
  churn_risk_count: number
  churn_risk: Array<{ name: string; product: string; mrr: number; reason: string }>
  total_customers: number
  mercury: MercuryCash | null
}

interface InvoiceSummary {
  outstanding_count: string
  overdue_count: string
  outstanding_cents: string
  overdue_cents: string
}

interface ContractSummary {
  sent: string
  draft: string
  signed: string
}

interface MoneyWork {
  /** null = attention feed unavailable (do not show as zero / all-clear) */
  viewedProposals: number | null
  unmatchedPayments: number | null
  invoice?: InvoiceSummary | null
  contract?: ContractSummary | null
  attentionOk: boolean
  invoicesOk: boolean
  contractsOk: boolean
}

function fmt(n: number) {
  return "$" + n.toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 0 })
}

function fmtCents(cents: string | number) {
  const n = typeof cents === "string" ? Number.parseInt(cents, 10) : Number(cents)
  const safe = Number.isFinite(n) ? n : 0
  return "$" + (safe / 100).toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 0 })
}

function StatCard({ label, value, color }: { label: string; value: string; color?: string }) {
  return (
    <div className="bg-card rounded-md border border-border p-4">
      <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground mb-1">{label}</div>
      <div className={`text-xl font-semibold tabular-nums ${color ?? "text-foreground"}`}>{value}</div>
    </div>
  )
}

const MONEY_LINKS = [
  { href: "/proposals", label: "Proposals", icon: FileText, hint: "Status, viewed, send" },
  { href: "/invoices", label: "Invoices", icon: Receipt, hint: "Billables and collection" },
  { href: "/contracts", label: "Contracts", icon: ScrollText, hint: "Signing status" },
  { href: "/unmatched-payments", label: "Unmatched", icon: AlertCircle, hint: "Assign Stripe payments" },
] as const

export function FinanceView() {
  const [data, setData] = useState<RevenueData | null>(null)
  const [work, setWork] = useState<MoneyWork | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  // Increments on every loadWork launch; a batch whose generation has been
  // superseded must not write state, or an older, slower retry could overwrite
  // a newer success with failed sources or stale counts (PR51 finding 2).
  const workGeneration = useRef(0)

  // Full refetch — revenue error screen and banner retry share this. Reload
  // also re-runs the aux feeds, so a failed attention/invoices/contracts
  // source can recover without leaving the money desk.
  const retry = useCallback(() => {
    setLoading(true)
    setError(null)
    setReloadKey(k => k + 1)
  }, [])

  async function loadJson(url: string): Promise<{ ok: boolean; data: any }> {
    try {
      const r = await fetch(url)
      if (!r.ok) return { ok: false, data: null }
      return { ok: true, data: await r.json() }
    } catch {
      return { ok: false, data: null }
    }
  }

  const loadWork = useCallback(async (generation: number) => {
    const [attention, invoices, contracts] = await Promise.all([
      loadJson("/api/dashboard/attention"),
      loadJson("/api/invoices"),
      loadJson("/api/contracts"),
    ])
    // Drop superseded batches: a newer retry's result must win even if this
    // batch started earlier and resolved later.
    if (workGeneration.current !== generation) return
    setWork({
      // Server-reported true totals, not capped sample lengths — the attention
      // endpoint caps its viewed-proposals sample at 20 and unmatched payments
      // at 10, so a plain length would understate the queue (#49 finding 2).
      // A null/missing total means the count query failed server-side: falling
      // back to the sample length would dress partial data up as the real
      // count, so the source shows as unavailable instead (PR51 finding 1).
      viewedProposals: attention.ok && typeof attention.data?.viewedProposalsTotal === "number"
        ? attention.data.viewedProposalsTotal
        : null,
      unmatchedPayments: attention.ok && typeof attention.data?.unmatchedPaymentsTotal === "number"
        ? attention.data.unmatchedPaymentsTotal
        : null,
      invoice: invoices.ok ? (invoices.data?.summary || null) : null,
      contract: contracts.ok ? (contracts.data?.summary || null) : null,
      attentionOk: attention.ok,
      invoicesOk: invoices.ok,
      contractsOk: contracts.ok,
    })
  }, [])

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    // Each effect run owns a fresh generation. The increment alone invalidates
    // every batch launched before it (banner retries included) — resetting the
    // counter in cleanup would recycle stale numbers instead.
    const generation = ++workGeneration.current

    Promise.all([
      loadJson("/api/ops/revenue"),
      loadWork(generation),
    ])
      .then(([revenue]) => {
        if (cancelled) return
        const rev = revenue.data
        if (!revenue.ok || rev?.error) {
          setError((rev && rev.error) || "Failed to load revenue")
          setData(null)
        } else {
          setData(rev)
          setError(null)
        }
      })
      .catch(() => {
        if (!cancelled) setError("Failed to load")
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => { cancelled = true }
  }, [loadWork, reloadKey])

  if (loading) {
    return (
      <div className="flex items-center justify-center h-[60vh]">
        <div className="text-muted-foreground text-sm">Loading money desk…</div>
      </div>
    )
  }

  if (error || !data) {
    return (
      <div className="flex flex-col items-center justify-center h-[60vh] gap-3 px-6">
        <div className="text-destructive text-sm">{error ?? "No data"}</div>
        <p className="text-xs text-muted-foreground text-center max-w-sm">
          Revenue metrics failed to load. Money routes below still open; attention counts may be incomplete if those APIs also failed.
        </p>
        <button
          onClick={retry}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-border bg-card text-xs font-medium text-foreground hover:bg-secondary"
        >
          Retry
        </button>
        <div className="flex flex-wrap gap-2 justify-center">
          {MONEY_LINKS.map(l => (
            <Link
              key={l.href}
              href={l.href}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-border bg-card text-xs font-medium text-foreground hover:bg-secondary"
            >
              <l.icon className="h-3.5 w-3.5 text-primary" />
              {l.label}
            </Link>
          ))}
        </div>
      </div>
    )
  }

  const m = data.mercury
  const overdueN = work?.invoicesOk && work.invoice
    ? (Number.parseInt(work.invoice.overdue_count, 10) || 0)
    : null
  const outstandingN = work?.invoicesOk && work.invoice
    ? (Number.parseInt(work.invoice.outstanding_count, 10) || 0)
    : null
  const contractsSent = work?.contractsOk && work.contract
    ? (Number.parseInt(work.contract.sent, 10) || 0)
    : null

  type WorkRow = {
    href: string
    label: string
    count: number | null
    meta: string
    tone: string
    unavailable?: boolean
  }

  const workItems: WorkRow[] = [
    {
      href: "/proposals",
      label: "Proposals viewed, not accepted",
      count: work?.viewedProposals ?? null,
      // The endpoint can answer while its count query fails (null total) —
      // a count of unknown size is not a zero, so the row goes unavailable
      // with its sample still reachable via Open (PR51 finding 1).
      meta: work?.viewedProposals != null
        ? "Needs attention · open full list"
        : "Count unavailable",
      tone: "text-amber-500",
      unavailable: work ? work.viewedProposals == null : true,
    },
    {
      href: "/invoices?status=overdue",
      label: "Overdue invoices",
      count: overdueN,
      meta: work?.invoicesOk && work.invoice
        ? `${fmtCents(work.invoice.overdue_cents)} overdue`
        : "Invoice summary unavailable",
      tone: "text-destructive",
      unavailable: work ? !work.invoicesOk : true,
    },
    {
      href: "/invoices",
      label: "Outstanding invoices",
      count: outstandingN,
      meta: work?.invoicesOk && work.invoice
        ? `${fmtCents(work.invoice.outstanding_cents)} open`
        : "Invoice summary unavailable",
      tone: "text-primary",
      unavailable: work ? !work.invoicesOk : true,
    },
    {
      href: "/contracts?status=sent",
      label: "Contracts awaiting signature",
      count: contractsSent,
      meta: work?.contractsOk ? "Open contracts" : "Contract summary unavailable",
      tone: "text-blue-400",
      unavailable: work ? !work.contractsOk : true,
    },
    {
      href: "/unmatched-payments",
      label: "Unmatched payments",
      count: work?.unmatchedPayments ?? null,
      meta: work?.unmatchedPayments != null
        ? "Needs attention · open full list"
        : "Count unavailable",
      tone: "text-amber-500",
      unavailable: work ? work.unmatchedPayments == null : true,
    },
  ]

  const actionable = workItems.filter(i => !i.unavailable && (i.count ?? 0) > 0)
  const unavailable = workItems.filter(i => i.unavailable)
  const allClear = actionable.length === 0 && unavailable.length === 0
  // Name which sources could not load so the desk never mistakes a failure
  // for an empty queue, and let the user retry instead of reloading the page.
  // A null count with a live endpoint is a partial failure and belongs here too.
  const failedParts = work
    ? [
        (!work.attentionOk || work.viewedProposals == null || work.unmatchedPayments == null)
          ? "proposals and unmatched payments"
          : null,
        !work.invoicesOk ? "invoices" : null,
        !work.contractsOk ? "contracts" : null,
      ].filter(Boolean)
    : []
  const anyFailed = failedParts.length > 0
  // Generation-guarded so a second click while this batch is in flight
  // invalidates it: only the newest batch may write state.
  const retryWork = () => {
    const generation = ++workGeneration.current
    loadWork(generation)
  }

  return (
    <div className="p-4 sm:p-6 space-y-6 max-w-6xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Landmark className="h-4 w-4 text-primary" />
            <h1 className="text-lg font-semibold text-foreground">Money</h1>
          </div>
          <p className="text-xs text-muted-foreground mt-0.5">
            Work queue first — proposals, invoices, contracts, unmatched — then cash and recurring revenue.
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {MONEY_LINKS.map(l => (
            <Link
              key={l.href}
              href={l.href}
              title={l.hint}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-border bg-secondary/50 text-[11px] font-medium text-foreground hover:bg-secondary"
            >
              <l.icon className="h-3 w-3 text-primary" />
              {l.label}
            </Link>
          ))}
        </div>
      </div>

      <section className="space-y-2">
        <h2 className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">Needs money attention</h2>
        {anyFailed && (
          <div className="rounded-md border border-amber-500/30 bg-amber-500/5 px-4 py-3 flex flex-wrap items-center gap-2">
            <AlertCircle className="h-3.5 w-3.5 text-amber-500 shrink-0" />
            <p className="text-xs text-foreground flex-1 min-w-[16rem]">
              Could not load {failedParts.join(" or ")} — the counts below may be incomplete.
            </p>
            <button
              onClick={retryWork}
              className="text-xs font-medium text-amber-600 hover:text-amber-500 underline underline-offset-2 shrink-0"
            >
              Retry
            </button>
          </div>
        )}
        {allClear ? (
          <div className="rounded-md border border-border bg-card px-4 py-6 text-center">
            <p className="text-sm text-muted-foreground">Nothing money-related needs attention right now.</p>
            <div className="flex flex-wrap gap-2 justify-center mt-3">
              {MONEY_LINKS.map(l => (
                <Link key={l.href} href={l.href} className="text-xs text-primary hover:underline">
                  {l.label}
                </Link>
              ))}
            </div>
          </div>
        ) : (
          <div className="rounded-md border border-border bg-card divide-y divide-border">
            {actionable.map(item => (
              <Link
                key={item.href + item.label}
                href={item.href}
                className="flex items-center gap-3 px-4 py-3 hover:bg-secondary/40 transition-colors"
              >
                <span className={`text-sm font-semibold tabular-nums w-8 ${item.tone}`}>{item.count}</span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm text-foreground">{item.label}</p>
                  <p className="text-[11px] text-muted-foreground">{item.meta}</p>
                </div>
                <ArrowRight className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
              </Link>
            ))}
            {unavailable.map(item => (
              <div
                key={"u-" + item.href + item.label}
                className="flex items-center gap-3 px-4 py-3 opacity-80"
              >
                <span className="text-sm font-semibold tabular-nums w-8 text-muted-foreground">—</span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm text-foreground">{item.label}</p>
                  <p className="text-[11px] text-muted-foreground">{item.meta}</p>
                </div>
                <button
                  onClick={retry}
                  className="text-[11px] text-primary hover:underline shrink-0"
                >
                  Retry
                </button>
                <Link href={item.href} className="text-[11px] text-primary hover:underline shrink-0">
                  Open
                </Link>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">Recurring revenue</h2>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <StatCard label="MRR" value={fmt(data.mrr)} color="text-emerald-500" />
          <StatCard label="ARR" value={fmt(data.arr)} color="text-emerald-400" />
          <StatCard label="Active subscriptions" value={String(data.active_subscriptions)} />
          <StatCard label="Churned MRR (90d)" value={fmt(data.churned_mrr_90d)} color="text-destructive" />
        </div>

        {data.churn_risk.length > 0 && (
          <div className="bg-card rounded-md border border-amber-500/25 p-4 space-y-2">
            <div className="text-[10px] font-semibold text-amber-500 uppercase tracking-wider">
              Churn risk — {data.churn_risk_count} {data.churn_risk_count === 1 ? "account" : "accounts"}
            </div>
            {data.churn_risk.slice(0, 5).map((r, i) => (
              <div key={i} className="flex items-center justify-between text-sm bg-secondary/40 rounded-md px-3 py-2 gap-2">
                <div className="min-w-0">
                  <span className="text-foreground font-medium">{r.name}</span>
                  <span className="text-muted-foreground ml-2 text-xs">{r.product}</span>
                </div>
                <div className="text-right shrink-0">
                  <span className="text-destructive font-mono text-xs tabular-nums">{fmt(r.mrr)}/mo</span>
                  <span className="text-muted-foreground ml-2 text-xs">{r.reason}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {m ? (
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">Mercury — cash</h2>
            <span className="text-[11px] text-muted-foreground tabular-nums">{m.period.start} → {m.period.end}</span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <StatCard label="Cash on hand" value={fmt(m.totalCash)} color="text-primary" />
            <StatCard label="Cash in (30d)" value={fmt(m.cashIn)} color="text-emerald-500" />
            <StatCard label="Cash out (30d)" value={fmt(m.cashOut)} color="text-destructive" />
            <StatCard
              label="Net flow (30d)"
              value={(m.netFlow >= 0 ? "+" : "") + fmt(m.netFlow)}
              color={m.netFlow >= 0 ? "text-emerald-400" : "text-destructive"}
            />
          </div>

          {m.accounts.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {m.accounts.map(a => (
                <div key={a.id} className="flex items-center gap-2 bg-secondary/50 border border-border rounded-md px-3 py-1.5 text-xs">
                  <span className="text-muted-foreground">{a.name}</span>
                  <span className="font-mono text-foreground tabular-nums">{fmt(a.availableBalance)}</span>
                </div>
              ))}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {m.topInbound.length > 0 && (
              <div className="bg-card rounded-md border border-border p-4 space-y-2">
                <div className="text-[10px] font-semibold text-emerald-600 uppercase tracking-wider">Top inbound</div>
                {m.topInbound.map((r, i) => (
                  <div key={i} className="flex items-center justify-between text-xs gap-2">
                    <span className="text-muted-foreground truncate">{r.name}</span>
                    <span className="text-emerald-400 font-mono tabular-nums shrink-0">+{fmt(r.total)}</span>
                  </div>
                ))}
              </div>
            )}
            {m.topOutbound.length > 0 && (
              <div className="bg-card rounded-md border border-border p-4 space-y-2">
                <div className="text-[10px] font-semibold text-red-600 uppercase tracking-wider">Top outbound</div>
                {m.topOutbound.map((r, i) => (
                  <div key={i} className="flex items-center justify-between text-xs gap-2">
                    <span className="text-muted-foreground truncate">{r.name}</span>
                    <span className="text-destructive font-mono tabular-nums shrink-0">-{fmt(r.total)}</span>
                  </div>
                ))}
              </div>
            )}
            <div className="bg-card rounded-md border border-border p-4 space-y-2">
              <div className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">Recent</div>
              {m.recentTransactions.slice(0, 8).map(t => (
                <div key={t.id} className="flex items-center justify-between text-xs gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-muted-foreground font-mono shrink-0 tabular-nums">
                      {new Date(t.date).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                    </span>
                    <span className="text-foreground truncate">{t.counterparty}</span>
                  </div>
                  <span className={`font-mono shrink-0 tabular-nums ${t.direction === "credit" ? "text-emerald-400" : "text-destructive"}`}>
                    {t.direction === "credit" ? "+" : "-"}{fmt(t.amount)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </section>
      ) : (
        <section className="bg-card rounded-md border border-border p-5 text-center">
          <div className="text-muted-foreground text-sm">Mercury not connected</div>
          <div className="text-xs text-muted-foreground mt-1">Cash visibility needs MERCURY_API_KEY in the environment (not set from this screen).</div>
        </section>
      )}
    </div>
  )
}
