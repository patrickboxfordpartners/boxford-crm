"use client"

import { useState, useEffect, useCallback } from "react"
import { AlertTriangle, Clock, CheckCircle, Activity, RefreshCw, DollarSign } from "lucide-react"
import type { DealHealth, DealHealthStatus } from "@/app/api/pipeline/health/route"

interface HealthSummary {
  total: number
  healthy: number
  at_risk: number
  stale: number
  no_activity: number
}

interface HealthResponse {
  deals: DealHealth[]
  summary: HealthSummary
}

const HEALTH_CONFIG: Record<DealHealthStatus, {
  label: string
  icon: React.ElementType
  rowClass: string
  badgeClass: string
  dotClass: string
}> = {
  healthy:     { label: "Healthy",     icon: CheckCircle,   rowClass: "",                       badgeClass: "bg-emerald-500/10 text-emerald-400 ring-1 ring-emerald-500/20", dotClass: "bg-emerald-500" },
  at_risk:     { label: "At Risk",     icon: Clock,         rowClass: "bg-amber-500/3",          badgeClass: "bg-amber-500/10 text-amber-400 ring-1 ring-amber-500/20",       dotClass: "bg-amber-500" },
  stale:       { label: "Stale",       icon: AlertTriangle, rowClass: "bg-red-500/3",            badgeClass: "bg-red-500/10 text-red-400 ring-1 ring-red-500/20",             dotClass: "bg-red-500" },
  no_activity: { label: "No Activity", icon: Activity,      rowClass: "bg-gray-500/3",           badgeClass: "bg-secondary text-muted-foreground ring-1 ring-border",         dotClass: "bg-gray-500" },
}

type FilterStatus = DealHealthStatus | "all"

function SummaryCard({ label, count, dotClass }: { label: string; count: number; dotClass: string }) {
  return (
    <div className="rounded-lg border border-border/50 bg-card/50 px-4 py-3 flex items-center gap-3">
      <div className={`w-2.5 h-2.5 rounded-full shrink-0 ${dotClass}`} />
      <div>
        <div className="text-xl font-bold text-foreground">{count}</div>
        <div className="text-xs text-muted-foreground">{label}</div>
      </div>
    </div>
  )
}

export function DealHealthView() {
  const [data, setData] = useState<HealthResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [filter, setFilter] = useState<FilterStatus>("all")
  const [refreshing, setRefreshing] = useState(false)

  const load = useCallback(async (showRefresh = false) => {
    if (showRefresh) setRefreshing(true)
    else setLoading(true)
    setError(null)
    try {
      const res = await fetch("/api/pipeline/health")
      if (!res.ok) throw new Error(`${res.status}`)
      const json: HealthResponse = await res.json()
      setData(json)
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load")
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  const filtered = data?.deals.filter(d => filter === "all" || d.health === filter) ?? []

  if (loading) {
    return (
      <div className="flex items-center justify-center h-[60vh]">
        <div className="text-muted-foreground text-sm">Loading deal health...</div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="flex flex-col items-center justify-center h-[60vh] gap-3 text-center px-6">
        <p className="text-sm text-foreground">Couldn&apos;t load deal health.</p>
        <p className="text-xs text-muted-foreground">
          The server returned an error{error ? ` (${error})` : ""}. This usually means the
          database is unavailable.
        </p>
        <button
          onClick={() => load()}
          className="flex items-center gap-2 px-3 py-1.5 text-xs font-medium rounded-lg bg-secondary text-secondary-foreground hover:bg-secondary/80 transition-colors"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Retry
        </button>
      </div>
    )
  }

  if (!data) return null

  const { summary } = data

  return (
    <div className="flex flex-col h-full p-6 space-y-5 max-w-6xl mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-base font-semibold text-foreground">Deal Health</h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            {summary.total} active deal{summary.total !== 1 ? "s" : ""} tracked
          </p>
        </div>
        <button
          onClick={() => load(true)}
          disabled={refreshing}
          className="flex items-center gap-2 text-xs text-muted-foreground hover:text-foreground transition-colors disabled:opacity-40"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <SummaryCard label="Healthy"     count={summary.healthy}     dotClass={HEALTH_CONFIG.healthy.dotClass} />
        <SummaryCard label="At Risk"     count={summary.at_risk}     dotClass={HEALTH_CONFIG.at_risk.dotClass} />
        <SummaryCard label="Stale"       count={summary.stale}       dotClass={HEALTH_CONFIG.stale.dotClass} />
        <SummaryCard label="No Activity" count={summary.no_activity} dotClass={HEALTH_CONFIG.no_activity.dotClass} />
      </div>

      {/* Filter tabs */}
      <div className="flex gap-1 border-b border-border/50 pb-0">
        {(["all", "at_risk", "stale", "no_activity", "healthy"] as FilterStatus[]).map(f => {
          const label = f === "all"
            ? `All (${summary.total})`
            : f === "at_risk"
            ? `At Risk (${summary.at_risk})`
            : f === "stale"
            ? `Stale (${summary.stale})`
            : f === "no_activity"
            ? `No Activity (${summary.no_activity})`
            : `Healthy (${summary.healthy})`

          return (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={`px-3 py-2 text-xs font-medium rounded-t-md transition-colors border-b-2 -mb-px ${
                filter === f
                  ? "border-violet-500 text-foreground"
                  : "border-transparent text-muted-foreground hover:text-foreground"
              }`}
            >
              {label}
            </button>
          )
        })}
      </div>

      {/* Deals table */}
      {filtered.length === 0 ? (
        <div className="flex items-center justify-center py-16 text-muted-foreground text-sm">
          No deals in this category.
        </div>
      ) : (
        <div className="overflow-auto rounded-xl border border-border/50 flex-1">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border/50 bg-secondary/40">
                <th className="px-4 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">Contact</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">Deal</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">Stage</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">Value</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">Last Touch</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">Health</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/30">
              {filtered.map(deal => {
                const cfg = HEALTH_CONFIG[deal.health]
                const Icon = cfg.icon
                return (
                  <tr key={deal.id} className={`hover:bg-secondary/20 transition-colors ${cfg.rowClass}`}>
                    <td className="px-4 py-3">
                      <span className="font-medium text-foreground">{deal.contact_name}</span>
                      <span className="ml-2 text-xs text-muted-foreground capitalize">{deal.workspace}</span>
                    </td>
                    <td className="px-4 py-3 text-foreground/80">
                      {deal.deal_name || <span className="text-muted-foreground/50 italic">Unnamed</span>}
                    </td>
                    <td className="px-4 py-3">
                      <span className="px-2 py-0.5 rounded-md text-xs bg-secondary text-muted-foreground ring-1 ring-border capitalize">
                        {deal.stage}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-foreground/80">
                      {deal.deal_value ? (
                        <span className="flex items-center gap-1">
                          <DollarSign className="h-3 w-3 text-muted-foreground" />
                          {deal.deal_value.toLocaleString()}
                        </span>
                      ) : (
                        <span className="text-muted-foreground/40">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-muted-foreground text-xs">
                      {deal.last_touch ? (
                        <span>
                          {new Date(deal.last_touch).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                          {deal.days_since_touch !== null && (
                            <span className="ml-1 text-muted-foreground/60">({deal.days_since_touch}d ago)</span>
                          )}
                        </span>
                      ) : (
                        <span className="text-muted-foreground/40">Never</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-full text-xs font-medium ${cfg.badgeClass}`}>
                        <Icon className="h-3 w-3" />
                        {cfg.label}
                      </span>
                      <p className="text-[10px] text-muted-foreground/60 mt-0.5 pl-0.5">{deal.health_reason}</p>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
