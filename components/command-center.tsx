"use client"

import { useState, useEffect, useCallback } from "react"
import { useCRM } from "@/lib/crm-context"
import {
  AlertTriangle, CheckCircle, Clock, Activity, Send,
  TrendingUp, Sparkles, RefreshCw, ChevronRight,
  DollarSign, Layers, ShieldAlert, Zap,
} from "lucide-react"

// ── Types ──────────────────────────────────────────────────────────────────

interface DealHealthSummary {
  total: number
  at_risk: number
  stale: number
  no_activity: number
  healthy: number
}

interface DeliverabilityHealth {
  score: number
  status: "excellent" | "good" | "warning" | "critical"
  last30: { sent: number; bounceRate: number; openRate: number; spamComplaints: number }
}

interface PerformanceSummary {
  velocityByWorkspace: { workspace: string; open_pipeline_value: number; win_rate: number; total_deals: number }[]
  taskCompletion: { completionRate: number; overdue: number; total: number }
  stalledDeals: { count: number; avg_days_stalled: number }[]
}

interface FunnelSummary {
  activity30d: { created: number; touched: number; won: number; lost: number }
  funnel: { stage: string; count: number }[]
}

// ── Mini score ring ────────────────────────────────────────────────────────

function ScoreRing({ score, size = 56, strokeWidth = 6, color }: {
  score: number; size?: number; strokeWidth?: number; color: string
}) {
  const r = (size - strokeWidth * 2) / 2
  const circ = 2 * Math.PI * r
  const dash = (score / 100) * circ
  return (
    <div className="relative flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="currentColor"
          strokeWidth={strokeWidth} className="text-border/40" />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none"
          strokeWidth={strokeWidth} strokeDasharray={`${dash} ${circ}`}
          strokeLinecap="round" stroke={color} />
      </svg>
      <div className="absolute flex flex-col items-center">
        <span className="text-xs font-bold text-foreground leading-none">{score}</span>
      </div>
    </div>
  )
}

// ── Section card ───────────────────────────────────────────────────────────

function SectionCard({
  title, icon: Icon, accentColor, loading, error, children, onNavigate, page,
}: {
  title: string
  icon: React.ElementType
  accentColor: string
  loading: boolean
  error: string | null
  children: React.ReactNode
  onNavigate: (page: string) => void
  page: string
}) {
  return (
    <div className="rounded-xl border border-border/50 bg-card/40 flex flex-col overflow-hidden">
      <div className="flex items-center justify-between px-4 py-3 border-b border-border/30">
        <div className="flex items-center gap-2">
          <Icon className="h-3.5 w-3.5" style={{ color: accentColor }} />
          <span className="text-xs font-semibold text-foreground uppercase tracking-wider">{title}</span>
        </div>
        <button
          onClick={() => onNavigate(page)}
          className="flex items-center gap-1 text-[10px] text-muted-foreground hover:text-foreground transition-colors"
        >
          View all <ChevronRight className="h-3 w-3" />
        </button>
      </div>
      <div className="flex-1 p-4">
        {loading ? (
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <RefreshCw className="h-3 w-3 animate-spin" /> Loading...
          </div>
        ) : error ? (
          <div className="text-xs text-red-400">{error}</div>
        ) : (
          children
        )}
      </div>
    </div>
  )
}

// ── Stat pill ──────────────────────────────────────────────────────────────

function StatPill({ label, value, color }: { label: string; value: string | number; color?: string }) {
  return (
    <div className="flex items-center justify-between py-1">
      <span className="text-xs text-muted-foreground">{label}</span>
      <span className="text-xs font-semibold" style={{ color: color || "inherit" }}
        className={`text-xs font-semibold ${color ? "" : "text-foreground"}`}>
        {value}
      </span>
    </div>
  )
}

// ── Ask bar ────────────────────────────────────────────────────────────────

