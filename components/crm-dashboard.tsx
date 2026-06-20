"use client"

import { useEffect, useState } from "react"
import { useCRM, PIPELINE_STAGES } from "@/lib/crm-context"
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer,
  AreaChart, Area, PieChart, Pie, Cell, FunnelChart, Funnel, LabelList,
} from "recharts"
import { TrendingUp, DollarSign, Users, CheckSquare, FileText, Mail } from "lucide-react"

// ── Palette ───────────────────────────────────────────────────────────────────
const STAGE_COLORS: Record<string, string> = {
  lead:        "#3b82f6",
  qualified:   "#8b5cf6",
  proposal:    "#f59e0b",
  negotiation: "#f97316",
  closed:      "#22c55e",
}

const PROPOSAL_COLORS: Record<string, string> = {
  draft:    "#6b7280",
  sent:     "#3b82f6",
  viewed:   "#8b5cf6",
  accepted: "#22c55e",
  declined: "#ef4444",
}

const WORKSPACE_COLORS = ["#3b82f6", "#8b5cf6", "#f59e0b", "#22c55e"]

// ── Metric Card ───────────────────────────────────────────────────────────────
function KPI({ label, value, sub, icon: Icon, accent = "text-foreground" }: {
  label: string
  value: string | number
  sub?: string
  icon: React.ElementType
  accent?: string
}) {
  return (
    <div className="rounded-xl border border-border bg-card p-5">
      <div className="flex items-center justify-between mb-3">
        <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{label}</span>
        <Icon className="h-4 w-4 text-muted-foreground" />
      </div>
      <div className={`text-2xl font-bold ${accent}`}>{value}</div>
      {sub && <div className="text-xs text-muted-foreground mt-1">{sub}</div>}
    </div>
  )
}

// ── Chart Card wrapper ────────────────────────────────────────────────────────
function ChartCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-border bg-card p-5">
      <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-4">{title}</h3>
      {children}
    </div>
  )
}

// ── Contact growth: last 8 weeks ──────────────────────────────────────────────
function useContactGrowth(contacts: ReturnType<typeof useCRM>["contacts"]) {
  return (() => {
    const now = new Date()
    const weeks: { week: string; count: number }[] = []
    for (let i = 7; i >= 0; i--) {
      const start = new Date(now)
      start.setDate(now.getDate() - i * 7 - 6)
      const end = new Date(now)
      end.setDate(now.getDate() - i * 7)
      const label = `W${8 - i}`
      const count = contacts.filter(c => {
        const d = new Date(c.createdAt || "")
        return d >= start && d <= end
      }).length
      weeks.push({ week: label, count })
    }
    return weeks
  })()
}

// ── Proposals state ───────────────────────────────────────────────────────────
interface ProposalSummary { status: string; count: number }

// ── Email activity count ──────────────────────────────────────────────────────
interface EmailStats { total: number; inbound: number; outbound: number }

// ── Revenue Summary ───────────────────────────────────────────────────────────
interface RevenueSummary {
  total_pipeline_value_cents: number
  total_collected_cents: number
  total_outstanding_cents: number
  active_retainer_count: number
  monthly_retainer_cents: number
  proposals_accepted: number
  proposals_total: number
  invoices_outstanding_cents: number
  invoices_paid_cents: number
  stripe_collected_cents: number
  stripe_refunded_cents: number
  stripe_mrr_cents: number
  last_synced_at: string | null
}

