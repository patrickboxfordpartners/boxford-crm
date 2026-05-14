"use client"

import { useState, useEffect, useCallback } from "react"
import { RefreshCw, Mail, AlertTriangle, ShieldCheck, TrendingUp, MessageSquareX, MousePointerClick, Inbox, Zap } from "lucide-react"
import { BarChart, Bar, XAxis, Tooltip, ResponsiveContainer, Cell } from "recharts"

interface DeliverabilityData {
  health: { score: number; status: "excellent" | "good" | "warning" | "critical" }
  server: { name: string; deliveryType: string; inboundDomain: string; trackOpens: boolean; trackLinks: string }
  last30: {
    sent: number; bounced: number; bounceRate: number
    spamComplaints: number; spamRate: number
    opens: number; uniqueOpens: number; openRate: number
    clicks: number; smtpErrors: number
  }
  last7: { sent: number; bounced: number; bounceRate: number; opens: number; uniqueOpens: number }
  daily: { date: string; opens: number; bounces: number }[]
}

const HEALTH_CONFIG = {
  excellent: { label: "Excellent",  bg: "bg-emerald-500/10", ring: "ring-emerald-500/20", text: "text-emerald-400", bar: "bg-emerald-500", dot: "bg-emerald-500" },
  good:      { label: "Good",       bg: "bg-blue-500/10",    ring: "ring-blue-500/20",    text: "text-blue-400",    bar: "bg-blue-500",    dot: "bg-blue-500" },
  warning:   { label: "Warning",    bg: "bg-amber-500/10",   ring: "ring-amber-500/20",   text: "text-amber-400",   bar: "bg-amber-500",   dot: "bg-amber-500" },
  critical:  { label: "Critical",   bg: "bg-red-500/10",     ring: "ring-red-500/20",     text: "text-red-400",     bar: "bg-red-500",     dot: "bg-red-500" },
}

function ScoreRing({ score, status }: { score: number; status: keyof typeof HEALTH_CONFIG }) {
  const cfg = HEALTH_CONFIG[status]
  const r = 36
  const circ = 2 * Math.PI * r
  const dash = (score / 100) * circ

  return (
    <div className="relative flex items-center justify-center w-24 h-24">
      <svg width="96" height="96" className="-rotate-90">
        <circle cx="48" cy="48" r={r} fill="none" stroke="currentColor" strokeWidth="8" className="text-border/40" />
        <circle
          cx="48" cy="48" r={r} fill="none" strokeWidth="8"
          strokeDasharray={`${dash} ${circ}`}
          strokeLinecap="round"
          className={cfg.text}
          stroke="currentColor"
        />
      </svg>
      <div className="absolute flex flex-col items-center">
        <span className="text-2xl font-bold text-foreground">{score}</span>
        <span className="text-[10px] text-muted-foreground -mt-0.5">/ 100</span>
      </div>
    </div>
  )
}

function StatCard({
  label, value, sub, icon: Icon, highlight,
}: {
  label: string; value: string | number; sub?: string
  icon: React.ElementType; highlight?: "good" | "warn" | "bad" | null
}) {
  const colorMap = { good: "text-emerald-400", warn: "text-amber-400", bad: "text-red-400" }
  const valueColor = highlight ? colorMap[highlight] : "text-foreground"
  return (
    <div className="rounded-lg border border-border/50 bg-card/50 p-4 space-y-2">
      <div className="flex items-center gap-2 text-muted-foreground">
        <Icon className="h-3.5 w-3.5" />
        <span className="text-xs font-medium uppercase tracking-wider">{label}</span>
      </div>
      <div className={`text-2xl font-bold ${valueColor}`}>{value}</div>
      {sub && <div className="text-xs text-muted-foreground">{sub}</div>}
    </div>
  )
}

const CustomTooltip = ({ active, payload, label }: any) => {
  if (!active || !payload?.length) return null
  return (
    <div className="rounded-lg border border-border bg-card px-3 py-2 text-xs space-y-1 shadow-lg">
      <div className="text-muted-foreground">{label}</div>
      {payload.map((p: any) => (
        <div key={p.name} className="flex items-center gap-2">
          <div className="w-2 h-2 rounded-full" style={{ background: p.fill }} />
          <span className="text-foreground capitalize">{p.name}: {p.value}</span>
        </div>
      ))}
    </div>
  )
}

