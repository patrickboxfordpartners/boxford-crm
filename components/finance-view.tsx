"use client"

import { useState, useEffect } from "react"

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

function fmt(n: number) {
  return "$" + n.toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 0 })
}

function StatCard({ label, value, color }: { label: string; value: string; color?: string }) {
  return (
    <div className="bg-card rounded-xl border border-border p-5">
      <div className="text-xs text-muted-foreground mb-1.5">{label}</div>
      <div className={`text-2xl font-bold ${color ?? "text-foreground"}`}>{value}</div>
    </div>
  )
}

export function FinanceView() {
  const [data, setData] = useState<RevenueData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    fetch("/api/ops/revenue")
      .then(r => r.json())
      .then(d => {
        if (d.error) setError(d.error)
        else setData(d)
      })
      .catch(() => setError("Failed to load"))
      .finally(() => setLoading(false))
  }, [])

  if (loading) {
    return (
      <div className="flex items-center justify-center h-[60vh]">
        <div className="text-muted-foreground text-sm">Loading financial data...</div>
      </div>
    )
  }

  if (error || !data) {
    return (
      <div className="flex items-center justify-center h-[60vh]">
        <div className="text-destructive text-sm">{error ?? "No data"}</div>
      </div>
    )
  }

  const m = data.mercury

  return (
    <div className="p-6 space-y-8 max-w-6xl mx-auto">
      <div>
        <h1 className="text-xl font-semibold text-foreground">Finance</h1>
        <p className="text-sm text-muted-foreground mt-0.5">Stripe subscriptions + Mercury banking</p>
      </div>

      {/* Stripe MRR */}
      <section className="space-y-3">
        <h2 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Recurring Revenue</h2>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <StatCard label="MRR" value={fmt(data.mrr)} color="text-emerald-500" />
          <StatCard label="ARR" value={fmt(data.arr)} color="text-emerald-400" />
          <StatCard label="Active Subscriptions" value={String(data.active_subscriptions)} />
          <StatCard label="Churned MRR (90d)" value={fmt(data.churned_mrr_90d)} color="text-destructive" />
        </div>

        {data.churn_risk.length > 0 && (
          <div className="bg-card rounded-xl border border-amber-500/20 p-4 space-y-2">
            <div className="text-xs font-semibold text-amber-500 uppercase tracking-wider">
              Churn Risk — {data.churn_risk_count} {data.churn_risk_count === 1 ? "account" : "accounts"}
            </div>
            {data.churn_risk.slice(0, 5).map((r, i) => (
              <div key={i} className="flex items-center justify-between text-sm bg-secondary/40 rounded-lg px-3 py-2">
                <div>
                  <span className="text-foreground font-medium">{r.name}</span>
                  <span className="text-muted-foreground ml-2 text-xs">{r.product}</span>
                </div>
                <div className="text-right">
                  <span className="text-destructive font-mono text-xs">{fmt(r.mrr)}/mo</span>
                  <span className="text-muted-foreground ml-2 text-xs">{r.reason}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Mercury */}
      {m ? (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Mercury — Cash</h2>
            <span className="text-xs text-muted-foreground">{m.period.start} → {m.period.end}</span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <StatCard label="Cash on Hand" value={fmt(m.totalCash)} color="text-blue-400" />
            <StatCard label="Cash In (30d)" value={fmt(m.cashIn)} color="text-emerald-500" />
            <StatCard label="Cash Out (30d)" value={fmt(m.cashOut)} color="text-destructive" />
            <StatCard
              label="Net Flow (30d)"
              value={(m.netFlow >= 0 ? "+" : "") + fmt(m.netFlow)}
              color={m.netFlow >= 0 ? "text-emerald-400" : "text-destructive"}
            />
          </div>

          {/* Account balances */}
          {m.accounts.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {m.accounts.map(a => (
                <div key={a.id} className="flex items-center gap-2 bg-secondary/50 border border-border rounded-lg px-3 py-1.5 text-xs">
                  <span className="text-muted-foreground">{a.name}</span>
                  <span className="text-muted-foreground">·</span>
                  <span className="font-mono text-foreground">{fmt(a.availableBalance)}</span>
                </div>
              ))}
            </div>
          )}

          {/* Counterparties + transactions */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {/* Top inbound */}
            {m.topInbound.length > 0 && (
              <div className="bg-card rounded-xl border border-border p-4 space-y-2">
                <div className="text-xs font-semibold text-emerald-600 uppercase tracking-wider">Top Inbound</div>
                {m.topInbound.map((r, i) => (
                  <div key={i} className="flex items-center justify-between text-xs">
                    <span className="text-muted-foreground truncate max-w-[140px]">{r.name}</span>
                    <span className="text-emerald-400 font-mono ml-2">+{fmt(r.total)}</span>
                  </div>
                ))}
              </div>
            )}

            {/* Top outbound */}
            {m.topOutbound.length > 0 && (
              <div className="bg-card rounded-xl border border-border p-4 space-y-2">
                <div className="text-xs font-semibold text-red-600 uppercase tracking-wider">Top Outbound</div>
                {m.topOutbound.map((r, i) => (
                  <div key={i} className="flex items-center justify-between text-xs">
                    <span className="text-muted-foreground truncate max-w-[140px]">{r.name}</span>
                    <span className="text-destructive font-mono ml-2">-{fmt(r.total)}</span>
                  </div>
                ))}
              </div>
            )}

            {/* Recent transactions */}
            <div className="bg-card rounded-xl border border-border p-4 space-y-2 sm:col-span-1">
              <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Recent</div>
              {m.recentTransactions.slice(0, 8).map(t => (
                <div key={t.id} className="flex items-center justify-between text-xs gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-muted-foreground font-mono shrink-0">
                      {new Date(t.date).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                    </span>
                    <span className="text-foreground truncate">{t.counterparty}</span>
                  </div>
                  <span className={`font-mono shrink-0 ${t.direction === "credit" ? "text-emerald-400" : "text-destructive"}`}>
                    {t.direction === "credit" ? "+" : "-"}{fmt(t.amount)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </section>
      ) : (
        <section className="bg-card rounded-xl border border-border p-6 text-center">
          <div className="text-muted-foreground text-sm">Mercury not connected</div>
          <div className="text-xs text-muted-foreground mt-1">Add MERCURY_API_KEY to enable cash visibility</div>
        </section>
      )}
    </div>
  )
}
