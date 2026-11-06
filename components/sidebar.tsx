"use client"

import { useState, useEffect, useRef } from "react"
import { usePathname } from "next/navigation"
import Link from "next/link"
import { useCRM } from "@/lib/crm-context"
import { useNav } from "@/lib/nav-context"
import {
  Users, Kanban, CheckSquare, Inbox, BarChart3, Settings, FileText, GitMerge,
  Crosshair, ShieldAlert, LayoutDashboard, Landmark, Receipt, ScrollText,
  ChevronDown, AlertCircle, Home, Cpu, Map, PanelLeftClose, PanelLeftOpen, X,
  Sparkles, Workflow, Activity, Bot,
} from "lucide-react"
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
    key: "today",
    section: "Today",
    defaultOpen: true,
    items: [
      { id: "home",      label: "Today",     icon: Home,        href: "/home" },
      { id: "contacts",  label: "Contacts",  icon: Users,       href: "/contacts" },
      { id: "pipeline",  label: "Pipeline",  icon: Kanban,      href: "/pipeline" },
      { id: "tasks",     label: "Tasks",     icon: CheckSquare, href: "/tasks" },
      { id: "inbox",     label: "Inbox",     icon: Inbox,       href: "/inbox" },
      { id: "proposals", label: "Proposals", icon: FileText,    href: "/proposals" },
    ],
  },
  {
    key: "relationships",
    section: "Relationships",
    defaultOpen: false,
    items: [
      { id: "prospecting",       label: "Prospecting",       icon: Crosshair,  href: "/prospecting" },
      { id: "lead-intelligence", label: "Lead Intelligence", icon: Cpu,        href: "/lead-intelligence" },
      { id: "deal-health",       label: "Deal Health",       icon: ShieldAlert, href: "/deal-health" },
      { id: "map",               label: "Map",               icon: Map,         href: "/map" },
    ],
  },
  {
    key: "finance",
    section: "Money",
    defaultOpen: false,
    items: [
      { id: "finance",   label: "Finance",   icon: Landmark,   href: "/finance" },
      { id: "invoices",  label: "Invoices",  icon: Receipt,    href: "/invoices" },
      { id: "contracts", label: "Contracts", icon: ScrollText, href: "/contracts" },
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
      { id: "ask",       label: "Ask (read)", icon: Sparkles,       href: "/ask" },
    ],
  },
  {
    key: "system",
    section: "System",
    defaultOpen: false,
    items: [
      { id: "workflow-builder",  label: "Workflows",       icon: Workflow, href: "/workflow-builder" },
      { id: "agent-health",      label: "Agent Health",    icon: Bot,      href: "/agent-health" },
      { id: "agent-activity",    label: "Agent Activity",  icon: Activity, href: "/agent-activity" },
      { id: "agent-performance", label: "Agent Performance", icon: BarChart3, href: "/agent-performance" },
    ],
  },
]

function NavLink({ item, isActive, badge, collapsed, onNavigate }: {
  item: NavItem
  isActive: boolean
  badge?: number
  collapsed?: boolean
  onNavigate?: () => void
}) {
  const Icon = item.icon
  return (
    <Link
      href={item.href}
      onClick={onNavigate}
      title={collapsed ? item.label : undefined}
      className={`w-full flex items-center ${collapsed ? "justify-center px-0" : "gap-3 px-3"} min-h-10 py-2 rounded-lg text-sm transition-all duration-150 ${
        isActive
          ? "bg-primary/10 text-foreground font-medium ring-1 ring-primary/25"
          : "text-muted-foreground hover:bg-secondary/50 hover:text-foreground"
      }`}
      style={isActive ? { backgroundColor: agentConfig.accentColor + "18", color: "inherit" } : {}}
    >
      <Icon
        className="h-4 w-4 shrink-0 transition-colors"
        style={isActive ? { color: agentConfig.accentColor } : {}}
      />
      {!collapsed && <span>{item.label}</span>}
      {!collapsed && badge != null && badge > 0 && (
        <span className="ml-auto text-[11px] font-semibold px-1.5 py-0.5 rounded-md bg-destructive/90 text-destructive-foreground">
          {badge}
        </span>
      )}
      {collapsed && badge != null && badge > 0 && (
        <span className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-destructive" />
      )}
    </Link>
  )
}

