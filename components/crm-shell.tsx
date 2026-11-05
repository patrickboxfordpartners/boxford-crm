"use client"

import { NavProvider, useNav } from "@/lib/nav-context"
import { Sidebar } from "@/components/sidebar"
import { TopBar } from "@/components/top-bar"
import { MobileBottomNav } from "@/components/mobile-bottom-nav"
import { AddContactModal } from "@/components/contacts/add-contact-modal"

function QuickAddHost() {
  const { quickAddOpen, setQuickAddOpen } = useNav()
  if (!quickAddOpen) return null
  return (
    <AddContactModal
      onClose={() => setQuickAddOpen(false)}
      onCreate={() => setQuickAddOpen(false)}
    />
  )
}

function ShellInner({ children }: { children: React.ReactNode }) {
  return (
    <div className="h-screen flex flex-col overflow-hidden">
      <TopBar />
      <div className="flex-1 flex overflow-hidden">
        <Sidebar />
        <main className="flex-1 flex flex-col overflow-hidden pb-[calc(3.5rem+env(safe-area-inset-bottom))] md:pb-0">
          {children}
        </main>
      </div>
      <MobileBottomNav />
      <QuickAddHost />
    </div>
  )
}

export function CRMShell({ children }: { children: React.ReactNode }) {
  return (
    <NavProvider>
      <ShellInner>{children}</ShellInner>
    </NavProvider>
  )
}
