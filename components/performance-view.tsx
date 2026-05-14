"use client"

import { useState, useEffect, useCallback } from "react"
import { RefreshCw, Trophy, Activity, TrendingUp, CheckSquare, AlertTriangle, Zap } from "lucide-react"
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell, PieChart, Pie } from "recharts"

interface PerformanceData {
  stageBreakdown: any[]
  activityMix: { type: string; count: number; unique_contacts: number; pct: number }[]
  velocityByWorkspace: {
    workspace: string; total_deals: number; won: number; lost: number
    avg_won_value: number | null; avg_days_to_touch: number | null
    open_pipeline_value: number; win_rate: number
  }[]
  taskCompletion: { total: number; done: number; overdue: number; upcoming: number; completionRate: number }
  recentWins: { deal_name: string | null; deal_value: number | null; workspace: string; contact_name: string; gravitas_score: string | null; source: string | null; activity_count: number }[]
  stalledDeals: { workspace: string; stage: string; count: number; avg_days_stalled: number }[]
}

const ACTIVITY_COLORS: Record<string, string> = {
  meeting: "#8b5cf6",
  email:   "#3b82f6",
  call:    "#10b981",
  note:    "#f59e0b",
  system:  "#6b7280",
}

const WS_COLORS = ["#8b5cf6", "#3b82f6", "#10b981", "#f59e0b"]

const CustomTooltip = ({ active, payload, label }: any) => {
  if (!active || !payload?.length) return null
  return (
    <div className="rounded-lg border border-border bg-card px-3 py-2 text-xs space-y-1 shadow-lg">
      <div className="text-muted-foreground">{label}</div>
      {payload.map((p: any) => (
        <div key={p.name} className="flex items-center gap-2">
          <div className="w-2 h-2 rounded-full" style={{ background: p.fill ?? p.color }} />
          <span className="text-foreground">{p.name}: {typeof p.value === "number" && p.name?.toLowerCase().includes("value") ? `$${p.value.toLocaleString()}` : p.value}</span>
        </div>
      ))}
    </div>
  )
}

function SectionHeader({ icon: Icon, title, sub }: { icon: React.ElementType; title: string; sub?: string }) {
  return (
    <div className="flex items-center gap-2 mb-4">
      <Icon className="h-4 w-4 text-muted-foreground" />
      <div>
        <h2 className="text-sm font-semibold text-foreground">{title}</h2>
        {sub && <p className="text-xs text-muted-foreground">{sub}</p>}
      </div>
    </div>
  )
}

