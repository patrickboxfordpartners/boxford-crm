// components/home-view.tsx
"use client"

import { useCallback, useEffect, useState } from "react"
import { AlertCircle, Clock, Eye, Inbox, CreditCard, ChevronRight, Loader2 } from "lucide-react"
import { CompanyLogo } from "@/components/company-logo"
import { AskCopilot } from "@/components/ask-copilot"
import { extractDomain } from "@/lib/utils"

// ── Types ────────────────────────────────────────────────────────

interface ColdDeal {
  id: string
  company_name: string
  stage: string
  deal_value: number | null
  days_since_contact: number
  contact_id: string | null
}

interface ViewedProposal {
  id: string
  company_name: string
  contact_name: string
  days_since_viewed: number
}

interface OverdueTask {
  id: string
  title: string
  due_date: string
  contact_id: string | null
  company_name: string | null
}

interface UnhandledInboxItem {
  id: string
  subject: string | null
  from_name: string | null
  received_at: string
}

interface UnmatchedPayment {
  id: string
  amount_cents: number
  description: string | null
  payment_date: string
}

interface AttentionData {
  coldDeals: ColdDeal[]
  viewedProposals: ViewedProposal[]
  overdueTasks: OverdueTask[]
  unhandledInbox: UnhandledInboxItem[]
  unmatchedPayments: UnmatchedPayment[]
}

// ── Helpers ──────────────────────────────────────────────────────

function daysAgo(n: number): string {
  if (n >= 999) return "never contacted"
  if (n === 0) return "today"
  if (n === 1) return "1 day ago"
  return `${n}d ago`
}

function fmtCents(cents: number): string {
  return `$${(cents / 100).toLocaleString("en-US", { minimumFractionDigits: 0 })}`
}

function fmtDate(iso: string): string {
  const d = new Date(iso)
  const days = Math.floor((Date.now() - d.getTime()) / 86400000)
  if (days === 0) return "today"
  if (days === 1) return "yesterday"
  return `${days}d ago`
}

// ── Attention row ────────────────────────────────────────────────

function AttentionRow({
  logoUrl,
  primary,
  secondary,
  meta,
  onClick,
}: {
  logoUrl?: string
  primary: string
  secondary: string
  meta: string
  onClick: () => void
}) {
  return (
    <button
      onClick={onClick}
      className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg hover:bg-secondary/50 transition-colors text-left group"
    >
      {logoUrl ? (
        <CompanyLogo domain={logoUrl} size={28} />
      ) : (
        <div className="w-7 h-7 rounded-md bg-secondary/60 shrink-0" />
      )}
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium text-foreground truncate">{primary}</p>
        <p className="text-xs text-muted-foreground truncate">{secondary}</p>
      </div>
      <span className="text-[11px] text-muted-foreground/70 shrink-0 group-hover:text-muted-foreground">{meta}</span>
      <ChevronRight className="h-3.5 w-3.5 text-muted-foreground/40 shrink-0" />
    </button>
  )
}

// ── Category group ───────────────────────────────────────────────

function CategoryGroup({
  icon: Icon,
  label,
  count,
  children,
}: {
  icon: React.ElementType
  label: string
  count: number
  children: React.ReactNode
}) {
  if (count === 0) return null
  return (
    <div className="space-y-0.5">
      <div className="flex items-center gap-2 px-3 py-1.5">
        <Icon className="h-3.5 w-3.5 text-muted-foreground/60" />
        <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">{label}</span>
        <span className="ml-auto text-[10px] font-semibold px-1.5 py-0.5 rounded-md bg-destructive/80 text-destructive-foreground">
          {count}
        </span>
      </div>
      {children}
    </div>
  )
}

// ── Main component ───────────────────────────────────────────────

