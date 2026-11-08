/** Presentation only: does not change attention predicates or task completion. */
export const ATTENTION_SOURCES = {
  coldDeals: { label: "Cold deals", href: "/pipeline" },
  viewedProposals: { label: "Viewed proposals", href: "/proposals" },
  overdueTasks: { label: "Overdue tasks", href: "/tasks" },
  unhandledInbox: { label: "Unhandled inbox", href: "/inbox" },
  unmatchedPayments: { label: "Unmatched payments", href: "/unmatched-payments" },
} as const

export function attentionDate(iso: string): string {
  // Date-only due dates are calendar dates, not moments: they must render as
  // the same day in every browser timezone, so they format in the browser's
  // own zone (parsing "YYYY-MM-DDT12:00:00" local and formatting in Pacific
  // would read Nov 6 noon Singapore as Nov 5 in LA). Real timestamps keep
  // Pacific, matching the desk's other times.
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) {
    const [y, m, d] = iso.split("-").map(Number)
    const date = new Date(y, m - 1, d)
    return Number.isNaN(date.getTime()) ? "Date unavailable" : date.toLocaleDateString("en-US", {
      month: "short", day: "numeric", year: "numeric",
    })
  }
  const date = new Date(iso)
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

/** Presentation hardening only, not a prompt-injection security boundary.
 * Keep imported record text on one line and prevent forged [CONTEXT] markers.
 * Ask's server-side read-only SQL restrictions remain the security boundary.
 */
export function attentionSeedField(value: string): string {
  return value
    .replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u2064\ufeff]/g, " ")
    .replace(/[\[\uFF3B\u3010\u27E6\u2045]/g, "(")
    .replace(/[\]\uFF3D\u3011\u27E7\u2046]/g, ")")
}