function AccordionGroup({
  group,
  activeId,
  badge,
  collapsed,
  onNavigate,
}: {
  group: NavGroup
  activeId: string | null
  badge?: (id: string) => number | undefined
  collapsed?: boolean
  onNavigate?: () => void
}) {
  const hasActive = group.items.some(i => i.id === activeId)
  const [open, setOpen] = useState(() => !!(group.defaultOpen || hasActive))

  useEffect(() => {
    if (hasActive) setOpen(true)
  }, [hasActive])

  if (collapsed) {
    return (
      <div className="space-y-0.5">
        {group.items.map(item => (
          <div key={item.id} className="relative">
            <NavLink
              item={item}
              isActive={activeId === item.id}
              badge={badge?.(item.id)}
              collapsed
              onNavigate={onNavigate}
            />
          </div>
        ))}
      </div>
    )
  }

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
              onNavigate={onNavigate}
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

function SidebarPanel({
  collapsed,
  onNavigate,
  showCollapseToggle,
}: {
  collapsed: boolean
  onNavigate?: () => void
  showCollapseToggle?: boolean
}) {
  const pathname = usePathname()
  const { inbox } = useCRM()
  const { toggleCollapsed } = useNav()
  const activeId = pathToId(pathname)
  const unhandled = inbox.filter(i => !i.handled).length

  function badgeFor(id: string) {
    return id === "inbox" ? (unhandled > 0 ? unhandled : undefined) : undefined
  }

  return (
    <div className="h-full flex flex-col bg-card">
      <div className={`px-3 py-3 border-b border-border/50 ${collapsed ? "px-2" : ""}`}>
        <div className={`flex items-center gap-2 ${collapsed ? "justify-center px-0 py-2" : "px-2.5 py-2"} rounded-lg bg-secondary/50 border border-border/50`}>
          <span
            className="w-2 h-2 rounded-full shrink-0"
            style={{ backgroundColor: agentConfig.accentColor }}
          />
          {!collapsed && (
            <span className="text-xs font-semibold text-foreground/90 uppercase tracking-wider truncate">
              {agentConfig.name}
            </span>
          )}
        </div>
      </div>

      <nav className={`flex-1 py-2 overflow-y-auto ${collapsed ? "px-1.5" : "px-2"}`}>
        <div className="space-y-1">
          {NAV_GROUPS.map(group => (
            <AccordionGroup
              key={group.key}
              group={group}
              activeId={activeId}
              badge={badgeFor}
              collapsed={collapsed}
              onNavigate={onNavigate}
            />
          ))}
        </div>
      </nav>

      <div className={`pb-3 pt-1 border-t border-border/50 space-y-0.5 ${collapsed ? "px-1.5" : "px-2"}`}>
        <div className="relative">
          <NavLink
            item={{ id: "settings", label: "Settings", icon: Settings, href: "/settings" }}
            isActive={activeId === "settings"}
            collapsed={collapsed}
            onNavigate={onNavigate}
          />
        </div>
        {showCollapseToggle && (
          <button
            type="button"
            onClick={toggleCollapsed}
            className={`w-full flex items-center ${collapsed ? "justify-center px-0" : "gap-3 px-3"} min-h-10 py-2 rounded-lg text-sm text-muted-foreground hover:bg-secondary/50 hover:text-foreground transition-colors`}
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
            {!collapsed && <span>Collapse</span>}
          </button>
        )}
      </div>
    </div>
  )
}

export function Sidebar() {
  const { collapsed, mobileOpen, closeMobile } = useNav()
  const pathname = usePathname()
  const closeBtnRef = useRef<HTMLButtonElement>(null)
  const drawerRef = useRef<HTMLDivElement>(null)

  // Close mobile drawer on route change
  useEffect(() => {
    closeMobile()
  }, [pathname, closeMobile])

  // Escape, initial focus, and simple focus trap while mobile drawer is open
  useEffect(() => {
    if (!mobileOpen) return
    const previouslyFocused = document.activeElement as HTMLElement | null
    closeBtnRef.current?.focus()

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault()
        closeMobile()
        return
      }
      if (e.key !== "Tab" || !drawerRef.current) return
      const focusable = drawerRef.current.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), textarea, input, select, [tabindex]:not([tabindex="-1"])',
      )
      if (focusable.length === 0) return
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault()
        last.focus()
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault()
        first.focus()
      }
    }

    document.addEventListener("keydown", onKeyDown)
    return () => {
      document.removeEventListener("keydown", onKeyDown)
      previouslyFocused?.focus?.()
    }
  }, [mobileOpen, closeMobile])

  return (
    <>
      {/* Desktop sidebar */}
      <aside
        className={`hidden md:flex border-r border-border shrink-0 transition-[width] duration-200 ease-out ${
          collapsed ? "w-14" : "w-52"
        }`}
      >
        <div className="w-full">
          <SidebarPanel collapsed={collapsed} showCollapseToggle />
        </div>
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div ref={drawerRef} className="md:hidden fixed inset-0 z-50 flex" role="dialog" aria-modal="true" aria-label="Navigation menu">
          <button
            type="button"
            className="absolute inset-0 bg-background/80"
            aria-label="Close menu"
            onClick={closeMobile}
          />
          <aside className="relative z-10 w-72 max-w-[85vw] h-full border-r border-border bg-card animate-slide-in flex flex-col">
            <div className="flex items-center justify-between px-3 py-3 border-b border-border/50">
              <span className="text-sm font-semibold">Menu</span>
              <button
                ref={closeBtnRef}
                type="button"
                onClick={closeMobile}
                className="p-2 rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary/50"
                aria-label="Close menu"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex-1 overflow-hidden">
              <SidebarPanel collapsed={false} onNavigate={closeMobile} />
            </div>
          </aside>
        </div>
      )}
    </>
  )
}
