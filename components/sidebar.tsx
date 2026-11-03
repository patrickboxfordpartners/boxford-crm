"use client"

import { useState, useEffect } from "react"
import { usePathname } from "next/navigation"
import Link from "next/link"
import { useCRM } from "@/lib/crm-context"
import { Users, Kanban, CheckSquare, Inbox, BarChart3, Settings, FileText, GitMerge, Crosshair, ShieldAlert, LayoutDashboard, Landmark, Receipt, ScrollText, ChevronDown, AlertCircle, Home, Cpu, Map } from "lucide-react"
import agentConfig from "@/agent.config"

type NavItem = { id: string; label: string; icon: React.ElementType; href: string }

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
      { id: "home",       label: "Home",       icon: Home,       href: "/home" },
      { id: "contacts",    label: "Contacts",    icon: Users,      href: "/contacts" },
      { id: "pipeline",    label: "Pipeline",    icon: Kanban,     href: "/pipeline" },
      { id: "deal-health", label: "Deal Health", icon: ShieldAlert, href: "/deal-health" },
      { id: "proposals",   label: "Proposals",   icon: FileText,   href: "/proposals" },
      { id: "prospecting", label: "Prospecting", icon: Crosshair,  href: "/prospecting" },
      { id: "lead-intelligence", label: "Lead Intelligence", icon: Cpu, href: "/lead-intelligence" },
      { id: "map",         label: "Map",         icon: Map,         href: "/map" },
      { id: "tasks",       label: "Tasks",       icon: CheckSquare, href: "/tasks" },
      { id: "inbox",       label: "Inbox",       icon: Inbox,      href: "/inbox" },
    ],
  },
  {
    key: "finance",
    section: "Finance",
    defaultOpen: false,
    items: [
      { id: "finance",   label: "Finance",   icon: Landmark,    href: "/finance" },
      { id: "invoices",  label: "Invoices",  icon: Receipt,     href: "/invoices" },
      { id: "contracts", label: "Contracts", icon: ScrollText,  href: "/contracts" },
      { id: "unmatched-payments", label: "Unmatched", icon: AlertCircle, href: "/unmatched-payments" },
    ],
  },
  {
    key: "insights",
    section: "Insights",
    defaultOpen: false,
    items: [
      { id: "dashboard", label: "Dashboard", icon: LayoutDashboard, href: "/dashboard" },
      { id: "analytics", label: "Analytics", icon: BarChart3,       href: "/analytics" },
      { id: "referrals", label: "Referrals", icon: GitMerge,        href: "/referrals" },
    ],
  },
]

function NavLink({ item, isActive, badge }: {
  item: NavItem
  isActive: boolean
  badge?: number
}) {
  const Icon = item.icon
  return (
    <Link
      href={item.href}
      className={`w-full flex items-center gap-3 px-3 min-h-10 py-2 rounded-lg text-sm transition-all duration-150 ${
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
        <span className="ml-auto text-[11px] font-semibold px-1.5 py-0.5 rounded-md bg-destructive/90 text-destructive-foreground">
          {badge}
        </span>
      )}
    </Link>
  )
}

function AccordionGroup({
  group,
  activeId,
  badge,
}: {
  group: NavGroup
  activeId: string | null
  badge?: (id: string) => number | undefined
}) {
  const hasActive = group.items.some(i => i.id === activeId)
  const [open, setOpen] = useState(() => !!(group.defaultOpen || hasActive))

  useEffect(() => {
    if (hasActive) setOpen(true)
  }, [hasActive])

  return (
    <div>
      <button
        onClick={() => setOpen(v => !v)}
        aria-expanded={open}
        className="w-full flex items-center justify-between px-2.5 py-2 rounded-md group transition-colors hover:bg-secondary/30"
      >
        <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider group-hover:text-foreground transition-colors">
          {group.section}
        </span>
        <ChevronDown
          className={`h-3 w-3 text-muted-foreground/40 transition-transform duration-200 ${open ? "rotate-0" : "-rotate-90"}`}
        />
      </button>
      {open && (
        <div className="mt-0.5 space-y-0.5">
          {group.items.map(item => (
            <NavLink
              key={item.id}
              item={item}
              isActive={activeId === item.id}
              badge={badge?.(item.id)}
            />
          ))}
        </div>
      )}
    </div>
  )
}

function pathToId(pathname: string): string | null {
  const segment = pathname.split("/").filter(Boolean)[0]
  return segment || null
}

export function Sidebar() {
  const pathname = usePathname()
  const { inbox } = useCRM()
  const activeId = pathToId(pathname)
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
        <div className="space-y-1">
          {NAV_GROUPS.map(group => (
            <AccordionGroup
              key={group.key}
              group={group}
              activeId={activeId}
              badge={badgeFor}
            />
          ))}
        </div>
      </nav>

      {/* Settings pinned at bottom */}
      <div className="px-2 pb-3 pt-1 border-t border-border/50">
        <NavLink
          item={{ id: "settings", label: "Settings", icon: Settings, href: "/settings" }}
          isActive={activeId === "settings"}
        />
      </div>
    </aside>
  )
}
