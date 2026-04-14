"use client"

import { useCRM, PIPELINE_STAGES } from "@/lib/crm-context"
import { BarChart3, Users, Inbox, CheckSquare, TrendingUp, DollarSign } from "lucide-react"

function MetricCard({ label, value, sub, icon: Icon }: { label: string; value: string | number; sub?: string; icon: typeof Users }) {
  return (
    <div className="p-4 rounded-lg bg-card border border-border">
      <div className="flex items-center justify-between mb-3">
        <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider">{label}</span>
        <Icon className="h-4 w-4 text-muted-foreground" />
      </div>
      <div className="flex items-end gap-2">
        <span className="text-2xl font-semibold text-foreground">{value}</span>
        {sub && <span className="text-xs text-muted-foreground mb-1">{sub}</span>}
      </div>
    </div>
  )
}

function BarChartSimple({ data, title }: { data: { label: string; value: number; color: string }[]; title: string }) {
  const max = Math.max(...data.map((d) => d.value), 1)
  return (
    <div className="p-4 rounded-lg bg-card border border-border">
      <h4 className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-4">{title}</h4>
      <div className="space-y-3">
        {data.map((item) => (
          <div key={item.label} className="space-y-1">
            <div className="flex items-center justify-between text-xs">
              <span className="text-muted-foreground capitalize">{item.label}</span>
              <span className="text-foreground font-medium">{item.value}</span>
            </div>
            <div className="w-full h-2 bg-secondary rounded-full overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-500"
                style={{ width: `${(item.value / max) * 100}%`, backgroundColor: item.color }}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

const STAGE_COLORS: Record<string, string> = {
  lead:        "#3b82f6",
  qualified:   "#8b5cf6",
  proposal:    "#f59e0b",
  negotiation: "#f97316",
  closed:      "#10b981",
}

const SOURCE_COLORS: Record<string, string> = {
  website:     "#3b82f6",
  referral:    "#10b981",
  manual:      "#6b7280",
  mailboxford: "#8b5cf6",
  import:      "#f59e0b",
  fin_ai:      "#ec4899",
  other:       "#9ca3af",
}

const WORKSPACE_COLORS: Record<string, string> = {
  "Real Estate":   "#3b82f6",
  "Consulting":    "#8b5cf6",
  "Product":       "#f59e0b",
  "GravitasIndex": "#10b981",
}

function fmt(n: number): string {
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(1)}M`
  if (n >= 1_000) return `$${(n / 1_000).toFixed(0)}K`
  return `$${n.toLocaleString()}`
}

export function AnalyticsView() {
  const { contacts, inbox, tasks, pipeline } = useCRM()

  const completedTasks = tasks.filter((t) => t.completed).length
  const openTasks = tasks.length - completedTasks
  const opportunityCount = contacts.filter((c) => c.gravitasScore === "opportunity").length
  const totalPipelineValue = pipeline.reduce((sum, p) => sum + (p.dealValue || 0), 0)
  const activeContacts = contacts.filter((c) => c.status === "active").length

  // Pipeline by stage (using actual PIPELINE_STAGES)
  const pipelineData = PIPELINE_STAGES.map(stage => ({
    label: stage,
    value: pipeline.filter((p) => p.stage === stage).length,
    color: STAGE_COLORS[stage] || "#6b7280",
  }))

  // Inbox by classification
  const classificationData = [
    { label: "Opportunity", value: inbox.filter((i) => i.classification === "opportunity").length, color: "#10b981" },
    { label: "Reputation",  value: inbox.filter((i) => i.classification === "reputation").length,  color: "#3b82f6" },
    { label: "Risk",        value: inbox.filter((i) => i.classification === "risk").length,        color: "#ef4444" },
    { label: "Noise",       value: inbox.filter((i) => i.classification === "noise").length,       color: "#6b7280" },
  ]

  // Contacts by workspace
  const workspaceMap: Record<string, number> = {}
  contacts.forEach(c => { workspaceMap[c.workspace] = (workspaceMap[c.workspace] || 0) + 1 })
  const workspaceData = Object.entries(workspaceMap)
    .sort((a, b) => b[1] - a[1])
    .map(([label, value]) => ({ label, value, color: WORKSPACE_COLORS[label] || "#6b7280" }))

  // Contacts by source
  const sourceMap: Record<string, number> = {}
  contacts.forEach(c => { if (c.source) sourceMap[c.source] = (sourceMap[c.source] || 0) + 1 })
  const sourceData = Object.entries(sourceMap)
    .sort((a, b) => b[1] - a[1])
    .map(([label, value]) => ({ label, value, color: SOURCE_COLORS[label] || "#9ca3af" }))

  if (contacts.length === 0 && inbox.length === 0 && tasks.length === 0) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center gap-3">
        <div className="w-16 h-16 rounded-full bg-secondary flex items-center justify-center">
          <BarChart3 className="h-8 w-8 text-muted-foreground" />
        </div>
        <h3 className="text-lg font-semibold text-foreground">No data yet</h3>
        <p className="text-sm text-muted-foreground">Analytics will appear once activity begins.</p>
      </div>
    )
  }

  return (
    <div className="flex-1 overflow-y-auto p-6 space-y-6">
      {/* KPI row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricCard label="Total Contacts"  value={contacts.length}      sub={`${activeContacts} active`} icon={Users} />
        <MetricCard label="Pipeline Value"  value={fmt(totalPipelineValue)} sub={`${pipeline.length} deals`} icon={DollarSign} />
        <MetricCard label="Open Tasks"      value={openTasks}             sub={`${completedTasks} done`}    icon={CheckSquare} />
        <MetricCard label="Gravitas Opps"   value={opportunityCount}      sub="high-intent signals"         icon={TrendingUp} />
      </div>

      {/* Inbox handled summary */}
      {inbox.length > 0 && (
        <div className="p-4 rounded-lg bg-card border border-border flex items-center gap-6">
          <div className="flex items-center gap-2">
            <Inbox className="h-4 w-4 text-muted-foreground" />
            <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Inbox</span>
          </div>
          <div className="flex gap-6 text-sm">
            <span><span className="font-semibold text-foreground">{inbox.length}</span> <span className="text-muted-foreground">total</span></span>
            <span><span className="font-semibold text-foreground">{inbox.filter(i => !i.handled).length}</span> <span className="text-muted-foreground">unhandled</span></span>
            <span><span className="font-semibold text-foreground">{inbox.filter(i => i.handled).length}</span> <span className="text-muted-foreground">handled</span></span>
          </div>
        </div>
      )}

      {/* Charts row 1 */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <BarChartSimple data={pipelineData}       title="Pipeline by Stage" />
        <BarChartSimple data={classificationData}  title="Inbox Classification" />
      </div>

      {/* Charts row 2 */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {workspaceData.length > 0 && (
          <BarChartSimple data={workspaceData} title="Contacts by Workspace" />
        )}
        {sourceData.length > 0 && (
          <BarChartSimple data={sourceData} title="Contact Source Breakdown" />
        )}
      </div>
    </div>
  )
}
