"use client"

type CommStatus = 'open' | 'replied' | 'waiting' | 'resolved'

const COMM_STATUS_BADGE: Record<CommStatus, string> = {
  open:     'bg-amber-500/15 text-amber-400 ring-1 ring-amber-500/30',
  replied:  'bg-emerald-500/15 text-emerald-400 ring-1 ring-emerald-500/30',
  waiting:  'bg-blue-500/15 text-blue-400 ring-1 ring-blue-500/30',
  resolved: 'bg-secondary text-muted-foreground ring-1 ring-border',
}

const COMM_STATUS_LABELS: Record<CommStatus, string> = {
  open:     'Open',
  replied:  'Replied',
  waiting:  'Waiting',
  resolved: 'Resolved',
}

export function CommBadge({ status }: { status: string | null | undefined }) {
  if (!status) return null
  const s = status as CommStatus
  const cls = COMM_STATUS_BADGE[s]
  if (!cls) return null
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-semibold uppercase tracking-wider ${cls}`}>
      {COMM_STATUS_LABELS[s]}
    </span>
  )
}