function AskBar({ onNavigate }: { onNavigate: (page: string) => void }) {
  const [q, setQ] = useState("")
  const [loading, setLoading] = useState(false)
  const [answer, setAnswer] = useState<string | null>(null)

  async function handleAsk(e: React.FormEvent) {
    e.preventDefault()
    if (!q.trim() || loading) return
    setLoading(true)
    setAnswer(null)
    try {
      const res = await fetch("/api/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: q }),
      })
      const data = await res.json()
      setAnswer(data.answer || data.error || "No answer")
    } catch {
      setAnswer("Request failed")
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="rounded-xl border border-violet-500/20 bg-violet-500/5 p-4 space-y-3">
      <div className="flex items-center gap-2">
        <Sparkles className="h-3.5 w-3.5 text-violet-400" />
        <span className="text-xs font-semibold text-violet-400 uppercase tracking-wider">Ask Copilot</span>
      </div>
      <form onSubmit={handleAsk} className="flex gap-2">
        <input
          value={q}
          onChange={e => setQ(e.target.value)}
          placeholder="Which deals haven't been touched this week?"
          className="flex-1 bg-secondary/40 border border-border rounded-lg px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-1 focus:ring-violet-500/40"
          disabled={loading}
        />
        <button
          type="submit"
          disabled={loading || !q.trim()}
          className="px-3 py-2 rounded-lg bg-violet-600 hover:bg-violet-500 disabled:opacity-40 text-white text-xs font-medium transition-colors"
        >
          {loading ? <RefreshCw className="h-3 w-3 animate-spin" /> : "Ask"}
        </button>
      </form>
      {answer && (
        <p className="text-xs text-foreground/80 leading-relaxed">{answer}</p>
      )}
    </div>
  )
}

// ── Main component ─────────────────────────────────────────────────────────

