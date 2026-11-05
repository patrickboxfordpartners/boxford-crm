"use client"

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react"

type NavContextValue = {
  /** Desktop sidebar collapsed to icon rail */
  collapsed: boolean
  setCollapsed: (v: boolean) => void
  toggleCollapsed: () => void
  /** Mobile drawer open */
  mobileOpen: boolean
  setMobileOpen: (v: boolean) => void
  openMobile: () => void
  closeMobile: () => void
  /** Global quick-add modal (contact) */
  quickAddOpen: boolean
  setQuickAddOpen: (v: boolean) => void
  openQuickAdd: () => void
}

const NavContext = createContext<NavContextValue | null>(null)

const COLLAPSE_KEY = "boxford-crm-sidebar-collapsed"

export function NavProvider({ children }: { children: React.ReactNode }) {
  const [collapsed, setCollapsedState] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [quickAddOpen, setQuickAddOpen] = useState(false)

  useEffect(() => {
    try {
      const stored = localStorage.getItem(COLLAPSE_KEY)
      if (stored === "1") setCollapsedState(true)
    } catch {
      // ignore
    }
  }, [])

  const setCollapsed = useCallback((v: boolean) => {
    setCollapsedState(v)
    try {
      localStorage.setItem(COLLAPSE_KEY, v ? "1" : "0")
    } catch {
      // ignore
    }
  }, [])

  const toggleCollapsed = useCallback(() => setCollapsed(!collapsed), [collapsed, setCollapsed])
  const openMobile = useCallback(() => setMobileOpen(true), [])
  const closeMobile = useCallback(() => setMobileOpen(false), [])
  const openQuickAdd = useCallback(() => setQuickAddOpen(true), [])

  const value = useMemo(
    () => ({
      collapsed,
      setCollapsed,
      toggleCollapsed,
      mobileOpen,
      setMobileOpen,
      openMobile,
      closeMobile,
      quickAddOpen,
      setQuickAddOpen,
      openQuickAdd,
    }),
    [
      collapsed,
      setCollapsed,
      toggleCollapsed,
      mobileOpen,
      openMobile,
      closeMobile,
      quickAddOpen,
      openQuickAdd,
    ],
  )

  return <NavContext.Provider value={value}>{children}</NavContext.Provider>
}

export function useNav() {
  const ctx = useContext(NavContext)
  if (!ctx) throw new Error("useNav must be used within NavProvider")
  return ctx
}
