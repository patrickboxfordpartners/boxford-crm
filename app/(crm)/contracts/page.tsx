"use client"

import { Suspense } from "react"
import { ContractsView } from "@/components/contracts-view"

export default function ContractsPage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-muted-foreground">Loading contracts…</div>}>
      <ContractsView />
    </Suspense>
  )
}
