"use client"

import { useState } from "react"
import { useCRM } from "@/lib/crm-context"
import { Users, Kanban, CheckSquare, Inbox, BarChart3, Settings, Activity, MessageSquare, Workflow, Heart, FileText, GitMerge, Crosshair, Sparkles, ShieldAlert, Send, TrendingUp, Zap, LayoutDashboard, Landmark, Receipt, ScrollText, ChevronDown } from "lucide-react"
import agentConfig from "@/agent.config"

type NavItem = { id: string; label: string; icon: React.ElementType }

type NavGroup = {
  key: string
  section: string
  items: NavItem[]
  defaultOpen?: boolean
}

const NAV_GROUPS: NavGroup[] = [
  {
    key: "crm",
    section: "CRM",
    defaultOpen: true,
    items: [
      { id: "contacts",    label: "Contacts",    icon: Users },
      { id: "pipeline",    label: "Pipeline",    icon: Kanban },
      { id: "deal-health", label: "Deal Health", icon: ShieldAlert },
      { id: "proposals",   label: "Proposals",   icon: FileText },
      { id: "prospecting", label: "Prospecting", icon: Crosshair },
      { id: "tasks",       label: "Tasks",       icon: CheckSquare },
      { id: "inbox",       label: "Inbox",       icon: Inbox },
    ],
  },
  {
    key: "finance",
    section: "Finance",
    defaultOpen: false,
    items: [
      { id: "finance",   label: "Finance",   icon: Landmark },
      { id: "invoices",  label: "Invoices",  icon: Receipt },
      { id: "contracts", label: "Contracts", icon: ScrollText },
    ],
  },
  {
    key: "insights",
    section: "Insights",
    defaultOpen: false,
    items: [
      { id: "analytics",         label: "Analytics",      icon: BarChart3 },
      { id: "performance",       label: "Performance",    icon: TrendingUp },
      { id: "pipeline-velocity", label: "Velocity",       icon: Zap },
      { id: "deliverability",    label: "Deliverability", icon: Send },
      { id: "referrals",         label: "Referrals",      icon: GitMerge },
    ],
  },
  {
    key: "agent",
    section: "Agent Tools",
    defaultOpen: false,
    items: [
      { id: "agent-performance", label: "Performance",   icon: BarChart3 },
      { id: "agent-activity",    label: "Activity Feed", icon: Activity },
      { id: "conversation",      label: "Conversation",  icon: MessageSquare },
      { id: "workflow-builder",  label: "Workflows",     icon: Workflow },
      { id: "agent-health",      label: "Health",        icon: Heart },
    ],
  },
]

function NavButton({ item, isActive, onClick, badge }: {
  item: NavItem
  isActive: boolean
  onClick: () => void
  badge?: number
}) {
  const Icon = item.icon
  return (
    <button
      onClick={onClick}
      className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm transition-all duration-150 ${
        isActive
          ? "bg-primary/10 text-foreground font-medium ring-1 ring-primary/20 shadow-sm"
          : "text-muted-foreground hover:bg-secondary/50 hover:text-foreground"
      }`}
      style={isActive ? { backgroundColor: agentConfig.accentColor + "18", color: "inherit" } : {}}
    >
      <Icon
        className="h-4 w-4 shrink-0 transition-colors"
        style={isActive ? { color: agentConfig.accentColor } : {}}
      />
      <span>{item.label}</span>
      {badge != null && badge > 0 && (
        <span className="ml-auto text-[10px] font-semibold px-1.5 py-0.5 rounded-md bg-destructive/90 text-destructive-foreground">
          {badge}
        </span>
      )}
    </button>
  )
}

function AccordionGroup({
  group,
  activePage,
  onNav,
  badge,
}: {
  group: NavGroup
  activePage: string
  onNav: (id: string) => void
  badge?: (id: string) => number | undefined
}) {
  const hasActive = group.items.some(i => i.id === activePage)
  const [open, setOpen] = useState(group.defaultOpen || hasActive)
  const [prevHasActive, setPrevHasActive] = useState(hasActive)

  if (hasActive !== prevHasActive) {
    setPrevHasActive(hasActive)
    if (hasActive) setOpen(true)
  }

  return (
    <div>
      <button
        onClick={() => setOpen(v => !v)}
        className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-md group transition-colors hover:bg-secondary/30"
      >
        <span className="text-[10px] font-semibold text-muted-foreground/60 uppercase tracking-wider group-hover:text-muted-foreground/80 transition-colors">
          {group.section}
        </span>
        <ChevronDown
          className={`h-3 w-3 text-muted-foreground/40 transition-transform duration-200 ${open ? "rotate-0" : "-rotate-90"}`}
        />
      </button>
      {open && (
        <div className="mt-0.5 space-y-0.5">
          {group.items.map(item => (
            <NavButton
              key={item.id}
              item={item}
              isActive={activePage === item.id}
              onClick={() => onNav(item.id)}
              badge={badge?.(item.id)}
            />
          ))}
        </div>
      )}
    </div>
  )
}

export function Sidebar() {
  const { activePage, setActivePage, inbox } = useCRM()
  const unhandled = inbox.filter(i => !i.handled).length

  function badgeFor(id: string) {
    return id === "inbox" ? (unhandled > 0 ? unhandled : undefined) : undefined
  }

  return (
    <aside className="w-52 border-r border-border bg-card/30 backdrop-blur-sm flex flex-col shrink-0">
      {/* Workspace pill */}
      <div className="px-3 py-3 border-b border-border/50">
        <div className="flex items-center gap-2 px-2.5 py-2 rounded-lg bg-secondary/50 border border-border/50">
          <span
            className="w-2 h-2 rounded-full shrink-0"
            style={{ backgroundColor: agentConfig.accentColor }}
          />
          <span className="text-xs font-semibold text-foreground/90 uppercase tracking-wider truncate">
            {agentConfig.name}
          </span>
        </div>
      </div>

      <nav className="flex-1 px-2 py-2 overflow-y-auto">
        {/* Command center — always visible, no section label */}
        <NavButton
          item={{ id: "command-center", label: "Command Center", icon: LayoutDashboard }}
          isActive={activePage === "command-center"}
          onClick={() => setActivePage("command-center")}
        />
        <NavButton
          item={{ id: "ask", label: "Ask Copilot", icon: Sparkles }}
          isActive={activePage === "ask"}
          onClick={() => setActivePage("ask")}
        />

        {/* Accordion groups */}
        <div className="mt-2 space-y-1">
          {NAV_GROUPS.map(group => (
            <AccordionGroup
              key={group.key}
              group={group}
              activePage={activePage}
              onNav={setActivePage}
              badge={badgeFor}
            />
          ))}
        </div>
      </nav>

      {/* Settings pinned at bottom */}
      <div className="px-2 pb-3 pt-1 border-t border-border/50">
        <NavButton
          item={{ id: "settings", label: "Settings", icon: Settings }}
          isActive={activePage === "settings"}
          onClick={() => setActivePage("settings")}
        />
      </div>
    </aside>
  )
}