function RevenueSummaryPanel() {
  const [data, setData] = useState<RevenueSummary | null>(null)

  useEffect(() => {
    fetch('/api/dashboard/revenue-summary')
      .then(r => r.json())
      .then(setData)
      .catch(() => {})
  }, [])

  function fmt(cents: number): string {
    if (cents >= 100000) return `$${(cents / 100000).toFixed(1)}K`
    return `$${(cents / 100).toLocaleString('en-US', { minimumFractionDigits: 0 })}`
  }

  if (!data) return null

  const acceptance_rate = data.proposals_total > 0
    ? Math.round((data.proposals_accepted / data.proposals_total) * 100)
    : 0

  const displayCollected = data.stripe_collected_cents > 0 ? data.stripe_collected_cents : data.total_collected_cents
  const displayMRR = data.stripe_mrr_cents > 0 ? data.stripe_mrr_cents : data.monthly_retainer_cents

  return (
    <div className="col-span-2 lg:col-span-4">
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-sm font-semibold text-foreground">Revenue</h3>
        <div className="flex items-center gap-3">
          <span className="text-xs text-muted-foreground">{data.proposals_accepted}/{data.proposals_total} proposals accepted ({acceptance_rate}%)</span>
          {data.last_synced_at && (
            <span className="text-[10px] text-muted-foreground/60">
              Stripe: {new Date(data.last_synced_at).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}
            </span>
          )}
        </div>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="p-4 rounded-xl bg-card border border-border/50">
          <p className="text-xs text-muted-foreground mb-1">Pipeline Value</p>
          <p className="text-xl font-bold">{fmt(data.total_pipeline_value_cents)}</p>
          <p className="text-[10px] text-muted-foreground mt-0.5">all active proposals</p>
        </div>
        <div className="p-4 rounded-xl bg-card border border-border/50">
          <p className="text-xs text-muted-foreground mb-1">Collected</p>
          <p className="text-xl font-bold text-emerald-600 dark:text-emerald-400">{fmt(displayCollected)}</p>
          <p className="text-[10px] text-muted-foreground mt-0.5">
            {data.stripe_collected_cents > 0 ? 'via Stripe' : 'deposits received'}
          </p>
        </div>
        <div className="p-4 rounded-xl bg-card border border-border/50">
          <p className="text-xs text-muted-foreground mb-1">Outstanding</p>
          <p className="text-xl font-bold text-amber-600 dark:text-amber-400">{fmt(data.total_outstanding_cents)}</p>
          <p className="text-[10px] text-muted-foreground mt-0.5">
            {data.invoices_outstanding_cents > 0 ? `${fmt(data.invoices_outstanding_cents)} invoiced` : 'balance owed'}
          </p>
        </div>
        <div className="p-4 rounded-xl bg-card border border-border/50">
          <p className="text-xs text-muted-foreground mb-1">Monthly Retainer</p>
          <p className="text-xl font-bold text-purple-600 dark:text-purple-400">
            {displayMRR > 0 ? fmt(displayMRR) : '—'}
          </p>
          <p className="text-[10px] text-muted-foreground mt-0.5">
            {data.stripe_mrr_cents > 0 ? 'active subscriptions' : data.active_retainer_count > 0 ? `${data.active_retainer_count} active` : 'no retainers'}
          </p>
        </div>
      </div>
    </div>
  )
}

