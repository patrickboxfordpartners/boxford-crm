"use client"

import React from "react"
import { usePathname } from "next/navigation"
import { UserButton } from "@clerk/nextjs"
import { Home, Sun, Moon, Monitor, Menu } from "lucide-react"
import { useTheme } from "next-themes"
import agentConfig from "@/agent.config"
import { useNav } from "@/lib/nav-context"

const PAGE_TITLES: Record<string, string> = {
  home:                "Home",
  "command-center":    "Command Center",
  contacts:            "Contacts",
  pipeline:            "Pipeline",
  "deal-health":       "Deal Health",
  proposals:           "Proposals",
  prospecting:         "Prospecting",
  tasks:               "Tasks",
  inbox:               "Inbox",
  analytics:           "Analytics",
  finance:             "Finance",
  invoices:            "Invoices",
  contracts:           "Contracts",
  referrals:           "Referrals",
  deliverability:      "Deliverability",
  performance:         "Performance",
  "pipeline-velocity": "Pipeline Velocity",
  ask:                 "Ask Copilot",
  settings:            "Settings",
  dashboard:           "Dashboard",
  "agent-performance": "Agent Performance",
  "agent-activity":    "Agent Activity",
  conversation:        "Conversation Analyzer",
  "workflow-builder":  "Workflow Builder",
  "agent-health":      "Agent Health",
  "unmatched-payments": "Unmatched Payments",
  "lead-intelligence": "Lead Intelligence",
  map:                 "Map",
}

function ThemeToggle() {
  const [mounted, setMounted] = React.useState(false)
  const { theme, setTheme } = useTheme()

  React.useEffect(() => setMounted(true), [])

  if (!mounted) return <div className="h-8 w-8" />

  function cycle() {
    if (theme === 'dark') setTheme('light')
    else if (theme === 'light') setTheme('system')
    else setTheme('dark')
  }

  return (
    <button
      onClick={cycle}
      className="p-2 rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary/50 transition-colors"
      title={`Theme: ${theme ?? 'system'} — click to cycle`}
      aria-label={`Theme: ${theme ?? 'system'}. Click to cycle`}
    >
      {theme === 'light' ? (
        <Sun className="h-4 w-4" />
      ) : theme === 'dark' ? (
        <Moon className="h-4 w-4" />
      ) : (
        <Monitor className="h-4 w-4" />
      )}
    </button>
  )
}

export function TopBar() {
  const pathname = usePathname()
  const segment = pathname.split("/").filter(Boolean)[0] || "home"
  const { openMobile } = useNav()

  return (
    <header className="h-14 border-b border-border bg-card/50 backdrop-blur-sm flex items-center px-3 sm:px-6 gap-2 sm:gap-4 shrink-0">
      <button
        type="button"
        onClick={openMobile}
        className="md:hidden p-2 -ml-1 rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary/50 transition-colors"
        aria-label="Open menu"
      >
        <Menu className="h-5 w-5" />
      </button>

      <div className="flex items-center gap-2.5 min-w-0">
        <div className="flex items-center justify-center w-7 h-7 rounded-md shrink-0" style={{ backgroundColor: agentConfig.accentColor + '22' }}>
          <Home className="h-4 w-4" style={{ color: agentConfig.accentColor }} />
        </div>
        <div className="hidden sm:flex flex-col leading-tight min-w-0">
          <span className="font-semibold text-sm text-foreground tracking-tight truncate">{agentConfig.name}</span>
          <span className="text-[11px] text-muted-foreground uppercase tracking-wider">{agentConfig.title}</span>
        </div>
      </div>

      <div className="flex-1 flex justify-center min-w-0">
        <span className="text-sm font-medium text-foreground/80 truncate">{PAGE_TITLES[segment] ?? segment}</span>
      </div>

      <div className="flex items-center gap-1 sm:gap-2 shrink-0">
        <ThemeToggle />
        <UserButton afterSignOutUrl="/sign-in" />
      </div>
    </header>
  )
}
