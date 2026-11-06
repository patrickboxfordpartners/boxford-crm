"use client"

import { Suspense } from "react"
import { InvoicesView } from "@/components/invoices-view"

export default function InvoicesPage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-muted-foreground">Loading invoices…</div>}>
      <InvoicesView />
    </Suspense>
  )
}
