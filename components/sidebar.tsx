"use client"

import { useCRM } from "@/lib/crm-context"
import { Users, Kanban, CheckSquare, Inbox, BarChart3, Settings, Activity, Cpu, MessageSquare, Workflow, TestTube, Heart, FileText, GitMerge, Crosshair, Sparkles, ShieldAlert, Send, TrendingUp, Zap, LayoutDashboard } from "lucide-react"
import agentConfig from "@/agent.config"

const NAV_ITEMS = [
  { id: "command-center", label: "Command Center", icon: LayoutDashboard },
  { id: "contacts",    label: "Contacts",    icon: Users },
  { id: "pipeline",    label: "Pipeline",    icon: Kanban },
  { id: "deal-health", label: "Deal Health", icon: ShieldAlert },
  { id: "proposals",   label: "Proposals",   icon: FileText },
  { id: "prospecting", label: "Prospecting", icon: Crosshair },
  { id: "tasks",       label: "Tasks",       icon: CheckSquare },
  { id: "inbox",       label: "Inbox",       icon: Inbox },
  { id: "analytics",   label: "Analytics",   icon: BarChart3 },
  { id: "referrals",   label: "Referrals",   icon: GitMerge },
  { id: "deliverability", label: "Deliverability", icon: Send },
  { id: "performance",       label: "Performance",    icon: TrendingUp },
  { id: "pipeline-velocity", label: "Velocity",       icon: Zap },
  { id: "ask",            label: "Ask Copilot",   icon: Sparkles },
  { id: "settings",       label: "Settings",      icon: Settings },
]

const AGENT_NAV_ITEMS = [
  { id: "agent-performance", label: "Performance", icon: BarChart3 },
  { id: "agent-activity",    label: "Activity Feed", icon: Activity },
  { id: "conversation",      label: "Conversation", icon: MessageSquare },
  { id: "workflow-builder",  label: "Workflows", icon: Workflow },
  { id: "agent-health",      label: "Health", icon: Heart },
]

export function Sidebar() {
  const { activePage, setActivePage, inbox } = useCRM()
  const unhandled = inbox.filter(i => !i.handled).length

  return (
    <aside className="w-60 border-r border-border bg-card/30 backdrop-blur-sm flex flex-col shrink-0">
      <div className="px-4 py-4 border-b border-border/50">
        <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-secondary/50 border border-border/50">
          <span
            className="w-2 h-2 rounded-full shrink-0"
            style={{ backgroundColor: agentConfig.accentColor }}
          />
          <span className="text-xs font-semibold text-foreground/90 uppercase tracking-wider truncate">
            {agentConfig.name}
          </span>
        </div>
      </div>

      <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon
          const isActive = activePage === item.id
          return (
            <button
              key={item.id}
              onClick={() => setActivePage(item.id)}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-all duration-150 group ${
                isActive
                  ? "bg-primary/10 text-foreground font-medium ring-1 ring-primary/20 shadow-sm"
                  : "text-muted-foreground hover:bg-secondary/50 hover:text-foreground"
              }`}
              style={isActive ? { backgroundColor: agentConfig.accentColor + '18', color: 'inherit' } : {}}
            >
              <Icon
                className={`h-4 w-4 shrink-0 transition-colors`}
                style={isActive ? { color: agentConfig.accentColor } : {}}
              />
              <span>{item.label}</span>
              {item.id === "inbox" && unhandled > 0 && (
                <span className="ml-auto text-[10px] font-semibold px-2 py-0.5 rounded-md bg-destructive/90 text-destructive-foreground">
                  {unhandled}
                </span>
              )}
            </button>
          )
        })}

        <div className="pt-4 mt-4 border-t border-border/50">
          <div className="px-3 pb-2">
            <span className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">
              Agent Tools
            </span>
          </div>
          {AGENT_NAV_ITEMS.map((item) => {
            const Icon = item.icon
            const isActive = activePage === item.id
            return (
              <button
                key={item.id}
                onClick={() => setActivePage(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-all duration-150 group ${
                  isActive
                    ? "bg-primary/10 text-foreground font-medium ring-1 ring-primary/20 shadow-sm"
                    : "text-muted-foreground hover:bg-secondary/50 hover:text-foreground"
                }`}
                style={isActive ? { backgroundColor: agentConfig.accentColor + '18', color: 'inherit' } : {}}
              >
                <Icon
                  className={`h-4 w-4 shrink-0 transition-colors`}
                  style={isActive ? { color: agentConfig.accentColor } : {}}
                />
                <span>{item.label}</span>
              </button>
            )
          })}
        </div>
      </nav>
    </aside>
  )
}
