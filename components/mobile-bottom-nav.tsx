"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { Home, Kanban, CheckSquare, Plus } from "lucide-react"
import { useNav } from "@/lib/nav-context"

const TABS = [
  { id: "home", label: "Home", href: "/home", icon: Home },
  { id: "pipeline", label: "Pipeline", href: "/pipeline", icon: Kanban },
  { id: "tasks", label: "Tasks", href: "/tasks", icon: CheckSquare },
] as const

export function MobileBottomNav() {
  const pathname = usePathname()
  const { openQuickAdd } = useNav()
  const active = pathname.split("/").filter(Boolean)[0] || "home"

  return (
    <nav
      className="md:hidden fixed bottom-0 inset-x-0 z-40 border-t border-border bg-card/95 backdrop-blur-md pb-[env(safe-area-inset-bottom)]"
      aria-label="Primary"
    >
      <div className="flex items-stretch h-14">
        {TABS.map(tab => {
          const Icon = tab.icon
          const isActive = active === tab.id
          return (
            <Link
              key={tab.id}
              href={tab.href}
              className={`flex-1 flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors ${
                isActive ? "text-primary" : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Icon className={`h-5 w-5 ${isActive ? "text-primary" : ""}`} />
              {tab.label}
            </Link>
          )
        })}
        <button
          type="button"
          onClick={openQuickAdd}
          className="flex-1 flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium text-muted-foreground hover:text-foreground transition-colors"
          aria-label="Quick add"
        >
          <span className="flex items-center justify-center h-7 w-7 rounded-full bg-primary text-primary-foreground shadow-lg shadow-primary/30">
            <Plus className="h-4 w-4" />
          </span>
          Add
        </button>
      </div>
    </nav>
  )
}
