"use client"

import { useState, useEffect, useCallback } from "react"
import { RefreshCw, ArrowRight, Clock, DollarSign, Layers } from "lucide-react"
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from "recharts"

interface FunnelStage {
  stage: string
  count: number
  total_value: number
  avg_value: number | null
  avg_age_days: number | null
  dropoff_pct?: number | null
}

interface VelocityData {
  funnel: FunnelStage[]
  ageByStage: { stage: string; avg_days_to_first_touch: number | null; avg_total_age: number | null }[]
  activity30d: { created: number; touched: number; won: number; lost: number }
  funnelByWorkspace: { workspace: string; leads: number; qualified: number; proposals: number; won: number; open_value: number }[]
}

const STAGE_COLORS: Record<string, string> = {
  lead:        "#6b7280",
  discovery:   "#8b5cf6",
  qualified:   "#3b82f6",
  proposal:    "#f59e0b",
  negotiation: "#f97316",
  "closed-won":"#10b981",
  won:         "#10b981",
  closed:      "#10b981",
}

const WS_COLORS = ["#8b5cf6", "#3b82f6", "#10b981", "#f59e0b"]

const CustomTooltip = ({ active, payload, label }: any) => {
  if (!active || !payload?.length) return null
  return (
    <div className="rounded-lg border border-border bg-card px-3 py-2 text-xs space-y-1 shadow-lg">
      <div className="text-muted-foreground capitalize">{label}</div>
      {payload.map((p: any) => (
        <div key={p.name} className="flex items-center gap-2">
          <div className="w-2 h-2 rounded-full" style={{ background: p.fill }} />
          <span className="text-foreground">{p.name}: {p.value}</span>
        </div>
      ))}
    </div>
  )
}

