"use client"

/**
 * Truthful AI mode labels for redesign direction.
 * Suggest = recommendations / read answers only (no CRM write from this control).
 * Draft   = creates or fills editable content you still review; may also apply
 *           linked CRM updates that the same control already performed historically
 *           (e.g. moving a deal to Proposal when generating). Outbound send stays separate.
 * Act     = mutation or outbound that runs when you click (already gated by that click).
 */
export type AiMode = "suggest" | "draft" | "act"

const COPY: Record<AiMode, { label: string; title: string }> = {
  suggest: {
    label: "Suggest",
    title: "Recommendation or read-only answer. Does not change CRM records or send mail by itself.",
  },
  draft: {
    label: "Draft",
    title: "Creates or fills editable content for you to review. This control may also update linked CRM fields when that is existing product behavior (for example moving a deal to Proposal). Outbound email/SMS still needs a separate send action.",
  },
  act: {
    label: "Act",
    title: "This control performs a write or outbound send when you confirm it. No silent agent write.",
  },
}

export function AiModeBadge({
  mode,
  className = "",
}: {
  mode: AiMode
  className?: string
}) {
  const { label, title } = COPY[mode]
  return (
    <span
      title={title}
      className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase tracking-wider border border-border text-muted-foreground bg-secondary/40 ${className}`}
    >
      {label}
    </span>
  )
}
