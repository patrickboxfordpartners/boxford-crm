"use client"

import { useEffect, useState } from "react"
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
  viewedProposals: number
  unmatchedPayments: number
  invoice?: InvoiceSummary | null
  contract?: ContractSummary | null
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

  useEffect(() => {
    let cancelled = false
    setLoading(true)

    Promise.all([
      fetch("/api/ops/revenue").then(r => r.json()),
      fetch("/api/dashboard/attention").then(r => (r.ok ? r.json() : null)).catch(() => null),
      fetch("/api/invoices").then(r => (r.ok ? r.json() : null)).catch(() => null),
      fetch("/api/contracts").then(r => (r.ok ? r.json() : null)).catch(() => null),
    ])
      .then(([revenue, attention, invoices, contracts]) => {
        if (cancelled) return
        if (revenue?.error) {
          setError(revenue.error)
          setData(null)
        } else {
          setData(revenue)
          setError(null)
        }
        setWork({
          viewedProposals: Array.isArray(attention?.viewedProposals) ? attention.viewedProposals.length : 0,
          unmatchedPayments: Array.isArray(attention?.unmatchedPayments) ? attention.unmatchedPayments.length : 0,
          invoice: invoices?.summary || null,
          contract: contracts?.summary || null,
        })
      })
      .catch(() => {
        if (!cancelled) setError("Failed to load")
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => { cancelled = true }
  }, [])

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
          Revenue metrics failed to load. Proposals, invoices, contracts, and unmatched payments are still available below.
        </p>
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
  const overdueN = work?.invoice ? parseInt(work.invoice.overdue_count, 10) || 0 : 0
  const outstandingN = work?.invoice ? parseInt(work.invoice.outstanding_count, 10) || 0 : 0
  const contractsSent = work?.contract ? parseInt(work.contract.sent, 10) || 0 : 0
  const workItems = [
    {
      href: "/proposals",
      label: "Proposals viewed, not accepted",
      count: work?.viewedProposals ?? 0,
      meta: "Open proposals list",
      tone: "text-amber-500",
    },
    {
      href: "/invoices?status=overdue",
      label: "Overdue invoices",
      count: overdueN,
      meta: work?.invoice ? `${fmtCents(work.invoice.overdue_cents)} overdue` : "Open invoices",
      tone: "text-destructive",
    },
    {
      href: "/invoices",
      label: "Outstanding invoices",
      count: outstandingN,
      meta: work?.invoice ? `${fmtCents(work.invoice.outstanding_cents)} open` : "Open invoices",
      tone: "text-primary",
    },
    {
      href: "/contracts?status=sent",
      label: "Contracts awaiting signature",
      count: contractsSent,
      meta: "Open contracts",
      tone: "text-blue-400",
    },
    {
      href: "/unmatched-payments",
      label: "Unmatched payments",
      count: work?.unmatchedPayments ?? 0,
      meta: "Assign to a contact",
      tone: "text-amber-500",
    },
  ].filter(i => i.count > 0)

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
        {workItems.length === 0 ? (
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
            {workItems.map(item => (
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
