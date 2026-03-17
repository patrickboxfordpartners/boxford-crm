"use client"

import { useCRM } from "@/lib/crm-context"
import { BarChart3, Users, Inbox, CheckSquare, TrendingUp } from "lucide-react"

function MetricCard({ label, value, icon: Icon, trend }: { label: string; value: string | number; icon: typeof Users; trend?: string }) {
  return (
    <div className="p-4 rounded-lg bg-card border border-border">
      <div className="flex items-center justify-between mb-3">
        <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider">{label}</span>
        <Icon className="h-4 w-4 text-muted-foreground" />
      </div>
      <div className="flex items-end gap-2">
        <span className="text-2xl font-semibold text-foreground">{value}</span>
        {trend && (
          <span className="text-xs text-emerald-400 flex items-center gap-0.5 mb-1">
            <TrendingUp className="h-3 w-3" />
            {trend}
          </span>
        )}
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
              <span className="text-muted-foreground">{item.label}</span>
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

export function AnalyticsView() {
  const { contacts, inbox, tasks, buyerPipeline, sellerPipeline } = useCRM()

  const pipeline = [...buyerPipeline, ...sellerPipeline]
  const completedTasks = tasks.filter((t) => t.completed).length
  const opportunityCount = contacts.filter((c) => c.gravitasScore === "opportunity").length

  const classificationData = [
    { label: "Opportunity", value: inbox.filter((i) => i.classification === "opportunity").length, color: "#10b981" },
    { label: "Reputation",  value: inbox.filter((i) => i.classification === "reputation").length,  color: "#3b82f6" },
    { label: "Risk",        value: inbox.filter((i) => i.classification === "risk").length,        color: "#ef4444" },
    { label: "Noise",       value: inbox.filter((i) => i.classification === "noise").length,       color: "#6b7280" },
  ]

  const pipelineData = [
    { label: "Prospect",       value: pipeline.filter((p) => p.stage === "prospect").length,       color: "#3b82f6" },
    { label: "Showing/Listed", value: pipeline.filter((p) => p.stage === "showing" || p.stage === "listed").length, color: "#8b5cf6" },
    { label: "Offer",          value: pipeline.filter((p) => p.stage === "offer").length,          color: "#f59e0b" },
    { label: "Under Contract", value: pipeline.filter((p) => p.stage === "under_contract").length, color: "#10b981" },
    { label: "Closed",         value: pipeline.filter((p) => p.stage === "closed").length,         color: "#6b7280" },
  ]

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
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricCard label="Total Contacts"    value={contacts.length}                          icon={Users} />
        <MetricCard label="Total Inquiries"   value={inbox.length}                             icon={Inbox} />
        <MetricCard label="Tasks Completed"   value={`${completedTasks}/${tasks.length}`}      icon={CheckSquare} />
        <MetricCard label="Gravitas Opps"     value={opportunityCount}                         icon={TrendingUp} />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <BarChartSimple data={classificationData} title="Inquiry Classification" />
        <BarChartSimple data={pipelineData}        title="Pipeline Distribution" />
      </div>
    </div>
  )
}
