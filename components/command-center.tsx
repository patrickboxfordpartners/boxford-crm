"use client"

import { useState, useEffect, useCallback, useRef } from "react"
import { useCRM } from "@/lib/crm-context"
import {
  AlertTriangle, CheckCircle, Clock, Activity, Send,
  TrendingUp, Sparkles, RefreshCw, ChevronRight,
  DollarSign, Layers, ShieldAlert, Zap, Circle,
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

// ── Live clock ─────────────────────────────────────────────────────────────

function LiveClock() {
  const [time, setTime] = useState("")
  useEffect(() => {
    const tick = () => setTime(new Date().toLocaleTimeString("en-US", { hour12: false }))
    tick()
    const id = setInterval(tick, 1000)
    return () => clearInterval(id)
  }, [])
  return <span className="font-mono text-xs text-amber-400/80 tabular-nums">{time}</span>
}

// ── Terminal panel ─────────────────────────────────────────────────────────

function Panel({
  title, accentColor, loading, error, children, onNavigate, page, lastUpdated,
}: {
  title: string
  accentColor: string
  loading: boolean
  error: string | null
  children: React.ReactNode
  onNavigate: (page: string) => void
  page: string
  lastUpdated?: string
}) {
  return (
    <div
      className="flex flex-col overflow-hidden bg-[#0d0f12] border border-[#1e2229]"
      style={{ borderLeftColor: accentColor, borderLeftWidth: 2 }}
    >
      <div className="flex items-center justify-between px-3 py-2 border-b border-[#1e2229]">
        <div className="flex items-center gap-2">
          <div className="w-1.5 h-1.5 rounded-full" style={{ background: accentColor }} />
          <span className="text-[9px] font-bold uppercase tracking-[0.15em] text-[#8a8f98]">{title}</span>
          {lastUpdated && (
            <span className="text-[9px] font-mono text-[#4a4f58]">AS OF {lastUpdated}</span>
          )}
        </div>
        <button
          onClick={() => onNavigate(page)}
          className="text-[9px] font-mono text-[#4a4f58] hover:text-amber-400 transition-colors tracking-wider flex items-center gap-0.5"
        >
          EXPAND <ChevronRight className="h-2.5 w-2.5" />
        </button>
      </div>
      <div className="flex-1 p-3">
        {loading ? (
          <div className="flex items-center gap-2 text-[10px] text-[#4a4f58] font-mono">
            <RefreshCw className="h-3 w-3 animate-spin" /> FETCHING...
          </div>
        ) : error ? (
          <div className="text-[10px] font-mono text-red-500/70">ERR: {error.toUpperCase()}</div>
        ) : (
          children
        )}
      </div>
    </div>
  )
}

// ── KPI cell ───────────────────────────────────────────────────────────────

function KpiCell({ label, value, color, alert }: {
  label: string
  value: string | number
  color?: string
  alert?: boolean
}) {
  return (
    <div className={`px-3 py-2.5 border-r border-[#1e2229] last:border-r-0 ${alert ? "bg-red-950/20" : ""}`}>
      <div className="text-[9px] font-bold uppercase tracking-[0.12em] text-[#5a5f68] mb-1">{label}</div>
      <div
        className="text-xl font-bold font-mono tabular-nums leading-none"
        style={{ color: color || "#e2e4e8" }}
      >
        {value}
      </div>
    </div>
  )
}

// ── Data row ───────────────────────────────────────────────────────────────

function DataRow({ label, value, color, mono = true }: {
  label: string
  value: string | number
  color?: string
  mono?: boolean
}) {
  return (
    <div className="flex items-center justify-between py-1 border-b border-[#1e2229]/60 last:border-b-0">
      <span className="text-[10px] text-[#5a5f68] uppercase tracking-wide">{label}</span>
      <span
        className={`text-[10px] font-semibold ${mono ? "font-mono tabular-nums" : ""}`}
        style={{ color: color || "#c8cad0" }}
      >
        {value}
      </span>
    </div>
  )
}

// ── Terminal ask bar ───────────────────────────────────────────────────────

function TerminalAsk() {
  const [q, setQ] = useState("")
  const [loading, setLoading] = useState(false)
  const [answer, setAnswer] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)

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
      setAnswer(data.answer || data.error || "NO RESULT")
    } catch {
      setAnswer("CONNECTION FAILED")
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="border border-[#1e2229] bg-[#0d0f12]" style={{ borderLeftColor: "#8b5cf6", borderLeftWidth: 2 }}>
      <div className="flex items-center gap-2 px-3 py-2 border-b border-[#1e2229]">
        <div className="w-1.5 h-1.5 rounded-full bg-violet-500" />
        <span className="text-[9px] font-bold uppercase tracking-[0.15em] text-[#8a8f98]">Copilot Query</span>
        <Sparkles className="h-2.5 w-2.5 text-violet-400 ml-0.5" />
      </div>
      <form onSubmit={handleAsk} className="flex items-center gap-0 px-3 py-2.5">
        <span className="text-[11px] font-mono text-violet-400 mr-2 select-none">&gt;</span>
        <input
          ref={inputRef}
          value={q}
          onChange={e => setQ(e.target.value)}
          placeholder="which deals haven't been touched this week?"
          className="flex-1 bg-transparent text-[11px] font-mono text-[#c8cad0] placeholder:text-[#3a3f48] focus:outline-none caret-violet-400"
          disabled={loading}
        />
        <button
          type="submit"
          disabled={loading || !q.trim()}
          className="ml-3 px-3 py-1 text-[9px] font-bold font-mono uppercase tracking-wider bg-violet-600/20 text-violet-400 border border-violet-500/30 hover:bg-violet-600/40 disabled:opacity-30 transition-colors"
        >
          {loading ? <RefreshCw className="h-2.5 w-2.5 animate-spin" /> : "RUN"}
        </button>
      </form>
      {answer && (
        <div className="px-3 pb-3 pt-0">
          <div className="flex gap-2">
            <span className="text-[10px] font-mono text-violet-400 shrink-0">◆</span>
            <p className="text-[10px] font-mono text-[#9ca0a8] leading-relaxed">{answer}</p>
          </div>
        </div>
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
  const [dealHealthTime, setDealHealthTime] = useState<string>("")

  const [deliverability, setDeliverability] = useState<DeliverabilityHealth | null>(null)
  const [deliverabilityLoading, setDeliverabilityLoading] = useState(true)
  const [deliverabilityError, setDeliverabilityError] = useState<string | null>(null)
  const [deliverabilityTime, setDeliverabilityTime] = useState<string>("")

  const [performance, setPerformance] = useState<PerformanceSummary | null>(null)
  const [performanceLoading, setPerformanceLoading] = useState(true)
  const [performanceError, setPerformanceError] = useState<string | null>(null)
  const [performanceTime, setPerformanceTime] = useState<string>("")

  const [funnel, setFunnel] = useState<FunnelSummary | null>(null)
  const [funnelLoading, setFunnelLoading] = useState(true)
  const [funnelError, setFunnelError] = useState<string | null>(null)
  const [funnelTime, setFunnelTime] = useState<string>("")

  const nowHHMM = () => new Date().toLocaleTimeString("en-US", { hour12: false, hour: "2-digit", minute: "2-digit", second: "2-digit" })

  const load = useCallback(async () => {
    setDealHealthLoading(true)
    setDeliverabilityLoading(true)
    setPerformanceLoading(true)
    setFunnelLoading(true)

    const [dhRes, dlRes, perfRes, velRes] = await Promise.allSettled([
      fetch("/api/pipeline/health"),
      fetch("/api/deliverability"),
      fetch("/api/performance"),
      fetch("/api/pipeline/velocity"),
    ])

    if (dhRes.status === "fulfilled" && dhRes.value.ok) {
      setDealHealth((await dhRes.value.json()).summary)
      setDealHealthTime(nowHHMM())
    } else {
      setDealHealthError("Failed to load")
    }
    setDealHealthLoading(false)

    if (dlRes.status === "fulfilled" && dlRes.value.ok) {
      const d = await dlRes.value.json()
      setDeliverability({ score: d.health.score, status: d.health.status, last30: d.last30 })
      setDeliverabilityTime(nowHHMM())
    } else {
      setDeliverabilityError("Failed to load")
    }
    setDeliverabilityLoading(false)

    if (perfRes.status === "fulfilled" && perfRes.value.ok) {
      const d = await perfRes.value.json()
      setPerformance({ velocityByWorkspace: d.velocityByWorkspace, taskCompletion: d.taskCompletion, stalledDeals: d.stalledDeals })
      setPerformanceTime(nowHHMM())
    } else {
      setPerformanceError("Failed to load")
    }
    setPerformanceLoading(false)

    if (velRes.status === "fulfilled" && velRes.value.ok) {
      const d = await velRes.value.json()
      setFunnel({ activity30d: d.activity30d, funnel: d.funnel })
      setFunnelTime(nowHHMM())
    } else {
      setFunnelError("Failed to load")
    }
    setFunnelLoading(false)
  }, [])

  useEffect(() => { load() }, [load])

  const activeContacts = contacts.filter(c => c.status === "active").length
  const opportunities = contacts.filter(c => c.gravitasScore === "opportunity").length
  const unhandledInbox = inbox.filter(i => !i.handled).length
  const overdueTasks = tasks.filter(t => !t.completed && t.dueDate < new Date().toISOString().split("T")[0]).length
  const openPipeline = pipeline.reduce((s, p) => {
    const closed = ["won", "lost", "closed", "closed-won", "closed-lost", "dead"]
    return closed.includes(p.stage) ? s : s + (p.dealValue || 0)
  }, 0)

  const dlStatusColor: Record<string, string> = {
    excellent: "#10b981", good: "#3b82f6", warning: "#f59e0b", critical: "#ef4444"
  }
  const dlColor = deliverability ? dlStatusColor[deliverability.status] : "#4a4f58"

  const date = new Date().toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric" }).toUpperCase()

  return (
    <div className="flex flex-col h-full overflow-y-auto bg-[#080a0c] text-[#c8cad0]">

      {/* Terminal header bar */}
      <div className="flex items-center justify-between px-4 py-2.5 border-b border-[#1e2229] bg-[#0a0c0f] shrink-0">
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-1.5">
            <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
            <span className="text-[9px] font-bold uppercase tracking-[0.2em] text-[#8a8f98]">Live</span>
          </div>
          <span className="text-[10px] font-mono text-[#3a3f48]">|</span>
          <span className="text-[10px] font-mono text-[#5a5f68] uppercase tracking-wide">{date}</span>
          <span className="text-[10px] font-mono text-[#3a3f48]">|</span>
          <LiveClock />
        </div>
        <button
          onClick={load}
          className="flex items-center gap-1.5 text-[9px] font-bold font-mono uppercase tracking-[0.15em] text-[#4a4f58] hover:text-amber-400 transition-colors"
        >
          <RefreshCw className="h-2.5 w-2.5" /> REFRESH ALL
        </button>
      </div>

      {/* KPI strip */}
      <div className="flex border-b border-[#1e2229] shrink-0">
        <KpiCell label="Active Contacts" value={activeContacts} color="#3b82f6" />
        <KpiCell label="Opportunities" value={opportunities} color="#10b981" />
        <KpiCell
          label="Open Pipeline"
          value={openPipeline >= 1000000
            ? `$${(openPipeline / 1000000).toFixed(2)}M`
            : openPipeline >= 1000
            ? `$${(openPipeline / 1000).toFixed(0)}K`
            : `$${openPipeline}`}
          color="#8b5cf6"
        />
        <KpiCell
          label="Unread Inbox"
          value={unhandledInbox}
          color={unhandledInbox > 0 ? "#f59e0b" : "#4a4f58"}
          alert={unhandledInbox > 0}
        />
        <KpiCell
          label="Overdue Tasks"
          value={overdueTasks}
          color={overdueTasks > 0 ? "#ef4444" : "#4a4f58"}
          alert={overdueTasks > 0}
        />
      </div>

      {/* Panel grid */}
      <div className="flex-1 p-3 grid grid-cols-2 gap-[1px] bg-[#1e2229] overflow-auto">

        {/* Deal Health */}
        <Panel
          title="Deal Health" accentColor="#f59e0b"
          loading={dealHealthLoading} error={dealHealthError}
          onNavigate={setActivePage} page="deal-health"
          lastUpdated={dealHealthTime}
        >
          {dealHealth && (
            <div className="space-y-3">
              <div className="flex items-end gap-4">
                <div>
                  <div className="text-3xl font-bold font-mono tabular-nums text-[#e2e4e8] leading-none">{dealHealth.total}</div>
                  <div className="text-[9px] uppercase tracking-[0.12em] text-[#5a5f68] mt-1">Active Deals</div>
                </div>
                <div className="flex-1 grid grid-cols-3 gap-1.5 mb-0.5">
                  {[
                    { label: "At Risk", value: dealHealth.at_risk, color: "#f59e0b" },
                    { label: "Stale", value: dealHealth.stale, color: "#ef4444" },
                    { label: "No Touch", value: dealHealth.no_activity, color: "#4a4f58" },
                  ].map(s => (
                    <div key={s.label} className="border border-[#1e2229] px-2 py-1.5 text-center">
                      <div className="text-sm font-bold font-mono tabular-nums leading-none" style={{ color: s.value > 0 ? s.color : "#3a3f48" }}>{s.value}</div>
                      <div className="text-[8px] uppercase tracking-wide text-[#4a4f58] mt-0.5">{s.label}</div>
                    </div>
                  ))}
                </div>
              </div>
              <div className="space-y-1">
                <div className="flex justify-between text-[9px] font-mono text-[#4a4f58] uppercase tracking-wide">
                  <span>{dealHealth.healthy} HEALTHY</span>
                  <span>{dealHealth.at_risk + dealHealth.stale} FLAGGED</span>
                </div>
                <div className="h-[3px] bg-[#1e2229] overflow-hidden flex">
                  <div className="h-full bg-emerald-500 transition-all" style={{ width: `${dealHealth.total > 0 ? (dealHealth.healthy / dealHealth.total) * 100 : 0}%` }} />
                  <div className="h-full bg-amber-500 transition-all" style={{ width: `${dealHealth.total > 0 ? (dealHealth.at_risk / dealHealth.total) * 100 : 0}%` }} />
                  <div className="h-full bg-red-500 transition-all" style={{ width: `${dealHealth.total > 0 ? (dealHealth.stale / dealHealth.total) * 100 : 0}%` }} />
                </div>
              </div>
            </div>
          )}
        </Panel>

        {/* Deliverability */}
        <Panel
          title="Deliverability" accentColor="#3b82f6"
          loading={deliverabilityLoading} error={deliverabilityError}
          onNavigate={setActivePage} page="deliverability"
          lastUpdated={deliverabilityTime}
        >
          {deliverability && (
            <div className="space-y-2">
              <div className="flex items-center gap-3 pb-2 border-b border-[#1e2229]">
                <div className="text-3xl font-bold font-mono tabular-nums leading-none" style={{ color: dlColor }}>
                  {deliverability.score}
                </div>
                <div>
                  <div className="text-[9px] uppercase tracking-[0.12em] text-[#5a5f68]">Health Score</div>
                  <div className="text-[9px] font-bold uppercase tracking-wide mt-0.5" style={{ color: dlColor }}>
                    {deliverability.status}
                  </div>
                </div>
              </div>
              <DataRow label="Sent (30d)" value={deliverability.last30.sent.toLocaleString()} />
              <DataRow
                label="Bounce Rate"
                value={`${deliverability.last30.bounceRate}%`}
                color={deliverability.last30.bounceRate > 5 ? "#ef4444" : deliverability.last30.bounceRate > 2 ? "#f59e0b" : "#10b981"}
              />
              <DataRow label="Open Rate" value={`${deliverability.last30.openRate}%`} color="#3b82f6" />
              <DataRow
                label="Spam Complaints"
                value={deliverability.last30.spamComplaints}
                color={deliverability.last30.spamComplaints > 0 ? "#ef4444" : "#10b981"}
              />
            </div>
          )}
        </Panel>

        {/* Performance */}
        <Panel
          title="Performance" accentColor="#8b5cf6"
          loading={performanceLoading} error={performanceError}
          onNavigate={setActivePage} page="performance"
          lastUpdated={performanceTime}
        >
          {performance && (
            <div className="space-y-2.5">
              <div className="flex items-center gap-3 pb-2 border-b border-[#1e2229]">
                <div
                  className="text-3xl font-bold font-mono tabular-nums leading-none"
                  style={{ color: performance.taskCompletion.completionRate >= 70 ? "#10b981" : performance.taskCompletion.completionRate >= 40 ? "#f59e0b" : "#ef4444" }}
                >
                  {performance.taskCompletion.completionRate}%
                </div>
                <div>
                  <div className="text-[9px] uppercase tracking-[0.12em] text-[#5a5f68]">Task Completion</div>
                  {performance.taskCompletion.overdue > 0 && (
                    <div className="text-[9px] font-bold text-red-400 uppercase tracking-wide mt-0.5">
                      {performance.taskCompletion.overdue} OVERDUE
                    </div>
                  )}
                </div>
              </div>
              {performance.velocityByWorkspace.slice(0, 3).map((ws, i) => {
                const colors = ["#8b5cf6", "#3b82f6", "#10b981", "#f59e0b"]
                const maxVal = Math.max(...performance.velocityByWorkspace.map(w => w.open_pipeline_value), 1)
                return (
                  <div key={ws.workspace} className="space-y-0.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[9px] uppercase tracking-wide text-[#5a5f68]">{ws.workspace}</span>
                      <span className="text-[9px] font-mono font-semibold text-[#c8cad0]">
                        {ws.open_pipeline_value > 0 ? `$${(ws.open_pipeline_value / 1000).toFixed(0)}K` : "—"}
                      </span>
                    </div>
                    <div className="h-[2px] bg-[#1e2229] overflow-hidden">
                      <div className="h-full transition-all" style={{
                        width: `${(ws.open_pipeline_value / maxVal) * 100}%`,
                        background: colors[i % colors.length]
                      }} />
                    </div>
                  </div>
                )
              })}
              {performance.stalledDeals.length > 0 && (
                <div className="flex items-center gap-1.5 pt-1 border-t border-[#1e2229]">
                  <AlertTriangle className="h-2.5 w-2.5 text-amber-400 shrink-0" />
                  <span className="text-[9px] font-mono text-amber-400 uppercase tracking-wide">
                    {performance.stalledDeals.reduce((s, d) => s + d.count, 0)} DEALS STALLED 14+ DAYS
                  </span>
                </div>
              )}
            </div>
          )}
        </Panel>

        {/* Pipeline Velocity */}
        <Panel
          title="Pipeline Velocity" accentColor="#10b981"
          loading={funnelLoading} error={funnelError}
          onNavigate={setActivePage} page="pipeline-velocity"
          lastUpdated={funnelTime}
        >
          {funnel && (
            <div className="space-y-2.5">
              <div className="grid grid-cols-4 gap-1 pb-2 border-b border-[#1e2229]">
                {[
                  { label: "Created", value: funnel.activity30d.created, color: "#3b82f6" },
                  { label: "Touched", value: funnel.activity30d.touched, color: "#8b5cf6" },
                  { label: "Won", value: funnel.activity30d.won, color: "#10b981" },
                  { label: "Lost", value: funnel.activity30d.lost, color: "#ef4444" },
                ].map(s => (
                  <div key={s.label} className="text-center border-r border-[#1e2229] last:border-r-0 px-1">
                    <div className="text-base font-bold font-mono tabular-nums leading-none" style={{ color: s.color }}>{s.value}</div>
                    <div className="text-[8px] uppercase tracking-[0.1em] text-[#4a4f58] mt-0.5">{s.label}</div>
                  </div>
                ))}
              </div>
              <div className="space-y-1.5">
                {funnel.funnel.slice(0, 4).map(stage => {
                  const maxCount = Math.max(...funnel.funnel.map(s => s.count), 1)
                  return (
                    <div key={stage.stage} className="flex items-center gap-2">
                      <span className="text-[9px] font-mono uppercase tracking-wide text-[#5a5f68] w-20 truncate">
                        {stage.stage.replace(/-/g, " ")}
                      </span>
                      <div className="flex-1 h-[2px] bg-[#1e2229] overflow-hidden">
                        <div className="h-full bg-emerald-500/70 transition-all"
                          style={{ width: `${(stage.count / maxCount) * 100}%` }} />
                      </div>
                      <span className="text-[9px] font-mono text-[#8a8f98] w-4 text-right tabular-nums">{stage.count}</span>
                    </div>
                  )
                })}
              </div>
            </div>
          )}
        </Panel>
      </div>

      {/* Terminal ask + inbox strip */}
      <div className="px-3 pb-3 pt-2 space-y-2 shrink-0 border-t border-[#1e2229]">
        <TerminalAsk />

        {unhandledInbox > 0 && (
          <div className="border border-[#1e2229] bg-[#0d0f12]" style={{ borderLeftColor: "#f59e0b", borderLeftWidth: 2 }}>
            <div className="flex items-center justify-between px-3 py-2 border-b border-[#1e2229]">
              <div className="flex items-center gap-2">
                <div className="w-1.5 h-1.5 rounded-full bg-amber-400" />
                <span className="text-[9px] font-bold uppercase tracking-[0.15em] text-[#8a8f98]">Inbox</span>
                <span className="text-[9px] font-bold font-mono text-amber-400">{unhandledInbox} UNHANDLED</span>
              </div>
              <button onClick={() => setActivePage("inbox")}
                className="text-[9px] font-mono text-[#4a4f58] hover:text-amber-400 transition-colors tracking-wider flex items-center gap-0.5">
                EXPAND <ChevronRight className="h-2.5 w-2.5" />
              </button>
            </div>
            <div className="divide-y divide-[#1e2229]">
              {inbox.filter(i => !i.handled).slice(0, 3).map(item => (
                <div key={item.id} className="flex items-center gap-3 px-3 py-1.5">
                  <div className={`w-1 h-1 rounded-full shrink-0 ${
                    item.classification === "opportunity" ? "bg-emerald-500" :
                    item.classification === "risk" ? "bg-red-500" :
                    item.classification === "reputation" ? "bg-blue-500" : "bg-[#4a4f58]"
                  }`} />
                  <div className="text-[10px] font-mono text-[#8a8f98] truncate flex-1">{item.subject}</div>
                  <div className="text-[9px] font-mono text-[#3a3f48] shrink-0">{item.fromName || item.fromEmail}</div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
