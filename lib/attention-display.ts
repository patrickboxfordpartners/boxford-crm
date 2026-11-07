/** Presentation only: does not change attention predicates or task completion. */
export const ATTENTION_SOURCES = {
  coldDeals: { label: "Cold deals", href: "/pipeline" },
  viewedProposals: { label: "Viewed proposals", href: "/proposals" },
  overdueTasks: { label: "Overdue tasks", href: "/tasks" },
  unhandledInbox: { label: "Unhandled inbox", href: "/inbox" },
  unmatchedPayments: { label: "Unmatched payments", href: "/unmatched-payments" },
} as const

export function attentionDate(iso: string): string {
  // Keep date-only due dates as calendar dates (no UTC-midnight day shift).
  const date = /^\d{4}-\d{2}-\d{2}$/.test(iso) ? new Date(`${iso}T12:00:00`) : new Date(iso)
  return Number.isNaN(date.getTime()) ? "Date unavailable" : date.toLocaleDateString("en-US", {
    month: "short", day: "numeric", year: "numeric", timeZone: "America/Los_Angeles",
  })
}

export function validateAttentionPayload(value: unknown): void {
  if (!value || typeof value !== "object") throw new Error("Invalid attention response")
  for (const key of Object.keys(ATTENTION_SOURCES)) {
    if (!Array.isArray((value as Record<string, unknown>)[key])) throw new Error("Invalid attention response")
  }
  const failures = (value as Record<string, unknown>).failedSources
  if (!Array.isArray(failures) || failures.some(key => typeof key !== "string" || !(key in ATTENTION_SOURCES))) {
    throw new Error("Invalid attention source status")
  }
}
