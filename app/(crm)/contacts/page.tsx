"use client"

import { Suspense } from "react"
import { ContactsView } from "@/components/contacts-view"

export default function ContactsPage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-muted-foreground">Loading contacts…</div>}>
      <ContactsView />
    </Suspense>
  )
}
