"use client"

import { Suspense } from "react"
import { PipelineView } from "@/components/pipeline-view"

export default function PipelinePage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-muted-foreground">Loading pipeline…</div>}>
      <PipelineView />
    </Suspense>
  )
}