export function DeliverabilityView() {
  const [data, setData] = useState<DeliverabilityData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [refreshing, setRefreshing] = useState(false)

  const load = useCallback(async (showRefresh = false) => {
    if (showRefresh) setRefreshing(true)
    else setLoading(true)
    setError(null)
    try {
      const res = await fetch("/api/deliverability")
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
      <div className="text-muted-foreground text-sm">Loading deliverability data...</div>
    </div>
  )

  if (error) return (
    <div className="flex items-center justify-center h-[60vh]">
      <div className="text-red-400 text-sm">Error: {error}</div>
    </div>
  )

  if (!data) return null

  const { health, server, last30, last7, daily } = data
  const cfg = HEALTH_CONFIG[health.status]

  const bounceHighlight = last30.bounceRate < 2 ? "good" : last30.bounceRate < 5 ? "warn" : "bad"
  const spamHighlight   = last30.spamRate === 0 ? "good" : last30.spamRate < 0.1 ? "warn" : "bad"
  const openHighlight   = last30.openRate > 25 ? "good" : last30.openRate > 10 ? null : "warn"

  const shortDate = (iso: string) => {
    const d = new Date(iso)
    return `${d.getMonth() + 1}/${d.getDate()}`
  }

  return (
    <div className="flex flex-col h-full p-6 space-y-6 max-w-5xl mx-auto overflow-y-auto">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-base font-semibold text-foreground">Deliverability</h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Postmark · {server.name} · {server.inboundDomain}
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

      {/* Health score + summary */}
      <div className={`rounded-xl border p-5 flex items-center gap-6 ${cfg.bg} ring-1 ${cfg.ring}`}>
        <ScoreRing score={health.score} status={health.status} />
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <div className={`w-2 h-2 rounded-full ${cfg.dot}`} />
            <span className={`text-sm font-semibold ${cfg.text}`}>{cfg.label}</span>
          </div>
          <p className="text-xs text-muted-foreground max-w-xs">
            {health.status === "excellent" && "Inbox placement is strong. Bounce and spam rates are within safe thresholds."}
            {health.status === "good"      && "Deliverability is healthy. Monitor bounce rate to keep it under 2%."}
            {health.status === "warning"   && "Bounce rate is elevated. Clean your list and check for invalid addresses."}
            {health.status === "critical"  && "Action required. High bounce or spam rates risk domain reputation damage."}
          </p>
          <div className="flex items-center gap-4 pt-1">
            <span className="text-xs text-muted-foreground">
              7d: <span className="text-foreground font-medium">{last7.sent} sent</span>
            </span>
            <span className="text-xs text-muted-foreground">
              30d: <span className="text-foreground font-medium">{last30.sent} sent</span>
            </span>
            <span className="text-xs text-muted-foreground">
              Mode: <span className="text-foreground font-medium">{server.deliveryType}</span>
            </span>
          </div>
        </div>
      </div>

      {/* Stat cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        <StatCard
          label="Bounce Rate" icon={AlertTriangle}
          value={`${last30.bounceRate}%`}
          sub={`${last30.bounced} bounced of ${last30.sent} sent (30d)`}
          highlight={bounceHighlight}
        />
        <StatCard
          label="Spam Complaints" icon={MessageSquareX}
          value={last30.spamComplaints}
          sub={`${last30.spamRate}% complaint rate (30d)`}
          highlight={spamHighlight}
        />
        <StatCard
          label="Open Rate" icon={Mail}
          value={`${last30.openRate}%`}
          sub={`${last30.uniqueOpens} unique opens (30d)`}
          highlight={openHighlight}
        />
        <StatCard
          label="Total Opens" icon={TrendingUp}
          value={last30.opens}
          sub={`${last7.opens} in last 7 days`}
        />
        <StatCard
          label="Link Clicks" icon={MousePointerClick}
          value={last30.clicks}
          sub="Total tracked clicks (30d)"
        />
        <StatCard
          label="SMTP Errors" icon={Zap}
          value={last30.smtpErrors}
          sub="API errors (30d)"
          highlight={last30.smtpErrors > 0 ? "warn" : "good"}
        />
      </div>

      {/* Daily chart */}
      <div className="rounded-xl border border-border/50 bg-card/30 p-5 space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Activity — last 14 days</span>
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-1.5"><div className="w-2.5 h-2.5 rounded-sm bg-blue-500/70" /><span className="text-xs text-muted-foreground">Opens</span></div>
            <div className="flex items-center gap-1.5"><div className="w-2.5 h-2.5 rounded-sm bg-red-500/70" /><span className="text-xs text-muted-foreground">Bounces</span></div>
          </div>
        </div>
        <ResponsiveContainer width="100%" height={120}>
          <BarChart data={daily} barSize={14} barGap={2}>
            <XAxis
              dataKey="date"
              tickFormatter={shortDate}
              tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }}
              axisLine={false} tickLine={false}
              interval={1}
            />
            <Tooltip content={<CustomTooltip />} cursor={{ fill: "rgba(255,255,255,0.03)" }} />
            <Bar dataKey="opens" name="opens" radius={[2, 2, 0, 0]}>
              {daily.map((_, i) => <Cell key={i} fill="rgba(59,130,246,0.65)" />)}
            </Bar>
            <Bar dataKey="bounces" name="bounces" radius={[2, 2, 0, 0]}>
              {daily.map((_, i) => <Cell key={i} fill="rgba(239,68,68,0.65)" />)}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>

      {/* Config strip */}
      <div className="rounded-xl border border-border/50 bg-card/30 p-4 flex flex-wrap gap-4">
        <div>
          <div className="text-[10px] text-muted-foreground uppercase tracking-wider mb-0.5">Open Tracking</div>
          <div className={`text-xs font-medium ${server.trackOpens ? "text-emerald-400" : "text-amber-400"}`}>
            {server.trackOpens ? "Enabled" : "Disabled"}
          </div>
        </div>
        <div>
          <div className="text-[10px] text-muted-foreground uppercase tracking-wider mb-0.5">Link Tracking</div>
          <div className={`text-xs font-medium ${server.trackLinks === "None" ? "text-amber-400" : "text-emerald-400"}`}>
            {server.trackLinks === "None" ? "Disabled" : server.trackLinks}
          </div>
        </div>
        <div>
          <div className="text-[10px] text-muted-foreground uppercase tracking-wider mb-0.5">Inbound Domain</div>
          <div className="text-xs font-medium text-foreground">{server.inboundDomain}</div>
        </div>
        <div>
          <div className="text-[10px] text-muted-foreground uppercase tracking-wider mb-0.5">Server</div>
          <div className="text-xs font-medium text-foreground">{server.name}</div>
        </div>
      </div>
    </div>
  )
}