export function PipelineVelocityView() {
  const [data, setData] = useState<VelocityData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [refreshing, setRefreshing] = useState(false)

  const load = useCallback(async (showRefresh = false) => {
    if (showRefresh) setRefreshing(true)
    else setLoading(true)
    setError(null)
    try {
      const res = await fetch("/api/pipeline/velocity")
      if (!res.ok) throw new Error(`${res.status}`)
      setData(await res.json())
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load")
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  if (loading) return (
    <div className="flex items-center justify-center h-[60vh]">
      <div className="text-muted-foreground text-sm">Loading velocity data...</div>
    </div>
  )
  if (error) return (
    <div className="flex items-center justify-center h-[60vh]">
      <div className="text-red-400 text-sm">Error: {error}</div>
    </div>
  )
  if (!data) return null

  const { funnel, ageByStage, activity30d, funnelByWorkspace } = data
  const maxCount = Math.max(...funnel.map(s => s.count), 1)
  const ageMap: Record<string, number | null> = {}
  for (const a of ageByStage) ageMap[a.stage] = a.avg_total_age

  return (
    <div className="flex flex-col h-full overflow-y-auto p-6 space-y-8 max-w-5xl mx-auto">

      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-base font-semibold text-foreground">Pipeline Velocity</h1>
          <p className="text-xs text-muted-foreground mt-0.5">Stage funnel, drop-off rates, and time-in-stage</p>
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

      {/* 30-day activity pulse */}
      <div className="grid grid-cols-4 gap-3">
        {[
          { label: "Created",  value: activity30d.created, color: "text-blue-400" },
          { label: "Touched",  value: activity30d.touched, color: "text-violet-400" },
          { label: "Won",      value: activity30d.won,     color: "text-emerald-400" },
          { label: "Lost",     value: activity30d.lost,    color: "text-red-400" },
        ].map(s => (
          <div key={s.label} className="rounded-lg border border-border/50 bg-card/50 px-4 py-3">
            <div className="text-xs text-muted-foreground mb-1">{s.label} (30d)</div>
            <div className={`text-2xl font-bold ${s.color}`}>{s.value}</div>
          </div>
        ))}
      </div>

      {/* Funnel visualisation */}
      <div className="rounded-xl border border-border/50 bg-card/30 p-5 space-y-4">
        <div className="flex items-center gap-2 text-muted-foreground mb-2">
          <Layers className="h-4 w-4" />
          <span className="text-sm font-semibold text-foreground">Stage Funnel</span>
        </div>

        {funnel.length === 0 ? (
          <div className="text-sm text-muted-foreground py-6 text-center">No pipeline data yet</div>
        ) : (
          <div className="space-y-2">
            {funnel.map((stage, i) => {
              const barWidth = Math.round((stage.count / maxCount) * 100)
              const color = STAGE_COLORS[stage.stage] ?? "#6b7280"
              const age = ageMap[stage.stage]

              return (
                <div key={stage.stage} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-foreground capitalize w-24 truncate">{stage.stage.replace(/-/g, " ")}</span>
                      <span className="text-muted-foreground">{stage.count} deal{stage.count !== 1 ? "s" : ""}</span>
                      {age !== null && age !== undefined && (
                        <span className="flex items-center gap-1 text-muted-foreground/60">
                          <Clock className="h-2.5 w-2.5" />
                          {age}d avg
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-3">
                      {stage.total_value > 0 && (
                        <span className="text-muted-foreground flex items-center gap-0.5">
                          <DollarSign className="h-2.5 w-2.5" />{stage.total_value.toLocaleString()}
                        </span>
                      )}
                      {stage.dropoff_pct !== null && stage.dropoff_pct !== undefined && (
                        <span className={`text-[10px] font-medium ${stage.dropoff_pct > 50 ? "text-red-400" : stage.dropoff_pct > 25 ? "text-amber-400" : "text-muted-foreground"}`}>
                          {stage.dropoff_pct}% drop-off
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="h-7 rounded-md bg-border/30 overflow-hidden">
                    <div
                      className="h-full rounded-md flex items-center px-2 transition-all duration-500"
                      style={{ width: `${barWidth}%`, background: color + "cc", minWidth: stage.count > 0 ? "2rem" : 0 }}
                    >
                      {barWidth > 15 && (
                        <span className="text-[10px] font-semibold text-white/90">{stage.count}</span>
                      )}
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>

      {/* Workspace funnel breakdown */}
      {funnelByWorkspace.length > 0 && (
        <div className="rounded-xl border border-border/50 bg-card/30 p-5 space-y-4">
          <div className="text-sm font-semibold text-foreground mb-2">Funnel by Workspace</div>
          <ResponsiveContainer width="100%" height={180}>
            <BarChart
              data={funnelByWorkspace}
              barSize={18}
              barGap={3}
            >
              <XAxis dataKey="workspace" tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }} axisLine={false} tickLine={false} width={24} />
              <Tooltip content={<CustomTooltip />} cursor={{ fill: "rgba(255,255,255,0.03)" }} />
              <Bar dataKey="leads"     name="Leads"     radius={[2,2,0,0]} fill="#6b7280" />
              <Bar dataKey="qualified" name="Qualified" radius={[2,2,0,0]} fill="#3b82f6" />
              <Bar dataKey="proposals" name="Proposals" radius={[2,2,0,0]} fill="#f59e0b" />
              <Bar dataKey="won"       name="Won"       radius={[2,2,0,0]} fill="#10b981" />
            </BarChart>
          </ResponsiveContainer>

          {/* Workspace table */}
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-border/40">
                  {["Workspace", "Leads", "Qualified", "Proposals", "Won", "Open Value"].map(h => (
                    <th key={h} className="px-3 py-2 text-left text-muted-foreground font-medium uppercase tracking-wider">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {funnelByWorkspace.map((ws, i) => (
                  <tr key={ws.workspace} className="border-b border-border/20 hover:bg-secondary/20">
                    <td className="px-3 py-2">
                      <div className="flex items-center gap-2">
                        <div className="w-1.5 h-1.5 rounded-full" style={{ background: WS_COLORS[i % WS_COLORS.length] }} />
                        <span className="font-medium text-foreground">{ws.workspace}</span>
                      </div>
                    </td>
                    <td className="px-3 py-2 text-muted-foreground">{ws.leads}</td>
                    <td className="px-3 py-2 text-muted-foreground">{ws.qualified}</td>
                    <td className="px-3 py-2 text-muted-foreground">{ws.proposals}</td>
                    <td className="px-3 py-2 text-emerald-400 font-medium">{ws.won}</td>
                    <td className="px-3 py-2 text-foreground font-medium">
                      {ws.open_value > 0 ? `$${ws.open_value.toLocaleString()}` : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}
