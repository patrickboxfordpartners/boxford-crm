// components/home-view.tsx
"use client"

import { useCallback, useEffect, useState, useRef, type ElementType } from "react"
import Link from "next/link"
import { ATTENTION_SOURCES, attentionDate, attentionSeedField, validateAttentionPayload } from "@/lib/attention-display"
import { useRouter } from "next/navigation"
import {
  AlertCircle, Clock, Eye, Inbox, CreditCard, ChevronRight, Loader2, Sparkles, MessageSquare,
} from "lucide-react"
import { CompanyLogo } from "@/components/company-logo"
import { AiModeBadge } from "@/components/ai-mode-badge"
import { AskCopilot } from "@/components/ask-copilot"
import { extractDomain } from "@/lib/utils"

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
  failedSources: Array<keyof typeof ATTENTION_SOURCES>
  coldDeals: ColdDeal[]
  viewedProposals: ViewedProposal[]
  overdueTasks: OverdueTask[]
  unhandledInbox: UnhandledInboxItem[]
  unmatchedPayments: UnmatchedPayment[]
}

function daysAgo(n: number): string {
  if (n >= 999) return "never contacted"
  if (n === 0) return "today"
  if (n === 1) return "1 day ago"
  return `${n}d ago`
}

function fmtCents(cents: number): string {
  return `$${(cents / 100).toLocaleString("en-US", { minimumFractionDigits: 0 })}`
}


function AttentionRow({
  logoUrl,
  primary,
  secondary,
  meta,
  href,
  onAsk,
}: {
  logoUrl?: string
  primary: string
  secondary: string
  meta: string
  href: string
  onAsk: () => void
}) {
  return (
    <div className="flex items-stretch gap-1 rounded-md hover:bg-secondary/40 transition-colors group">
      <Link
        href={href}
        className="flex-1 flex flex-wrap sm:flex-nowrap items-center gap-x-3 gap-y-1 px-3 py-2 text-left min-w-0 rounded-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
      >
        {logoUrl ? (
          <CompanyLogo domain={logoUrl} size={28} />
        ) : (
          <div className="w-7 h-7 rounded-md bg-secondary shrink-0 border border-border" />
        )}
        <div className="flex-1 min-w-0">
          <p title={primary} className="text-sm font-medium text-foreground truncate">{primary}</p>
          <p title={secondary} className="text-xs text-muted-foreground truncate">{secondary}</p>
        </div>
        <span className="text-[11px] text-muted-foreground shrink-0 tabular-nums">{meta}</span>
        <ChevronRight className="h-3.5 w-3.5 text-muted-foreground/40 shrink-0" />
      </Link>
      <button
        type="button"
        onClick={onAsk}
        className="shrink-0 px-2.5 self-stretch text-muted-foreground hover:text-foreground hover:bg-secondary/60 rounded-md"
        title="Ask about this (read-only)"
        aria-label={`Ask about ${primary} (read-only)`}
      >
        <MessageSquare className="h-3.5 w-3.5" />
      </button>
    </div>
  )
}

function CategoryGroup({
  icon: Icon,
  label,
  count,
  children,
  href,
}: {
  icon: ElementType
  label: string
  count: number
  href: string
  children: React.ReactNode
}) {
  if (count === 0) return null
  return (
    <section className="space-y-0.5" aria-label={label}>
      <div className="flex items-center gap-2 px-3 py-1.5">
        <Icon className="h-3.5 w-3.5 text-muted-foreground/60" />
        <h3 className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">{label}</h3>
        <span className="ml-auto shrink-0 whitespace-nowrap text-[10px] font-semibold px-1.5 py-0.5 rounded-md bg-destructive/80 text-destructive-foreground tabular-nums">
          {count} shown
        </span>
      </div>
      {children}
      <Link href={href} className="inline-block px-3 py-1 text-xs text-primary hover:underline">Open workspace (all items)</Link>
    </section>
  )
}