export function CommandCenter() {
  const { contacts, tasks, inbox, pipeline, setActivePage } = useCRM()
  const [dealHealth, setDealHealth] = useState<DealHealthSummary | null>(null)
  const [dealHealthLoading, setDealHealthLoading] = useState(true)
  const [dealHealthError, setDealHealthError] = useState<string | null>(null)

  const [deliverability, setDeliverability] = useState<DeliverabilityHealth | null>(null)
  const [deliverabilityLoading, setDeliverabilityLoading] = useState(true)
  const [deliverabilityError, setDeliverabilityError] = useState<string | null>(null)

  const [performance, setPerformance] = useState<PerformanceSummary | null>(null)
  const [performanceLoading, setPerformanceLoading] = useState(true)
  const [performanceError, setPerformanceError] = useState<string | null>(null)

  const [funnel, setFunnel] = useState<FunnelSummary | null>(null)
  const [funnelLoading, setFunnelLoading] = useState(true)
  const [funnelError, setFunnelError] = useState<string | null>(null)

  const load = useCallback(async () => {
    // Fire all four API calls in parallel
    const [dhRes, dlRes, perfRes, velRes] = await Promise.allSettled([
      fetch("/api/pipeline/health"),
      fetch("/api/deliverability"),
      fetch("/api/performance"),
      fetch("/api/pipeline/velocity"),
    ])

    if (dhRes.status === "fulfilled" && dhRes.value.ok) {
      const d = await dhRes.value.json()
      setDealHealth(d.summary)
    } else {
      setDealHealthError("Failed to load")
    }
    setDealHealthLoading(false)

    if (dlRes.status === "fulfilled" && dlRes.value.ok) {
      const d = await dlRes.value.json()
      setDeliverability({ score: d.health.score, status: d.health.status, last30: d.last30 })
    } else {
      setDeliverabilityError("Failed to load")
    }
    setDeliverabilityLoading(false)

    if (perfRes.status === "fulfilled" && perfRes.value.ok) {
      const d = await perfRes.value.json()
      setPerformance({
        velocityByWorkspace: d.velocityByWorkspace,
        taskCompletion: d.taskCompletion,
        stalledDeals: d.stalledDeals,
      })
    } else {
      setPerformanceError("Failed to load")
    }
    setPerformanceLoading(false)

    if (velRes.status === "fulfilled" && velRes.value.ok) {
      const d = await velRes.value.json()
      setFunnel({ activity30d: d.activity30d, funnel: d.funnel })
    } else {
      setFunnelError("Failed to load")
    }
    setFunnelLoading(false)
  }, [])

  useEffect(() => { load() }, [load])

  // ── Computed from CRM context ────────────────────────────────────────────
  const activeContacts = contacts.filter(c => c.status === "active").length
  const opportunities = contacts.filter(c => c.gravitasScore === "opportunity").length
  const unhandledInbox = inbox.filter(i => !i.handled).length
  const overdueTasks = tasks.filter(t => !t.completed && t.dueDate < new Date().toISOString().split("T")[0]).length
  const openPipeline = pipeline.reduce((s, p) => {
    const closed = ["won", "lost", "closed", "closed-won", "closed-lost", "dead"]
    return closed.includes(p.stage) ? s : s + (p.dealValue || 0)
  }, 0)

  const dlColor = deliverability ? {
    excellent: "#10b981", good: "#3b82f6", warning: "#f59e0b", critical: "#ef4444"
  }[deliverability.status] : "#6b7280"

  return (
    <div className="flex flex-col h-full overflow-y-auto p-5 space-y-5 max-w-7xl mx-auto">

      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-base font-semibold text-foreground">Command Center</h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            {new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })}
          </p>
        </div>
        <button
          onClick={load}
          className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors"
        >
          <RefreshCw className="h-3.5 w-3.5" /> Refresh all
        </button>
      </div>

      {/* Top stat strip */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        {[
          { label: "Active Contacts", value: activeContacts, icon: Activity, color: "#3b82f6" },
          { label: "Opportunities", value: opportunities, icon: TrendingUp, color: "#10b981" },
          { label: "Open Pipeline", value: openPipeline >= 1000 ? `$${(openPipeline/1000).toFixed(0)}K` : `$${openPipeline}`, icon: DollarSign, color: "#8b5cf6" },
          { label: "Unread Inbox", value: unhandledInbox, icon: Layers, color: unhandledInbox > 0 ? "#f59e0b" : "#6b7280" },
          { label: "Overdue Tasks", value: overdueTasks, icon: Clock, color: overdueTasks > 0 ? "#ef4444" : "#6b7280" },
        ].map(s => (
          <div key={s.label} className="rounded-lg border border-border/50 bg-card/50 px-3 py-2.5">
            <div className="flex items-center gap-1.5 mb-1">
              <s.icon className="h-3 w-3" style={{ color: s.color }} />
              <span className="text-[10px] text-muted-foreground uppercase tracking-wider">{s.label}</span>
            </div>
            <div className="text-xl font-bold text-foreground">{s.value}</div>
          </div>
        ))}
      </div>

      {/* Four section grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">

        {/* Deal Health */}
        <SectionCard
          title="Deal Health" icon={ShieldAlert} accentColor="#f59e0b"
          loading={dealHealthLoading} error={dealHealthError}
          onNavigate={setActivePage} page="deal-health"
        >
          {dealHealth && (
            <div className="space-y-3">
              <div className="flex items-center gap-4">
                <div>
                  <div className="text-2xl font-bold text-foreground">{dealHealth.total}</div>
                  <div className="text-xs text-muted-foreground">active deals</div>
                </div>
                <div className="flex-1 grid grid-cols-3 gap-2">
                  {[
                    { label: "At Risk", value: dealHealth.at_risk, color: "#f59e0b" },
                    { label: "Stale", value: dealHealth.stale, color: "#ef4444" },
                    { label: "No Activity", value: dealHealth.no_activity, color: "#6b7280" },
                  ].map(s => (
                    <div key={s.label} className="rounded-lg bg-secondary/30 border border-border/30 px-2 py-1.5 text-center">
                      <div className="text-base font-bold" style={{ color: s.value > 0 ? s.color : "#6b7280" }}>{s.value}</div>
                      <div className="text-[10px] text-muted-foreground">{s.label}</div>
                    </div>
                  ))}
                </div>
              </div>
              {/* Health bar */}
              <div className="space-y-1">
                <div className="flex justify-between text-[10px] text-muted-foreground">
                  <span>{dealHealth.healthy} healthy</span>
                  <span>{dealHealth.at_risk + dealHealth.stale} need attention</span>
                </div>
                <div className="h-1.5 rounded-full bg-border/40 overflow-hidden flex">
                  <div className="h-full bg-emerald-500 transition-all" style={{ width: `${dealHealth.total > 0 ? (dealHealth.healthy / dealHealth.total) * 100 : 0}%` }} />
                  <div className="h-full bg-amber-500 transition-all" style={{ width: `${dealHealth.total > 0 ? (dealHealth.at_risk / dealHealth.total) * 100 : 0}%` }} />
                  <div className="h-full bg-red-500 transition-all" style={{ width: `${dealHealth.total > 0 ? (dealHealth.stale / dealHealth.total) * 100 : 0}%` }} />
                </div>
              </div>
            </div>
          )}
        </SectionCard>

        {/* Deliverability */}
        <SectionCard
          title="Deliverability" icon={Send} accentColor="#3b82f6"
          loading={deliverabilityLoading} error={deliverabilityError}
          onNavigate={setActivePage} page="deliverability"
        >
          {deliverability && (
            <div className="flex items-center gap-4">
              <ScoreRing score={deliverability.score} size={60} strokeWidth={6} color={dlColor} />
              <div className="flex-1 space-y-1.5">
                <div className="flex items-center gap-2">
                  <div className="w-1.5 h-1.5 rounded-full" style={{ background: dlColor }} />
                  <span className="text-xs font-semibold text-foreground capitalize">{deliverability.status}</span>
                </div>
                <StatPill label="Sent (30d)" value={deliverability.last30.sent} />
                <StatPill
                  label="Bounce rate"
                  value={`${deliverability.last30.bounceRate}%`}
                  color={deliverability.last30.bounceRate > 5 ? "#ef4444" : deliverability.last30.bounceRate > 2 ? "#f59e0b" : "#10b981"}
                />
                <StatPill label="Open rate" value={`${deliverability.last30.openRate}%`} />
                <StatPill
                  label="Spam complaints"
                  value={deliverability.last30.spamComplaints}
                  color={deliverability.last30.spamComplaints > 0 ? "#ef4444" : "#10b981"}
                />
              </div>
            </div>
          )}
        </SectionCard>

        {/* Performance */}
        <SectionCard
          title="Performance" icon={TrendingUp} accentColor="#8b5cf6"
          loading={performanceLoading} error={performanceError}
          onNavigate={setActivePage} page="performance"
        >
          {performance && (
            <div className="space-y-3">
              {/* Task health strip */}
              <div className="flex items-center gap-3 pb-2 border-b border-border/30">
                <div>
                  <span className={`text-lg font-bold ${performance.taskCompletion.completionRate >= 70 ? "text-emerald-400" : performance.taskCompletion.completionRate >= 40 ? "text-amber-400" : "text-red-400"}`}>
                    {performance.taskCompletion.completionRate}%
                  </span>
                  <span className="text-xs text-muted-foreground ml-1">task completion</span>
                </div>
                {performance.taskCompletion.overdue > 0 && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] bg-red-500/10 text-red-400 ring-1 ring-red-500/20">
                    {performance.taskCompletion.overdue} overdue
                  </span>
                )}
              </div>
              {/* Workspace pipeline value bars */}
              <div className="space-y-1.5">
                {performance.velocityByWorkspace.slice(0, 3).map((ws, i) => {
                  const colors = ["#8b5cf6", "#3b82f6", "#10b981", "#f59e0b"]
                  const maxVal = Math.max(...performance.velocityByWorkspace.map(w => w.open_pipeline_value), 1)
                  return (
                    <div key={ws.workspace} className="space-y-0.5">
                      <div className="flex items-center justify-between text-[10px]">
                        <span className="text-muted-foreground">{ws.workspace}</span>
                        <span className="text-foreground font-medium">
                          {ws.open_pipeline_value > 0 ? `$${(ws.open_pipeline_value / 1000).toFixed(0)}K` : "—"}
                        </span>
                      </div>
                      <div className="h-1 rounded-full bg-border/30 overflow-hidden">
                        <div className="h-full rounded-full" style={{
                          width: `${(ws.open_pipeline_value / maxVal) * 100}%`,
                          background: colors[i % colors.length]
                        }} />
                      </div>
                    </div>
                  )
                })}
              </div>
              {/* Stalled deals warning */}
              {performance.stalledDeals.length > 0 && (
                <div className="flex items-center gap-2 pt-1">
                  <AlertTriangle className="h-3 w-3 text-amber-400 shrink-0" />
                  <span className="text-[10px] text-amber-400">
                    {performance.stalledDeals.reduce((s, d) => s + d.count, 0)} deals stalled 14+ days
                  </span>
                </div>
              )}
            </div>
          )}
        </SectionCard>

        {/* Pipeline Velocity */}
        <SectionCard
          title="Velocity" icon={Zap} accentColor="#10b981"
          loading={funnelLoading} error={funnelError}
          onNavigate={setActivePage} page="pipeline-velocity"
        >
          {funnel && (
            <div className="space-y-3">
              {/* 30-day pulse */}
              <div className="grid grid-cols-4 gap-2">
                {[
                  { label: "Created", value: funnel.activity30d.created, color: "#3b82f6" },
                  { label: "Touched", value: funnel.activity30d.touched, color: "#8b5cf6" },
                  { label: "Won", value: funnel.activity30d.won, color: "#10b981" },
                  { label: "Lost", value: funnel.activity30d.lost, color: "#ef4444" },
                ].map(s => (
                  <div key={s.label} className="text-center">
                    <div className="text-base font-bold" style={{ color: s.color }}>{s.value}</div>
                    <div className="text-[10px] text-muted-foreground">{s.label}</div>
                  </div>
                ))}
              </div>
              {/* Top 4 funnel stages */}
              <div className="space-y-1.5">
                {funnel.funnel.slice(0, 4).map(stage => {
                  const maxCount = Math.max(...funnel.funnel.map(s => s.count), 1)
                  return (
                    <div key={stage.stage} className="flex items-center gap-2">
                      <span className="text-[10px] text-muted-foreground w-20 capitalize truncate">{stage.stage.replace(/-/g, " ")}</span>
                      <div className="flex-1 h-1.5 rounded-full bg-border/30 overflow-hidden">
                        <div className="h-full rounded-full bg-emerald-500/70"
                          style={{ width: `${(stage.count / maxCount) * 100}%` }} />
                      </div>
                      <span className="text-[10px] text-foreground font-medium w-4 text-right">{stage.count}</span>
                    </div>
                  )
                })}
              </div>
            </div>
          )}
        </SectionCard>
      </div>

      {/* Ask Copilot bar */}
      <AskBar onNavigate={setActivePage} />

      {/* Recent inbox signals */}
      {unhandledInbox > 0 && (
        <div className="rounded-xl border border-border/50 bg-card/40 overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 border-b border-border/30">
            <div className="flex items-center gap-2">
              <Layers className="h-3.5 w-3.5 text-amber-400" />
              <span className="text-xs font-semibold text-foreground uppercase tracking-wider">Inbox</span>
              <span className="px-1.5 py-0.5 rounded-md text-[10px] font-semibold bg-amber-500/15 text-amber-400 ring-1 ring-amber-500/20">
                {unhandledInbox} unhandled
              </span>
            </div>
            <button onClick={() => setActivePage("inbox")}
              className="flex items-center gap-1 text-[10px] text-muted-foreground hover:text-foreground transition-colors">
              View all <ChevronRight className="h-3 w-3" />
            </button>
          </div>
          <div className="divide-y divide-border/20">
            {inbox.filter(i => !i.handled).slice(0, 3).map(item => (
              <div key={item.id} className="flex items-start gap-3 px-4 py-2.5">
                <div className={`mt-0.5 w-1.5 h-1.5 rounded-full shrink-0 ${
                  item.classification === "opportunity" ? "bg-emerald-500" :
                  item.classification === "risk" ? "bg-red-500" :
                  item.classification === "reputation" ? "bg-blue-500" : "bg-gray-500"
                }`} />
                <div className="flex-1 min-w-0">
                  <div className="text-xs font-medium text-foreground truncate">{item.subject}</div>
                  <div className="text-[10px] text-muted-foreground truncate">{item.fromName || item.fromEmail}</div>
                </div>
                <span className="text-[10px] text-muted-foreground shrink-0">{item.date}</span>
              </div>
            ))}
          </div>
        </div>
      )}

    </div>
  )
}