// ── Main Dashboard ────────────────────────────────────────────────────────────
export function CrmDashboard() {
  const { contacts, pipeline, tasks } = useCRM()
  const [proposals, setProposals] = useState<ProposalSummary[]>([])
  const [emailStats, setEmailStats] = useState<EmailStats | null>(null)
  const [loadingProposals, setLoadingProposals] = useState(true)

  // Load proposal status counts
  useEffect(() => {
    fetch("/api/dashboard/proposals-summary")
      .then(r => r.json())
      .then(d => { if (d.data) setProposals(d.data) })
      .catch(() => {})
      .finally(() => setLoadingProposals(false))
  }, [])

  // Load email stats
  useEffect(() => {
    fetch("/api/dashboard/email-stats")
      .then(r => r.json())
      .then(d => { if (d.data) setEmailStats(d.data) })
      .catch(() => {})
  }, [])

  // ── KPI calculations ────────────────────────────────────────────────────────
  const pipelineValue = pipeline.reduce((s, p) => s + (p.dealValue || 0), 0)
  const weightedValue = pipeline.reduce((s, p) => {
    const weights: Record<string, number> = { lead: 0.1, qualified: 0.25, proposal: 0.5, negotiation: 0.75, closed: 1 }
    return s + (p.dealValue || 0) * (weights[p.stage] ?? 0)
  }, 0)
  const overdueTasks = tasks.filter(t => !t.completed && t.dueDate && new Date(t.dueDate) < new Date()).length
  const openTasks = tasks.filter(t => !t.completed).length

  // ── Pipeline funnel data ────────────────────────────────────────────────────
  const funnelData = PIPELINE_STAGES.map(stage => ({
    name: stage.charAt(0).toUpperCase() + stage.slice(1),
    value: pipeline.filter(p => p.stage === stage).length,
    fill: STAGE_COLORS[stage],
  }))

  // ── Pipeline value by stage (bar) ──────────────────────────────────────────
  const stageValueData = PIPELINE_STAGES.map(stage => ({
    stage: stage.charAt(0).toUpperCase() + stage.slice(1),
    value: Math.round(pipeline.filter(p => p.stage === stage).reduce((s, p) => s + (p.dealValue || 0), 0)),
    fill: STAGE_COLORS[stage],
  })).filter(d => d.value > 0)

  // ── Workspace distribution ─────────────────────────────────────────────────
  const wsMap: Record<string, number> = {}
  contacts.forEach(c => { wsMap[c.workspace] = (wsMap[c.workspace] || 0) + 1 })
  const wsData = Object.entries(wsMap).map(([name, value]) => ({ name, value }))

  // ── Contact growth ─────────────────────────────────────────────────────────
  const growthData = useContactGrowth(contacts)

  // ── Proposal donut ─────────────────────────────────────────────────────────
  const proposalDonut = proposals.map(p => ({
    name: p.status.charAt(0).toUpperCase() + p.status.slice(1),
    value: p.count,
    fill: PROPOSAL_COLORS[p.status] ?? "#6b7280",
  }))
  const totalProposals = proposals.reduce((s, p) => s + p.count, 0)
  const acceptedProposals = proposals.find(p => p.status === "accepted")?.count ?? 0

  // ── Task bar ───────────────────────────────────────────────────────────────
  const taskData = [
    { name: "Overdue",    value: overdueTasks,         fill: "#ef4444" },
    { name: "Due 7d",     value: tasks.filter(t => !t.completed && t.dueDate && (() => { const d = new Date(t.dueDate!); const now = new Date(); return d >= now && d <= new Date(now.getTime() + 7 * 86400000) })()).length, fill: "#f59e0b" },
    { name: "Completed",  value: tasks.filter(t => t.completed).length, fill: "#22c55e" },
  ]

  return (
    <div className="flex-1 overflow-y-auto p-6 space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold text-foreground">Dashboard</h2>
        <span className="text-xs text-muted-foreground">
          {new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })}
        </span>
      </div>

      {/* KPI row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <RevenueSummaryPanel />
        <KPI
          label="Pipeline Value"
          value={`$${pipelineValue.toLocaleString()}`}
          sub={`$${Math.round(weightedValue).toLocaleString()} weighted`}
          icon={DollarSign}
          accent="text-blue-400"
        />
        <KPI
          label="Contacts"
          value={contacts.length}
          sub={`${contacts.filter(c => c.status === "active").length} active`}
          icon={Users}
        />
        <KPI
          label="Proposals"
          value={totalProposals}
          sub={totalProposals > 0 ? `${Math.round((acceptedProposals / totalProposals) * 100)}% accepted` : "none yet"}
          icon={FileText}
          accent={acceptedProposals > 0 ? "text-emerald-400" : "text-foreground"}
        />
        <KPI
          label="Open Tasks"
          value={openTasks}
          sub={overdueTasks > 0 ? `${overdueTasks} overdue` : "none overdue"}
          icon={CheckSquare}
          accent={overdueTasks > 0 ? "text-amber-400" : "text-foreground"}
        />
      </div>

      {/* Email stats row (only shown when data exists) */}
      {emailStats && (
        <div className="grid grid-cols-3 gap-4">
          <KPI label="Emails Tracked" value={emailStats.total} icon={Mail} />
          <KPI label="Inbound" value={emailStats.inbound} icon={Mail} accent="text-blue-400" />
          <KPI label="Outbound" value={emailStats.outbound} icon={Mail} accent="text-violet-400" />
        </div>
      )}

      {/* Row 2: Pipeline funnel + value by stage */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <ChartCard title="Pipeline Funnel">
          <ResponsiveContainer width="100%" height={220}>
            <FunnelChart>
              <Tooltip
                contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: 8 }}
                labelStyle={{ color: "hsl(var(--foreground))" }}
                itemStyle={{ color: "hsl(var(--muted-foreground))" }}
              />
              <Funnel dataKey="value" data={funnelData} isAnimationActive>
                <LabelList position="center" fill="white" fontSize={11} fontWeight={600}
                  formatter={(v: number, entry: any) => `${entry?.name ?? ""} (${v})`}
                />
              </Funnel>
            </FunnelChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Deal Value by Stage">
          {stageValueData.length > 0 ? (
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={stageValueData} barCategoryGap="30%">
                <XAxis dataKey="stage" tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }} axisLine={false} tickLine={false}
                  tickFormatter={v => `$${(v / 1000).toFixed(0)}k`} />
                <Tooltip
                  contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: 8 }}
                  labelStyle={{ color: "hsl(var(--foreground))" }}
                  formatter={(v: number) => [`$${v.toLocaleString()}`, "Value"]}
                />
                <Bar dataKey="value" radius={[4, 4, 0, 0]}>
                  {stageValueData.map((entry, i) => <Cell key={i} fill={entry.fill} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <div className="flex items-center justify-center h-[220px] text-sm text-muted-foreground">No deal values set</div>
          )}
        </ChartCard>
      </div>

      {/* Row 3: Contact growth + proposals donut */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <ChartCard title="Contact Growth (8 weeks)">
          <ResponsiveContainer width="100%" height={200}>
            <AreaChart data={growthData}>
              <defs>
                <linearGradient id="contactGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.3} />
                  <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
                </linearGradient>
              </defs>
              <XAxis dataKey="week" tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }} axisLine={false} tickLine={false} allowDecimals={false} />
              <Tooltip
                contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: 8 }}
                labelStyle={{ color: "hsl(var(--foreground))" }}
              />
              <Area type="monotone" dataKey="count" stroke="#3b82f6" fill="url(#contactGrad)" strokeWidth={2} dot={{ fill: "#3b82f6", r: 3 }} />
            </AreaChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Proposals by Status">
          {!loadingProposals && proposalDonut.length > 0 ? (
            <div className="flex items-center gap-4">
              <ResponsiveContainer width="50%" height={200}>
                <PieChart>
                  <Pie data={proposalDonut} cx="50%" cy="50%" innerRadius={55} outerRadius={80}
                    dataKey="value" paddingAngle={2}>
                    {proposalDonut.map((entry, i) => <Cell key={i} fill={entry.fill} />)}
                  </Pie>
                  <Tooltip
                    contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: 8 }}
                    labelStyle={{ color: "hsl(var(--foreground))" }}
                  />
                </PieChart>
              </ResponsiveContainer>
              <div className="flex-1 space-y-2">
                {proposalDonut.map(d => (
                  <div key={d.name} className="flex items-center justify-between text-sm">
                    <div className="flex items-center gap-2">
                      <div className="w-2.5 h-2.5 rounded-full" style={{ background: d.fill }} />
                      <span className="text-muted-foreground">{d.name}</span>
                    </div>
                    <span className="font-medium text-foreground">{d.value}</span>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-center h-[200px] text-sm text-muted-foreground">
              {loadingProposals ? "Loading..." : "No proposals yet"}
            </div>
          )}
        </ChartCard>
      </div>

      {/* Row 4: Tasks + Workspace distribution */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <ChartCard title="Tasks Overview">
          <ResponsiveContainer width="100%" height={160}>
            <BarChart data={taskData} layout="vertical" barCategoryGap="30%">
              <XAxis type="number" tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }} axisLine={false} tickLine={false} allowDecimals={false} />
              <YAxis type="category" dataKey="name" tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }} axisLine={false} tickLine={false} width={72} />
              <Tooltip
                contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: 8 }}
                labelStyle={{ color: "hsl(var(--foreground))" }}
              />
              <Bar dataKey="value" radius={[0, 4, 4, 0]}>
                {taskData.map((entry, i) => <Cell key={i} fill={entry.fill} />)}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Contacts by Workspace">
          <div className="space-y-3 pt-1">
            {wsData.map((ws, i) => (
              <div key={ws.name} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-muted-foreground">{ws.name}</span>
                  <span className="font-medium text-foreground">{ws.value}</span>
                </div>
                <div className="w-full h-1.5 bg-secondary rounded-full overflow-hidden">
                  <div
                    className="h-full rounded-full"
                    style={{ width: `${(ws.value / Math.max(...wsData.map(w => w.value))) * 100}%`, background: WORKSPACE_COLORS[i % WORKSPACE_COLORS.length] }}
                  />
                </div>
              </div>
            ))}
          </div>
        </ChartCard>
      </div>
    </div>
  )
}