export function HomeView() {
  const router = useRouter()
  const [data, setData] = useState<AttentionData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const loadGeneration = useRef(0)
  const [seedState, setSeedState] = useState<{ message: string; key: number } | undefined>(undefined)
  const [showCopilot, setShowCopilot] = useState(false)

  const load = useCallback(() => {
    const generation = ++loadGeneration.current
    setLoading(true)
    setError(false)
    fetch("/api/dashboard/attention")
      .then(r => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`)
        return r.json()
      })
      .then(value => {
        validateAttentionPayload(value)
        if (generation === loadGeneration.current) setData(value)
      })
      .catch(() => { if (generation === loadGeneration.current) { setError(true); setData(null) } })
      .finally(() => { if (generation === loadGeneration.current) setLoading(false) })
  }, [])

  useEffect(() => { load(); return () => { loadGeneration.current += 1 } }, [load])

  const totalCount = data
    ? data.coldDeals.length +
      data.viewedProposals.length +
      data.overdueTasks.length +
      data.unhandledInbox.length +
      data.unmatchedPayments.length
    : 0

  function seed(msg: string) {
    setSeedState(prev => ({ message: msg, key: (prev?.key ?? 0) + 1 }))
    setShowCopilot(true)
  }

  const attentionFeed = (
    <>
      <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-border shrink-0 flex-wrap">
        <div>
          <h2 className="text-sm font-semibold text-foreground">Needs Attention</h2>
          <p className="text-[11px] text-muted-foreground mt-0.5">Capped queue samples, not totals. Dates shown in Pacific time. Open a record to act; Ask is read-only.</p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <Link href="/contacts" className="px-2.5 py-1 rounded-md text-xs font-medium bg-secondary/70 hover:bg-secondary text-foreground transition-colors">
            Contacts
          </Link>
          <Link href="/proposals" className="px-2.5 py-1 rounded-md text-xs font-medium bg-secondary/70 hover:bg-secondary text-foreground transition-colors">
            Proposals
          </Link>
          <Link href="/pipeline" className="px-2.5 py-1 rounded-md text-xs font-medium bg-secondary/70 hover:bg-secondary text-foreground transition-colors">
            Pipeline
          </Link>
          <Link href="/inbox" className="px-2.5 py-1 rounded-md text-xs font-medium bg-secondary/70 hover:bg-secondary text-foreground transition-colors">
            Inbox
          </Link>
          {!loading && !error && totalCount > 0 && (
            <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-destructive/80 text-destructive-foreground tabular-nums">
              {totalCount} shown
            </span>
          )}
        </div>
      </div>

      {!loading && !error && data && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 px-3 pt-3 shrink-0">
          <Link href={ATTENTION_SOURCES.viewedProposals.href} className="rounded-lg border border-border bg-card/60 px-3 py-2 hover:bg-secondary/40 transition-colors">
            <p className="text-[11px] text-muted-foreground">Viewed Proposals</p>
            <p className="text-lg font-semibold tabular-nums mt-0.5">{data.viewedProposals.length}</p>
          </Link>
          <Link href={ATTENTION_SOURCES.overdueTasks.href} className="rounded-lg border border-border bg-card/60 px-3 py-2 hover:bg-secondary/40 transition-colors">
            <p className="text-[11px] text-muted-foreground">Overdue Tasks</p>
            <p className="text-lg font-semibold tabular-nums mt-0.5">{data.overdueTasks.length}</p>
          </Link>
          <Link href={ATTENTION_SOURCES.unhandledInbox.href} className="rounded-lg border border-border bg-card/60 px-3 py-2 hover:bg-secondary/40 transition-colors">
            <p className="text-[11px] text-muted-foreground">Unhandled Inbox</p>
            <p className="text-lg font-semibold tabular-nums mt-0.5">{data.unhandledInbox.length}</p>
          </Link>
          <Link href={ATTENTION_SOURCES.unmatchedPayments.href} className="rounded-lg border border-border bg-card/60 px-3 py-2 hover:bg-secondary/40 transition-colors">
            <p className="text-[11px] text-muted-foreground">Unmatched Payments</p>
            <p className="text-lg font-semibold tabular-nums mt-0.5">{data.unmatchedPayments.length}</p>
          </Link>
        </div>
      )}

      <div className="flex-1 overflow-y-auto px-2 py-2 space-y-3">
        {loading && (
          <div role="status" className="flex items-center gap-2 px-3 py-4 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            Loading...
          </div>
        )}

        {!loading && error && (
          <div role="alert" className="px-3 py-8 text-center text-sm text-muted-foreground space-y-3">
            <p>Couldn&apos;t load attention queues. No all-clear is available.</p>
            <button
              type="button"
              onClick={load}
              className="px-3 py-1.5 text-xs font-medium rounded-md bg-secondary border border-border text-foreground hover:bg-secondary/80 transition-colors"
            >
              Retry
            </button>
          </div>
        )}

        {!loading && !error && data && data.failedSources.length === 0 && totalCount === 0 && (
          <div className="px-3 py-8 text-center text-sm text-muted-foreground space-y-2">
            <p>No items returned by these attention checks.</p>
            <button
              type="button"
              onClick={() => router.push("/pipeline")}
              className="text-xs text-primary hover:underline"
            >
              Review pipeline
            </button>
          </div>
        )}

        {!loading && !error && data && data.failedSources.length > 0 && (
          <div role="alert" className="mx-3 p-3 border border-border rounded-md text-xs text-muted-foreground space-y-2">
            <p>Some queues could not load: {data.failedSources.map(key => ATTENTION_SOURCES[key].label).join(", ")}. Empty queues are not an all-clear.</p>
            <button type="button" onClick={load} className="text-primary underline">Retry attention queues</button>
          </div>
        )}
        {!loading && !error && data && (
          <>
            <CategoryGroup icon={AlertCircle} label="Cold Deals" href={ATTENTION_SOURCES.coldDeals.href} count={data.coldDeals.length}>
              {data.coldDeals.map(d => (
                <AttentionRow
                  key={d.id}
                  logoUrl={extractDomain(d.company_name) || undefined}
                  primary={d.company_name}
                  secondary={`${d.stage.charAt(0).toUpperCase() + d.stage.slice(1)}${d.deal_value != null ? ` · $${d.deal_value.toLocaleString()}` : ""}`}
                  meta={daysAgo(d.days_since_contact)}
                  href={`/pipeline?id=${encodeURIComponent(d.id)}`}
                  onAsk={() => seed(
                    `[CONTEXT] Cold deal: ${attentionSeedField(d.company_name)}${d.deal_value != null ? ` ($${d.deal_value.toLocaleString()} · ${attentionSeedField(d.stage)})` : ` (${attentionSeedField(d.stage)})`} — ${daysAgo(d.days_since_contact)} since last contact. `,
                  )}
                />
              ))}
            </CategoryGroup>

            <CategoryGroup icon={Eye} label="Proposals Viewed, Not Accepted" href={ATTENTION_SOURCES.viewedProposals.href} count={data.viewedProposals.length}>
              {data.viewedProposals.map(p => (
                <AttentionRow
                  key={p.id}
                  primary={p.company_name}
                  secondary={p.contact_name}
                  meta={`viewed ${daysAgo(p.days_since_viewed)}`}
                  href={`/proposals?id=${encodeURIComponent(p.id)}`}
                  onAsk={() => seed(
                    `[CONTEXT] Viewed proposal: ${attentionSeedField(p.company_name)} (${attentionSeedField(p.contact_name)}) viewed the proposal ${daysAgo(p.days_since_viewed)} and hasn't responded. `,
                  )}
                />
              ))}
            </CategoryGroup>

            <CategoryGroup icon={Clock} label="Overdue Tasks" href={ATTENTION_SOURCES.overdueTasks.href} count={data.overdueTasks.length}>
              {data.overdueTasks.map(t => (
                <AttentionRow
                  key={t.id}
                  primary={t.title}
                  secondary={t.company_name || (t.contact_id ? "Linked contact" : "No contact linked")}
                  meta={`Overdue · ${attentionDate(t.due_date)}`}
                  href={`/tasks?id=${encodeURIComponent(t.id)}`}
                  onAsk={() => seed(
                    `[CONTEXT] Overdue task: "${attentionSeedField(t.title)}"${t.company_name ? ` for ${attentionSeedField(t.company_name)}` : ""} — was due ${attentionDate(t.due_date)}. `,
                  )}
                />
              ))}
            </CategoryGroup>

            <CategoryGroup icon={Inbox} label="Unhandled Inbox" href={ATTENTION_SOURCES.unhandledInbox.href} count={data.unhandledInbox.length}>
              {data.unhandledInbox.map(i => (
                <AttentionRow
                  key={i.id}
                  primary={i.from_name || "Unknown sender"}
                  secondary={i.subject || "(no subject)"}
                  meta={attentionDate(i.received_at)}
                  href={`/inbox?id=${encodeURIComponent(i.id)}`}
                  onAsk={() => seed(
                    `[CONTEXT] Unhandled inbox item from ${attentionSeedField(i.from_name || "unknown")}: "${attentionSeedField(i.subject || "no subject")}" received ${attentionDate(i.received_at)}. `,
                  )}
                />
              ))}
            </CategoryGroup>

            <CategoryGroup icon={CreditCard} label="Unmatched Payments" href={ATTENTION_SOURCES.unmatchedPayments.href} count={data.unmatchedPayments.length}>
              {data.unmatchedPayments.map(p => (
                <AttentionRow
                  key={p.id}
                  primary={fmtCents(p.amount_cents)}
                  secondary={p.description || "No description"}
                  meta={attentionDate(p.payment_date)}
                  href={`/unmatched-payments?id=${encodeURIComponent(p.id)}`}
                  onAsk={() => seed(
                    `[CONTEXT] Unmatched Stripe payment: ${fmtCents(p.amount_cents)} received ${attentionDate(p.payment_date)}${p.description ? ` — "${attentionSeedField(p.description)}"` : ""}. `,
                  )}
                />
              ))}
            </CategoryGroup>
          </>
        )}
      </div>
    </>
  )

  const copilotPane = (
    <div className="flex-1 flex flex-col overflow-hidden min-h-0">
      <div className="px-4 sm:px-6 pt-3 pb-2 shrink-0 border-b border-border flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Sparkles className="h-3.5 w-3.5 text-primary shrink-0" />
            <p className="text-xs font-medium text-foreground">Ask Copilot</p>
            <AiModeBadge mode="suggest" />
            <span className="text-[10px] text-muted-foreground">Read-only</span>
          </div>
          <p className="text-[11px] text-muted-foreground mt-0.5 truncate">
            Answers questions about pipeline, contacts, and tasks. Does not send mail or change records.
          </p>
        </div>
        <button
          type="button"
          className="lg:hidden text-xs text-muted-foreground hover:text-foreground px-2 py-1"
          onClick={() => setShowCopilot(false)}
        >
          Back
        </button>
      </div>
      <div className="flex-1 overflow-hidden">
        <AskCopilot seedMessage={seedState?.message} key={seedState?.key} />
      </div>
    </div>
  )

  return (
    <div className="flex h-full overflow-hidden flex-col lg:flex-row">
      {/* Single tree: attention + one Copilot instance (CSS toggles visibility; state preserved across resize) */}
      <div
        className={`flex flex-col overflow-hidden min-h-0 border-border lg:w-[55%] xl:w-[50%] lg:border-r ${
          showCopilot ? "hidden lg:flex" : "flex"
        } h-full`}
      >
        {attentionFeed}
        <div className="lg:hidden shrink-0 border-t border-border p-3">
          <button
            type="button"
            onClick={() => setShowCopilot(true)}
            className="w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-md border border-border bg-secondary text-sm font-medium text-foreground hover:bg-secondary/80"
          >
            <Sparkles className="h-4 w-4 text-primary" />
            Ask Copilot · Suggest (read-only)
          </button>
        </div>
      </div>
      <div
        className={`flex-1 flex flex-col overflow-hidden min-h-0 ${
          showCopilot ? "flex" : "hidden lg:flex"
        } h-full`}
      >
        {copilotPane}
      </div>
    </div>
  )
}