export function PerformanceView() {
  const [data, setData] = useState<PerformanceData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [refreshing, setRefreshing] = useState(false)

  const load = useCallback(async (showRefresh = false) => {
    if (showRefresh) setRefreshing(true)
    else setLoading(true)
    setError(null)
    try {
      const res = await fetch("/api/performance")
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
      <div className="text-muted-foreground text-sm">Loading performance data...</div>
    </div>
  )
  if (error) return (
    <div className="flex items-center justify-center h-[60vh]">
      <div className="text-red-400 text-sm">Error: {error}</div>
    </div>
  )
  if (!data) return null

  const { velocityByWorkspace, activityMix, taskCompletion, recentWins, stalledDeals } = data

  const totalOpenPipeline = velocityByWorkspace.reduce((s, w) => s + w.open_pipeline_value, 0)

  return (
    <div className="flex flex-col h-full overflow-y-auto p-6 space-y-8 max-w-6xl mx-auto">

      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-base font-semibold text-foreground">Performance</h1>
          <p className="text-xs text-muted-foreground mt-0.5">Pipeline velocity, activity patterns, and coaching signals</p>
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

      {/* Top stat row */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="rounded-lg border border-border/50 bg-card/50 p-4">
          <div className="text-xs text-muted-foreground mb-1">Open Pipeline</div>
          <div className="text-2xl font-bold text-foreground">${totalOpenPipeline.toLocaleString()}</div>
          <div className="text-xs text-muted-foreground mt-0.5">across all workspaces</div>
        </div>
        <div className="rounded-lg border border-border/50 bg-card/50 p-4">
          <div className="text-xs text-muted-foreground mb-1">Total Deals</div>
          <div className="text-2xl font-bold text-foreground">{velocityByWorkspace.reduce((s, w) => s + w.total_deals, 0)}</div>
          <div className="text-xs text-muted-foreground mt-0.5">{velocityByWorkspace.reduce((s, w) => s + w.won, 0)} closed won</div>
        </div>
        <div className="rounded-lg border border-border/50 bg-card/50 p-4">
          <div className="text-xs text-muted-foreground mb-1">Task Completion</div>
          <div className={`text-2xl font-bold ${taskCompletion.completionRate >= 70 ? "text-emerald-400" : taskCompletion.completionRate >= 40 ? "text-amber-400" : "text-red-400"}`}>
            {taskCompletion.completionRate}%
          </div>
          <div className="text-xs text-muted-foreground mt-0.5">{taskCompletion.overdue} overdue</div>
        </div>
        <div className="rounded-lg border border-border/50 bg-card/50 p-4">
          <div className="text-xs text-muted-foreground mb-1">Stalled Deals</div>
          <div className={`text-2xl font-bold ${stalledDeals.length === 0 ? "text-emerald-400" : stalledDeals.reduce((s, d) => s + d.count, 0) > 3 ? "text-red-400" : "text-amber-400"}`}>
            {stalledDeals.reduce((s, d) => s + d.count, 0)}
          </div>
          <div className="text-xs text-muted-foreground mt-0.5">no touch in 14+ days</div>
        </div>
      </div>

      {/* Workspace velocity */}
      <div className="rounded-xl border border-border/50 bg-card/30 p-5">
        <SectionHeader icon={TrendingUp} title="Workspace Velocity" sub="Pipeline health by workspace" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {velocityByWorkspace.map((ws, i) => (
            <div key={ws.workspace} className="rounded-lg border border-border/50 bg-secondary/30 p-4 space-y-3">
              <div className="flex items-center gap-2">
                <div className="w-2 h-2 rounded-full" style={{ background: WS_COLORS[i % WS_COLORS.length] }} />
                <span className="text-sm font-medium text-foreground">{ws.workspace}</span>
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div>
                  <div className="text-muted-foreground">Deals</div>
                  <div className="font-semibold text-foreground">{ws.total_deals}</div>
                </div>
                <div>
                  <div className="text-muted-foreground">Win Rate</div>
                  <div className={`font-semibold ${ws.win_rate >= 30 ? "text-emerald-400" : ws.win_rate > 0 ? "text-amber-400" : "text-muted-foreground"}`}>
                    {ws.win_rate}%
                  </div>
                </div>
                <div>
                  <div className="text-muted-foreground">Open Pipeline</div>
                  <div className="font-semibold text-foreground">
                    {ws.open_pipeline_value > 0 ? `$${ws.open_pipeline_value.toLocaleString()}` : "—"}
                  </div>
                </div>
                <div>
                  <div className="text-muted-foreground">Avg Won Value</div>
                  <div className="font-semibold text-foreground">
                    {ws.avg_won_value ? `$${ws.avg_won_value.toLocaleString()}` : "—"}
                  </div>
                </div>
              </div>
              {/* Mini win/total bar */}
              <div className="h-1.5 rounded-full bg-border/50 overflow-hidden">
                <div
                  className="h-full rounded-full transition-all"
                  style={{ width: `${ws.win_rate}%`, background: WS_COLORS[i % WS_COLORS.length] }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Activity mix + task completion */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">

        {/* Activity mix */}
        <div className="rounded-xl border border-border/50 bg-card/30 p-5">
          <SectionHeader icon={Activity} title="Activity Mix" sub="Last 60 days" />
          {activityMix.length === 0 ? (
            <div className="text-sm text-muted-foreground py-6 text-center">No activities logged yet</div>
          ) : (
            <div className="space-y-3">
              {activityMix.map(a => (
                <div key={a.type} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="capitalize text-foreground font-medium">{a.type}</span>
                    <span className="text-muted-foreground">{a.count} ({a.pct}%)</span>
                  </div>
                  <div className="h-2 rounded-full bg-border/40 overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{ width: `${a.pct}%`, background: ACTIVITY_COLORS[a.type] ?? "#6b7280" }}
                    />
                  </div>
                  <div className="text-[10px] text-muted-foreground">{a.unique_contacts} unique contacts</div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Task health */}
        <div className="rounded-xl border border-border/50 bg-card/30 p-5">
          <SectionHeader icon={CheckSquare} title="Task Health" sub="Completion and overdue" />
          <div className="flex items-center gap-6">
            {/* Donut */}
            <div className="relative w-24 h-24 shrink-0">
              <PieChart width={96} height={96}>
                <Pie
                  data={[
                    { name: "Done",     value: taskCompletion.done,     fill: "#10b981" },
                    { name: "Overdue",  value: taskCompletion.overdue,  fill: "#ef4444" },
                    { name: "Upcoming", value: taskCompletion.upcoming, fill: "#6b7280" },
                  ]}
                  cx={42} cy={42} innerRadius={28} outerRadius={42}
                  dataKey="value" strokeWidth={0}
                />
              </PieChart>
              <div className="absolute inset-0 flex items-center justify-center">
                <span className="text-sm font-bold text-foreground">{taskCompletion.completionRate}%</span>
              </div>
            </div>
            <div className="space-y-2 text-xs">
              <div className="flex items-center gap-2">
                <div className="w-2 h-2 rounded-full bg-emerald-500" />
                <span className="text-muted-foreground">Done</span>
                <span className="ml-auto font-medium text-foreground">{taskCompletion.done}</span>
              </div>
              <div className="flex items-center gap-2">
                <div className="w-2 h-2 rounded-full bg-red-500" />
                <span className="text-muted-foreground">Overdue</span>
                <span className="ml-auto font-medium text-red-400">{taskCompletion.overdue}</span>
              </div>
              <div className="flex items-center gap-2">
                <div className="w-2 h-2 rounded-full bg-gray-500" />
                <span className="text-muted-foreground">Upcoming</span>
                <span className="ml-auto font-medium text-foreground">{taskCompletion.upcoming}</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Clone the playbook — recent wins */}
      {recentWins.length > 0 && (
        <div className="rounded-xl border border-border/50 bg-card/30 p-5">
          <SectionHeader icon={Trophy} title="Clone the Playbook" sub="What recent wins look like — use these patterns" />
          <div className="space-y-2">
            {recentWins.map((win, i) => (
              <div key={i} className="flex items-center justify-between rounded-lg border border-border/40 bg-secondary/20 px-4 py-3 text-sm">
                <div className="flex items-center gap-3">
                  <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                  <div>
                    <span className="font-medium text-foreground">{win.contact_name}</span>
                    {win.deal_name && <span className="text-muted-foreground ml-2 text-xs">— {win.deal_name}</span>}
                  </div>
                </div>
                <div className="flex items-center gap-4 text-xs">
                  <span className="text-muted-foreground">{win.workspace}</span>
                  {win.source && <span className="text-muted-foreground capitalize">via {win.source}</span>}
                  <span className="text-muted-foreground">{win.activity_count} activities</span>
                  {win.deal_value && (
                    <span className="font-semibold text-emerald-400">${win.deal_value.toLocaleString()}</span>
                  )}
                </div>
              </div>
            ))}
          </div>
          {recentWins.length > 0 && (
            <p className="text-xs text-muted-foreground mt-3">
              Avg activities on won deals: {Math.round(recentWins.reduce((s, w) => s + w.activity_count, 0) / recentWins.length)}.
              Most common source: {
                (() => {
                  const sources = recentWins.map(w => w.source).filter(Boolean)
                  if (!sources.length) return "unknown"
                  const freq = sources.reduce((acc: Record<string, number>, s) => { acc[s!] = (acc[s!] ?? 0) + 1; return acc }, {})
                  return Object.entries(freq).sort((a, b) => b[1] - a[1])[0][0]
                })()
              }.
            </p>
          )}
        </div>
      )}

      {/* Stalled deals */}
      {stalledDeals.length > 0 && (
        <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-5">
          <SectionHeader icon={AlertTriangle} title="Stalled Deals" sub="No activity in 14+ days — needs attention" />
          <div className="space-y-2">
            {stalledDeals.map((d, i) => (
              <div key={i} className="flex items-center justify-between rounded-lg border border-border/40 bg-secondary/20 px-4 py-3 text-sm">
                <div className="flex items-center gap-3">
                  <div className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" />
                  <span className="font-medium text-foreground capitalize">{d.stage}</span>
                  <span className="text-muted-foreground text-xs">{d.workspace}</span>
                </div>
                <div className="flex items-center gap-4 text-xs">
                  <span className="text-muted-foreground">{d.count} deal{d.count !== 1 ? "s" : ""}</span>
                  <span className="text-amber-400 font-medium">{d.avg_days_stalled}d avg stalled</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

    </div>
  )
}