export function HomeView() {
  const [data, setData] = useState<AttentionData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const [seedState, setSeedState] = useState<{ message: string; key: number } | undefined>(undefined)

  const load = useCallback(() => {
    setLoading(true)
    setError(false)
    fetch("/api/dashboard/attention")
      .then(r => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`)
        return r.json()
      })
      .then(setData)
      .catch(() => setError(true))
      .finally(() => setLoading(false))
  }, [])

  useEffect(() => { load() }, [load])

  const totalCount = data
    ? data.coldDeals.length +
      data.viewedProposals.length +
      data.overdueTasks.length +
      data.unhandledInbox.length +
      data.unmatchedPayments.length
    : 0

  function seed(msg: string) {
    setSeedState(prev => ({ message: msg, key: (prev?.key ?? 0) + 1 }))
  }

  return (
    <div className="flex h-full overflow-hidden">
      {/* ── Left column: Needs Attention ── */}
      <div className="w-[40%] border-r border-border flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-border/50 shrink-0">
          <h2 className="text-sm font-semibold text-foreground">Needs Attention</h2>
          {!loading && totalCount > 0 && (
            <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-destructive/80 text-destructive-foreground">
              {totalCount}
            </span>
          )}
        </div>

        {/* Feed */}
        <div className="flex-1 overflow-y-auto px-2 py-2 space-y-3">
          {loading && (
            <div className="flex items-center gap-2 px-3 py-4 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              Loading...
            </div>
          )}

          {!loading && error && (
            <div className="px-3 py-8 text-center text-sm text-muted-foreground space-y-3">
              <p>Couldn&apos;t load.</p>
              <button
                onClick={load}
                className="px-3 py-1.5 text-xs font-medium rounded-lg bg-secondary/80 border border-border/50 text-foreground hover:bg-secondary transition-colors"
              >
                Retry
              </button>
            </div>
          )}

          {!loading && !error && data && totalCount === 0 && (
            <div className="px-3 py-8 text-center text-sm text-muted-foreground">
              Nothing needs attention.
            </div>
          )}

          {data && (
            <>
              <CategoryGroup icon={AlertCircle} label="Cold Deals" count={data.coldDeals.length}>
                {data.coldDeals.map(d => (
                  <AttentionRow
                    key={d.id}
                    logoUrl={extractDomain(d.company_name) || undefined}
                    primary={d.company_name}
                    secondary={`${d.stage.charAt(0).toUpperCase() + d.stage.slice(1)}${d.deal_value ? ` · $${d.deal_value.toLocaleString()}` : ""}`}
                    meta={daysAgo(d.days_since_contact)}
                    onClick={() => seed(
                      `[CONTEXT] Cold deal: ${d.company_name}${d.deal_value ? ` ($${d.deal_value.toLocaleString()} · ${d.stage})` : ` (${d.stage})`} — ${daysAgo(d.days_since_contact)} since last contact. `
                    )}
                  />
                ))}
              </CategoryGroup>

              <CategoryGroup icon={Eye} label="Proposals Viewed, Not Accepted" count={data.viewedProposals.length}>
                {data.viewedProposals.map(p => (
                  <AttentionRow
                    key={p.id}
                    primary={p.company_name}
                    secondary={p.contact_name}
                    meta={`viewed ${daysAgo(p.days_since_viewed)}`}
                    onClick={() => seed(
                      `[CONTEXT] Viewed proposal: ${p.company_name} (${p.contact_name}) viewed the proposal ${daysAgo(p.days_since_viewed)} and hasn't responded. `
                    )}
                  />
                ))}
              </CategoryGroup>

              <CategoryGroup icon={Clock} label="Overdue Tasks" count={data.overdueTasks.length}>
                {data.overdueTasks.map(t => (
                  <AttentionRow
                    key={t.id}
                    primary={t.title}
                    secondary={t.company_name || "No contact linked"}
                    meta={`due ${fmtDate(t.due_date)}`}
                    onClick={() => seed(
                      `[CONTEXT] Overdue task: "${t.title}"${t.company_name ? ` for ${t.company_name}` : ""} — was due ${fmtDate(t.due_date)}. `
                    )}
                  />
                ))}
              </CategoryGroup>

              <CategoryGroup icon={Inbox} label="Unhandled Inbox" count={data.unhandledInbox.length}>
                {data.unhandledInbox.map(i => (
                  <AttentionRow
                    key={i.id}
                    primary={i.from_name || "Unknown sender"}
                    secondary={i.subject || "(no subject)"}
                    meta={fmtDate(i.received_at)}
                    onClick={() => seed(
                      `[CONTEXT] Unhandled inbox item from ${i.from_name || "unknown"}: "${i.subject || "no subject"}" received ${fmtDate(i.received_at)}. `
                    )}
                  />
                ))}
              </CategoryGroup>

              <CategoryGroup icon={CreditCard} label="Unmatched Payments" count={data.unmatchedPayments.length}>
                {data.unmatchedPayments.map(p => (
                  <AttentionRow
                    key={p.id}
                    primary={fmtCents(p.amount_cents)}
                    secondary={p.description || "No description"}
                    meta={fmtDate(p.payment_date)}
                    onClick={() => seed(
                      `[CONTEXT] Unmatched Stripe payment: ${fmtCents(p.amount_cents)} received ${fmtDate(p.payment_date)}${p.description ? ` — "${p.description}"` : ""}. `
                    )}
                  />
                ))}
              </CategoryGroup>
            </>
          )}
        </div>
      </div>

      {/* ── Right column: Copilot ── */}
      <div className="flex-1 flex flex-col overflow-hidden">
        <div className="px-6 pt-4 pb-2 shrink-0 border-b border-border/50">
          <p className="text-xs text-muted-foreground">Ask about any deal, contact, or proposal</p>
        </div>
        <div className="flex-1 overflow-hidden">
          <AskCopilot seedMessage={seedState?.message} key={seedState?.key} />
        </div>
      </div>
    </div>
  )
}
