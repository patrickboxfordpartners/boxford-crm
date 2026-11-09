"use client"

import { useState, useEffect, useRef, type KeyboardEvent } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { AiModeBadge } from "@/components/ai-mode-badge"
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  TouchSensor,
  useSensor,
  useSensors,
  useDroppable,
  useDraggable,
  type DragEndEvent,
  type DragStartEvent,
  closestCorners,
} from "@dnd-kit/core"
import { CSS } from "@dnd-kit/utilities"
import { useCRM, type PipelineItem, type Workspace } from "@/lib/crm-context"
import { extractDomain } from "@/lib/utils"
import { CompanyLogo } from "@/components/company-logo"
import { Kanban, Calendar, DollarSign, Plus, X, ChevronDown, Star, FileText, ChevronRight, Users, Search, Loader2, CalendarPlus, User, Clock, ExternalLink, LayoutGrid, List, ArrowUpDown } from "lucide-react"
import { nextPipelineTableSort, sortPipelineTableRows, type PipelineTableSortField, type PipelineTableSortDir } from "@/lib/pipeline-table-sort"

const STAGE_LABELS: Record<string, string> = {
  lead:         "Lead",
  qualified:    "Qualified",
  proposal:     "Proposal",
  negotiation:  "Negotiation",
  closed:       "Closed",
  lost:         "Lost",
}

// ── Types for new features ─────────────────────────────────────
interface StageLogEntry {
  id: string
  from_stage: string | null
  to_stage: string
  changed_at: string
}

interface DealContact {
  contact_id: string
  name: string
  title: string | null
  role: string | null
  is_primary: boolean
}

type CommStatus = 'open' | 'replied' | 'waiting' | 'resolved'
type SlaStatus = 'overdue' | 'failed' | 'fulfilled' | 'none'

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

const SLA_STATUS_BADGE: Record<SlaStatus, string> = {
  overdue:   'bg-red-500/15 text-red-400 ring-1 ring-red-500/30',
  failed:    'bg-red-500/15 text-red-400 ring-1 ring-red-500/30',
  fulfilled: 'bg-emerald-500/15 text-emerald-400 ring-1 ring-emerald-500/30',
  none:      '',
}

const SLA_STATUS_LABELS: Record<SlaStatus, string> = {
  overdue:   'SLA Overdue',
  failed:    'SLA Failed',
  fulfilled: 'SLA Met',
  none:      '',
}

const LOST_REASON_OPTIONS = [
  'No budget',
  'No authority',
  'No need',
  'Timeline',
  'Lost to competitor',
  'No response',
  'Other',
]

const STAGE_COLORS: Record<string, string> = {
  lead:        "bg-blue-500/15 text-blue-400 ring-1 ring-blue-500/30",
  qualified:   "bg-amber-500/15 text-amber-500 ring-1 ring-amber-500/30",
  proposal:    "bg-amber-500/15 text-amber-400 ring-1 ring-amber-500/30",
  negotiation: "bg-orange-500/15 text-orange-400 ring-1 ring-orange-500/30",
  closed:      "bg-emerald-500/15 text-emerald-400 ring-1 ring-emerald-500/30",
}

const GRAVITAS_BADGE: Record<string, string> = {
  opportunity: "bg-emerald-500/15 text-emerald-400 ring-1 ring-emerald-500/30",
  reputation:  "bg-blue-500/15 text-blue-400 ring-1 ring-blue-500/30",
  risk:        "bg-red-500/15 text-red-400 ring-1 ring-red-500/30",
  noise:       "bg-secondary text-muted-foreground ring-1 ring-border",
}

// ── Last touch batch fetch ────────────────────────────────────
function useLastTouch(contactIds: string[]): Record<string, string> {
  const [map, setMap] = useState<Record<string, string>>({})

  useEffect(() => {
    // Endpoint rejects >500 IDs; dedupe and batch like useDueDates.
    const ids = Array.from(new Set(contactIds.filter(Boolean)))
    if (!ids.length) return
    const batches: string[][] = []
    for (let i = 0; i < ids.length; i += 500) {
      batches.push(ids.slice(i, i + 500))
    }
    let cancelled = false
    Promise.all(
      batches.map(batch =>
        fetch("/api/pipeline/last-touch", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ contactIds: batch }),
        })
          .then(r => (r.ok ? r.json() : { map: {} }))
          .catch(() => ({ map: {} }))
      )
    )
      .then(results => {
        if (cancelled) return
        const merged: Record<string, string> = {}
        for (const data of results as Array<{ map?: Record<string, string> }>) {
          Object.assign(merged, data.map || {})
        }
        setMap(merged)
      })
      .catch(() => {})
    return () => { cancelled = true }
  }, [contactIds.join(",")])

  return map
}

/** Due dates for pipeline contacts, including those outside the first CRM contacts page. */
function useDueDates(contactIds: string[]): Record<string, string> {
  const [map, setMap] = useState<Record<string, string>>({})

  useEffect(() => {
    // A contact can appear in more than one pipeline item, and the endpoint
    // rejects requests with more than 500 IDs: dedupe, then batch large boards.
    const ids = Array.from(new Set(contactIds.filter(Boolean)))
    if (!ids.length) return
    const batches: string[][] = []
    for (let i = 0; i < ids.length; i += 500) {
      batches.push(ids.slice(i, i + 500))
    }
    let cancelled = false
    Promise.all(
      batches.map(batch =>
        fetch("/api/pipeline/due-dates", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ contactIds: batch }),
        })
          .then(r => (r.ok ? r.json() : { map: {} }))
          .catch(() => ({ map: {} }))
      )
    )
      .then(results => {
        if (cancelled) return
        // Merge all batches; a failed batch yields {} so the rest still show.
        const merged: Record<string, string> = {}
        for (const data of results as Array<{ map?: Record<string, string> }>) {
          Object.assign(merged, data.map || {})
        }
        setMap(merged)
      })
      .catch(() => {})
    return () => { cancelled = true }
  }, [contactIds.join(",")])

  return map
}

function LastTouchChip({ lastContactAt }: { lastContactAt: string | undefined }) {
  if (!lastContactAt) return null
  const days = Math.floor((Date.now() - new Date(lastContactAt).getTime()) / 86400000)
  const label = days === 0 ? "today" : days === 1 ? "1d ago" : `${days}d ago`
  const isStale = days > 7
  return (
    <span className={`inline-flex items-center text-[10px] px-1.5 py-0.5 rounded-md font-medium ${
      isStale
        ? "bg-red-500/15 text-red-400 ring-1 ring-red-500/30"
        : "bg-secondary text-muted-foreground ring-1 ring-border"
    }`}>
      {isStale ? "⚠ " : ""}Last touch: {label}
    </span>
  )
}


function daysSince(iso: string | undefined | null): number | null {
  if (!iso) return null
  const t = new Date(iso).getTime()
  if (Number.isNaN(t)) return null
  return Math.floor((Date.now() - t) / 86400000)
}

/** Visual rotting: amber after 7d untouched, red after 14d. */
function rotCardClass(lastContactAt: string | undefined, lastTouch: string): string {
  const days = daysSince(lastContactAt) ?? daysSince(lastTouch)
  if (days == null) return ""
  if (days > 14) return "border-red-500/55 bg-red-500/10 ring-1 ring-red-500/25 shadow-red-500/10"
  if (days > 7) return "border-amber-500/55 bg-amber-500/10 ring-1 ring-amber-500/25 shadow-amber-500/10"
  return ""
}

function formatMoney(n: number): string {
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(1)}M`
  if (n >= 1_000) return `$${(n / 1_000).toFixed(n >= 10_000 ? 0 : 1)}k`
  return `$${Math.round(n).toLocaleString()}`
}

function columnTotals(items: PipelineItem[]) {
  const total = items.reduce((sum, i) => sum + (i.dealValue || 0), 0)
  const weighted = items.reduce((sum, i) => {
    const value = i.dealValue || 0
    const p = i.probability != null ? i.probability / 100 : 0
    return sum + value * p
  }, 0)
  return { count: items.length, total, weighted }
}

function NextActivityChip({
  item,
  dueDate,
  onSchedule,
}: {
  item: PipelineItem
  dueDate?: string
  onSchedule: () => void
}) {
  // New deals get a default nextAction ("Follow up") with no due date; still allow scheduling.
  if (!item.nextAction || !dueDate) {
    return (
      <button
        type="button"
        onClick={e => { e.stopPropagation(); onSchedule() }}
        className="inline-flex items-center gap-1 max-w-full text-[10px] px-1.5 py-0.5 rounded-md font-medium bg-primary/10 text-primary ring-1 ring-primary/25 hover:bg-primary/20 transition-colors"
      >
        {item.nextAction ? (
          <>
            <Calendar className="h-3 w-3 shrink-0" />
            <span className="truncate">{item.nextAction}</span>
            <span className="shrink-0 opacity-80">· set date</span>
          </>
        ) : (
          <>
            <CalendarPlus className="h-3 w-3" />
            + schedule
          </>
        )}
      </button>
    )
  }
  const overdue = dueDate < new Date().toISOString().split("T")[0]
  return (
    <button
      type="button"
      onClick={e => { e.stopPropagation(); onSchedule() }}
      className={`inline-flex items-center gap-1 max-w-full text-[10px] px-1.5 py-0.5 rounded-md font-medium ring-1 hover:opacity-90 transition-opacity ${
      overdue
        ? "bg-red-500/15 text-red-400 ring-red-500/30"
        : "bg-secondary text-muted-foreground ring-border"
    }`}
    >
      <Calendar className="h-3 w-3 shrink-0" />
      <span className="truncate">{item.nextAction}</span>
      <span className="shrink-0 opacity-80">· {dueDate}</span>
    </button>
  )
}

// ── Feature 1: Stage History ───────────────────────────────────
function StageHistory({ itemId }: { itemId: string }) {
  const [open, setOpen] = useState(false)
  const [entries, setEntries] = useState<StageLogEntry[]>([])
  const [loading, setLoading] = useState(false)
  const [fetched, setFetched] = useState(false)

  const load = async () => {
    if (fetched) return
    setLoading(true)
    try {
      const res = await fetch(`/api/pipeline/stage-log?pipeline_item_id=${itemId}`)
      const data = await res.json()
      setEntries(data.entries || [])
    } catch {
      setEntries([])
    } finally {
      setLoading(false)
      setFetched(true)
    }
  }

  const toggle = () => {
    if (!open) load()
    setOpen(v => !v)
  }

  return (
    <div className="border-t border-border/30 pt-3 mt-3">
      <button
        onClick={toggle}
        className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground transition-colors uppercase tracking-wider"
      >
        <ChevronRight className={`h-3.5 w-3.5 transition-transform ${open ? 'rotate-90' : ''}`} />
        Stage History
      </button>
      {open && (
        <div className="mt-2 space-y-1">
          {loading && (
            <div className="flex items-center gap-2 py-2 text-xs text-muted-foreground">
              <Loader2 className="h-3 w-3 animate-spin" />
              Loading...
            </div>
          )}
          {!loading && entries.length === 0 && (
            <p className="text-xs text-muted-foreground/60 py-2">No stage changes yet</p>
          )}
          {!loading && entries.map((entry, idx) => (
            <div key={entry.id} className="flex gap-2.5">
              <div className="flex flex-col items-center">
                <div className="w-2 h-2 rounded-full bg-primary mt-1.5 shrink-0" />
                {idx < entries.length - 1 && <div className="w-px flex-1 bg-border mt-1" />}
              </div>
              <div className="pb-2 flex-1">
                <div className="flex items-center gap-1.5 text-xs">
                  {entry.from_stage && (
                    <>
                      <span className="text-muted-foreground">{STAGE_LABELS[entry.from_stage] ?? entry.from_stage}</span>
                      <span className="text-muted-foreground/50">→</span>
                    </>
                  )}
                  <span className="font-medium text-foreground">{STAGE_LABELS[entry.to_stage] ?? entry.to_stage}</span>
                </div>
                <p className="text-[10px] text-muted-foreground mt-0.5">
                  {new Date(entry.changed_at).toLocaleDateString()}
                </p>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

// ── Feature 2: Lost Reason Form ────────────────────────────────
function LostReasonForm({ item, onSaved }: { item: PipelineItem; onSaved: () => void }) {
  const lostReason = (item.metadata?.lost_reason as string) || ''
  const lostNotes = (item.metadata?.lost_notes as string) || ''
  const [editing, setEditing] = useState(!lostReason)
  const [reason, setReason] = useState(lostReason || LOST_REASON_OPTIONS[0])
  const [notes, setNotes] = useState(lostNotes)
  const [saving, setSaving] = useState(false)

  if (!editing && lostReason) {
    return (
      <div className="mt-3 p-3 rounded-lg bg-secondary/50 border border-border/50 space-y-1">
        <div className="flex items-center justify-between">
          <span className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">Lost Reason</span>
          <button onClick={() => setEditing(true)} className="text-[10px] text-primary hover:underline">Edit</button>
        </div>
        <p className="text-xs font-medium text-foreground">{lostReason}</p>
        {lostNotes && <p className="text-xs text-muted-foreground">{lostNotes}</p>}
      </div>
    )
  }

  const save = async () => {
    setSaving(true)
    try {
      await fetch(`/api/pipeline?id=${item.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ lostReason: reason, lostNotes: notes }),
      })
      setEditing(false)
      onSaved()
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="mt-3 p-3 rounded-lg bg-secondary/50 border border-border/50 space-y-2">
      <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">Why was this lost?</p>
      <select
        value={reason}
        onChange={e => setReason(e.target.value)}
        className="w-full px-2.5 py-1.5 text-xs rounded-lg bg-background border border-border text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
      >
        {LOST_REASON_OPTIONS.map(o => (
          <option key={o} value={o}>{o}</option>
        ))}
      </select>
      <textarea
        value={notes}
        onChange={e => setNotes(e.target.value)}
        rows={2}
        placeholder="Additional context..."
        className="w-full px-2.5 py-1.5 text-xs rounded-lg bg-background border border-border text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary resize-none"
      />
      <button
        onClick={save}
        disabled={saving}
        className="px-3 py-1.5 text-xs font-medium rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
      >
        {saving ? 'Saving...' : 'Save'}
      </button>
    </div>
  )
}

// ── Feature 3 & 4: Comm Status + SLA badges ────────────────────
function CommStatusBadge({
  status,
  itemId,
  editable = false,
  onChanged,
}: {
  status: CommStatus | null | undefined
  itemId: string
  editable?: boolean
  onChanged?: (s: CommStatus) => void
}) {
  const [open, setOpen] = useState(false)
  const [saving, setSaving] = useState(false)

  if (!status) return null

  const change = async (s: CommStatus) => {
    setOpen(false)
    if (s === status) return
    setSaving(true)
    try {
      await fetch(`/api/pipeline?id=${itemId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ communicationStatus: s }),
      })
      onChanged?.(s)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="relative">
      {editable ? (
        <>
          <button
            onClick={() => setOpen(v => !v)}
            disabled={saving}
            className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-semibold uppercase tracking-wider cursor-pointer ${COMM_STATUS_BADGE[status]}`}
          >
            {COMM_STATUS_LABELS[status]}
          </button>
          {open && (
            <>
              <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
              <div className="absolute left-0 top-full mt-1 w-36 rounded-xl border border-border bg-popover z-50 overflow-hidden">
                <div className="p-1">
                  {(Object.keys(COMM_STATUS_LABELS) as CommStatus[]).map(s => (
                    <button
                      key={s}
                      onClick={() => change(s)}
                      className={`w-full text-left px-3 py-1.5 rounded-lg text-xs font-medium transition-colors hover:bg-secondary/50 ${s === status ? 'text-foreground' : 'text-muted-foreground hover:text-foreground'}`}
                    >
                      {COMM_STATUS_LABELS[s]}
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}
        </>
      ) : (
        <span className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-semibold uppercase tracking-wider ${COMM_STATUS_BADGE[status]}`}>
          {COMM_STATUS_LABELS[status]}
        </span>
      )}
    </div>
  )
}

function SlaBadge({ status }: { status: SlaStatus | null | undefined }) {
  if (!status || status === 'none') return null
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-semibold uppercase tracking-wider ${SLA_STATUS_BADGE[status]}`}>
      {SLA_STATUS_LABELS[status]}
    </span>
  )
}

// ── Feature 5: Stakeholders panel ─────────────────────────────
function StakeholdersPanel({ itemId }: { itemId: string }) {
  const [open, setOpen] = useState(false)
  const [contacts, setContacts] = useState<DealContact[]>([])
  const [loading, setLoading] = useState(false)
  const [fetched, setFetched] = useState(false)
  const [searchQ, setSearchQ] = useState('')
  const [searchResults, setSearchResults] = useState<{ id: string; name: string; title: string | null; email: string }[]>([])
  const [searching, setSearching] = useState(false)
  const [addingId, setAddingId] = useState<string | null>(null)
  const [showSearch, setShowSearch] = useState(false)
  const searchTimeout = useRef<ReturnType<typeof setTimeout> | null>(null)

  const load = async () => {
    if (fetched) return
    setLoading(true)
    try {
      const res = await fetch(`/api/pipeline/contacts?pipeline_item_id=${itemId}`)
      const data = await res.json()
      setContacts(data.contacts || [])
    } catch {
      setContacts([])
    } finally {
      setLoading(false)
      setFetched(true)
    }
  }

  const toggle = () => {
    if (!open) load()
    setOpen(v => !v)
  }

  const search = (q: string) => {
    setSearchQ(q)
    if (searchTimeout.current) clearTimeout(searchTimeout.current)
    if (!q.trim()) { setSearchResults([]); return }
    searchTimeout.current = setTimeout(async () => {
      setSearching(true)
      try {
        const res = await fetch(`/api/contacts?q=${encodeURIComponent(q)}&limit=10`)
        const data = await res.json()
        setSearchResults((data.contacts || []).map((c: { id: string; name: string; title: string | null; email: string }) => ({
          id: c.id,
          name: c.name,
          title: c.title,
          email: c.email,
        })))
      } finally {
        setSearching(false)
      }
    }, 300)
  }

  const add = async (contactId: string) => {
    setAddingId(contactId)
    try {
      await fetch('/api/pipeline/contacts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pipeline_item_id: itemId, contact_id: contactId }),
      })
      setFetched(false)
      setShowSearch(false)
      setSearchQ('')
      setSearchResults([])
      load()
    } finally {
      setAddingId(null)
    }
  }

  const remove = async (contactId: string) => {
    try {
      await fetch(`/api/pipeline/contacts?pipeline_item_id=${itemId}&contact_id=${contactId}`, { method: 'DELETE' })
      setContacts(prev => prev.filter(c => c.contact_id !== contactId))
    } catch {
      // ignore
    }
  }

  const initials = (name: string) => name.split(' ').map(p => p[0]).join('').toUpperCase().slice(0, 2)

  return (
    <div className="border-t border-border/30 pt-3 mt-3">
      <button
        onClick={toggle}
        className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground transition-colors uppercase tracking-wider"
      >
        <ChevronRight className={`h-3.5 w-3.5 transition-transform ${open ? 'rotate-90' : ''}`} />
        <Users className="h-3.5 w-3.5" />
        Stakeholders
      </button>
      {open && (
        <div className="mt-2 space-y-1.5">
          {loading && (
            <div className="flex items-center gap-2 py-2 text-xs text-muted-foreground">
              <Loader2 className="h-3 w-3 animate-spin" />
              Loading...
            </div>
          )}
          {!loading && contacts.slice(0, 5).map(c => (
            <div key={c.contact_id} className="flex items-center gap-2 px-2 py-1.5 rounded-lg bg-secondary/50 border border-border/50 group">
              <div className="w-7 h-7 rounded-lg bg-primary/10 text-primary text-[10px] font-bold flex items-center justify-center shrink-0">
                {initials(c.name)}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-medium text-foreground truncate">{c.name}</span>
                  {c.is_primary && (
                    <span className="px-1.5 py-0.5 rounded-md text-[9px] font-bold bg-primary/10 text-primary ring-1 ring-primary/20 shrink-0">Primary</span>
                  )}
                </div>
                <div className="flex items-center gap-1.5">
                  {c.title && <span className="text-[10px] text-muted-foreground truncate">{c.title}</span>}
                  {c.role && <span className="text-[10px] text-muted-foreground/60">· {c.role}</span>}
                </div>
              </div>
              <button
                onClick={() => remove(c.contact_id)}
                className="opacity-0 group-hover:opacity-100 transition-opacity p-1 rounded-md text-muted-foreground hover:text-red-400 hover:bg-red-500/10"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          ))}
          {!loading && contacts.length > 5 && (
            <p className="text-[10px] text-muted-foreground px-2">+{contacts.length - 5} more</p>
          )}
          {showSearch ? (
            <div className="space-y-1.5 mt-1">
              <div className="relative">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                <input
                  autoFocus
                  value={searchQ}
                  onChange={e => search(e.target.value)}
                  placeholder="Search contacts..."
                  className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg bg-background border border-border text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                />
                {searching && <Loader2 className="absolute right-2.5 top-1/2 -translate-y-1/2 h-3 w-3 animate-spin text-muted-foreground" />}
              </div>
              {searchResults.map(r => (
                <button
                  key={r.id}
                  onClick={() => add(r.id)}
                  disabled={addingId === r.id}
                  className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-left text-xs hover:bg-secondary/50 transition-colors disabled:opacity-50"
                >
                  <div className="w-5 h-5 rounded-md bg-primary/10 text-primary text-[9px] font-bold flex items-center justify-center shrink-0">
                    {initials(r.name)}
                  </div>
                  <div className="min-w-0">
                    <span className="font-medium text-foreground truncate block">{r.name}</span>
                    {r.title && <span className="text-muted-foreground">{r.title}</span>}
                  </div>
                </button>
              ))}
              <button
                onClick={() => { setShowSearch(false); setSearchQ(''); setSearchResults([]) }}
                className="text-[10px] text-muted-foreground hover:text-foreground px-1"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              onClick={() => setShowSearch(true)}
              className="flex items-center gap-1.5 text-xs text-primary hover:text-primary/80 transition-colors mt-1"
            >
              <Plus className="h-3 w-3" />
              Add Stakeholder
            </button>
          )}
        </div>
      )}
    </div>
  )
}

// ── Deal Detail Panel ──────────────────────────────────────────
function DealDetailPanel({ item, lastTouchMap, onClose }: {
  item: PipelineItem
  lastTouchMap: Record<string, string>
  onClose: () => void
}) {
  const router = useRouter()
  const { movePipelineItem, contacts, tasks } = useCRM()
  const [stage, setStage] = useState(item.stage)
  // The row's stage can change outside this panel (table dropdown, board drag,
  // activity auto-advance) — keep the panel's selector and Lost/Closed reason
  // form in step with the updated deal.
  useEffect(() => { setStage(item.stage) }, [item.stage])
  const [commStatus, setCommStatus] = useState<CommStatus | null>(
    (item.metadata?.communication_status as CommStatus) || null
  )
  const [proposalCount, setProposalCount] = useState<number | null>(null)
  const slaStatus = (item.metadata?.sla_status as SlaStatus) || null
  const lostReasonSaved = useRef(0)
  const contact = contacts.find(c => c.id === item.contactId)
  const openTasks = tasks.filter(t =>
    (t.pipelineItemId === item.id || t.linkedContactId === item.contactId) && !t.completed
  )

  useEffect(() => {
    if (!item.contactId) {
      setProposalCount(0)
      return
    }
    let cancelled = false
    fetch(`/api/proposals?contact_id=${encodeURIComponent(item.contactId)}`)
      .then(r => (r.ok ? r.json() : null))
      .then(data => {
        if (cancelled || !data) return
        const list = Array.isArray(data) ? data : (data.proposals || [])
        setProposalCount(Array.isArray(list) ? list.length : 0)
      })
      .catch(() => { if (!cancelled) setProposalCount(null) })
    return () => { cancelled = true }
  }, [item.contactId])

  const handleStageChange = async (s: string) => {
    setStage(s)
    await movePipelineItem(item.id, s)
  }

  const stages = Object.keys(STAGE_LABELS)

  return (
    <div className="w-full max-w-[360px] md:w-[360px] h-full border-l border-border bg-card flex flex-col shrink-0 animate-slide-in overflow-hidden">
      <div className="px-4 py-3 border-b border-border space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-start gap-2.5 flex-1 min-w-0">
            <CompanyLogo
              domain={extractDomain(
                typeof item.metadata?.website === 'string' && item.metadata.website
                  ? item.metadata.website
                  : null
              )}
              fallback={item.contactName}
              size={28}
            />
            <div className="min-w-0">
              <p className="text-sm font-semibold text-foreground truncate">{item.contactName}</p>
              {item.dealName && <p className="text-xs text-muted-foreground truncate">{item.dealName}</p>}
              <div className="flex items-center gap-1.5 mt-1.5 flex-wrap">
                <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-semibold uppercase tracking-wider bg-secondary text-muted-foreground ring-1 ring-border">
                  {item.workspace}
                </span>
                <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-semibold uppercase tracking-wider bg-amber-500/15 text-amber-500 ring-1 ring-amber-500/30">
                  {STAGE_LABELS[stage] || stage}
                </span>
              </div>
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-secondary/50 transition-colors shrink-0">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="rounded-md border border-border bg-secondary/40 px-3 py-2.5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Next action</p>
              <p className="text-sm text-foreground mt-0.5 leading-snug break-words" title={item.nextAction || undefined}>
                {item.nextAction || "None set"}
              </p>
            </div>
            <div className="text-right shrink-0">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground flex items-center justify-end gap-1">
                <Clock className="h-3 w-3" /> Last touch
              </p>
              <p className="text-[11px] text-muted-foreground mt-0.5 tabular-nums">
                {contact?.lastActivityAt || lastTouchMap[item.contactId]?.slice(0, 10) || "—"}
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {item.contactId && (
            <button
              type="button"
              onClick={() => router.push(`/contacts?id=${encodeURIComponent(item.contactId)}`)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-[11px] font-medium border border-border bg-secondary/50 text-foreground hover:bg-secondary"
            >
              <User className="h-3 w-3 text-primary" />
              Open contact
            </button>
          )}
          <button
            type="button"
            onClick={() => router.push(
              item.contactId
                ? `/proposals?contact_id=${encodeURIComponent(item.contactId)}`
                : "/proposals"
            )}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-[11px] font-medium border border-border bg-secondary/50 text-foreground hover:bg-secondary"
          >
            <FileText className="h-3 w-3 text-primary" />
            Proposals{proposalCount != null ? ` · ${proposalCount}` : ""}
          </button>
          <button
            type="button"
            onClick={() => router.push("/tasks")}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-[11px] font-medium border border-border bg-secondary/50 text-foreground hover:bg-secondary"
          >
            <ExternalLink className="h-3 w-3 text-primary" />
            Tasks{openTasks.length ? ` · ${openTasks.length}` : ""}
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {/* Stage selector */}
        <div className="space-y-2">
          <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">Stage</p>
          <select
            value={stage}
            onChange={e => handleStageChange(e.target.value)}
            className="w-full px-3 py-2 text-sm rounded-md bg-secondary/50 border border-border text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
          >
            {stages.map(s => (
              <option key={s} value={s}>{STAGE_LABELS[s]}</option>
            ))}
          </select>

          {/* Comm Status + SLA badges */}
          <div className="flex items-center gap-2 flex-wrap">
            <CommStatusBadge
              status={commStatus}
              itemId={item.id}
              editable
              onChanged={s => setCommStatus(s)}
            />
            <SlaBadge status={slaStatus} />
          </div>
        </div>

        {/* Lost reason form shown when stage is lost or closed */}
        {(stage === 'lost' || stage === 'closed') && (
          <LostReasonForm
            key={lostReasonSaved.current}
            item={{ ...item, stage }}
            onSaved={() => { lostReasonSaved.current += 1 }}
          />
        )}

        {/* Deal info */}
        <div className="space-y-2">
          {item.dealValue != null && (
            <div className="flex items-center gap-2 text-xs text-muted-foreground p-2.5 rounded-md bg-secondary/40 border border-border">
              <DollarSign className="h-3.5 w-3.5 text-primary shrink-0" />
              <span className="font-medium text-foreground">${item.dealValue.toLocaleString()}</span>
              {item.probability != null && <span className="text-muted-foreground">({item.probability}%)</span>}
            </div>
          )}
          {item.closeDate && (
            <div className="flex items-center gap-2 text-xs text-muted-foreground p-2.5 rounded-md bg-secondary/40 border border-border">
              <Calendar className="h-3.5 w-3.5 text-primary shrink-0" />
              <span>{item.closeDate}</span>
            </div>
          )}
          {item.nextAction && (
            <div className="space-y-1">
              <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">Next action (full)</p>
              <p className="text-xs text-foreground leading-relaxed bg-secondary/50 rounded-md px-2.5 py-2 border border-border">
                {item.nextAction}
              </p>
            </div>
          )}
        </div>

        {/* Stakeholders */}
        <StakeholdersPanel itemId={item.id} />

        {/* Stage History */}
        <StageHistory itemId={item.id} />
      </div>
    </div>
  )
}

function GenerateProposalModal({ item, onClose }: { item: PipelineItem; onClose: () => void }) {
  const { contacts, movePipelineItem, logActivity } = useCRM()
  const contact = contacts.find(c => c.id === item.contactId)
  const [companyUrl, setCompanyUrl] = useState(contact?.website || (contact?.metadata?.website as string) || '')
  const [brief, setBrief] = useState('')
  const [pricingNotes, setPricingNotes] = useState('')
  const [friendsAndFamily, setFriendsAndFamily] = useState(false)
  const [loading, setLoading] = useState(false)
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')

  async function handleGenerate(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError('')
    setStatus('Analyzing website...')

    try {
      setStatus('Generating proposal with AI...')
      const res = await fetch('/api/proposals/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contactId: item.contactId,
          pipelineItemId: item.id,
          companyName: contact?.company || item.contactName,
          contactName: item.contactName,
          contactEmail: contact?.email || '',
          companyUrl: companyUrl || undefined,
          brief,
          friendsAndFamily,
          pricingNotes: pricingNotes || null,
        }),
      })

      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Generation failed')

      // Update pipeline stage locally
      movePipelineItem(item.id, 'proposal')

      // Open the proposal in a new tab
      window.open(`/proposals/${data.proposal.id}`, '_blank')
      onClose()
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Something went wrong')
      setStatus('')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-background/80 animate-fade-in" onClick={e => { e.stopPropagation(); onClose() }} onPointerDown={e => e.stopPropagation()}>
      <div className="w-full max-w-lg rounded-md bg-card border border-border" onClick={e => e.stopPropagation()}>
        <div className="p-5 border-b border-border/50">
          <div className="flex items-center gap-2 mb-1">
            <FileText className="h-4 w-4 text-primary" />
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-semibold">Generate Proposal</h3>
              <AiModeBadge mode="draft" />
            </div>
            <p className="text-[11px] text-muted-foreground mt-1">Creates an editable proposal draft and moves this deal to Proposal. Email/SMS send remains a separate Act.</p>
          </div>
          <p className="text-xs text-muted-foreground">
            For {item.contactName}{item.dealName ? ` — ${item.dealName}` : ''}
          </p>
        </div>

        <form onSubmit={handleGenerate} className="p-5 space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1.5">Company</label>
              <input
                type="text"
                value={contact?.company || item.contactName}
                disabled
                className="w-full px-3 py-2 text-sm rounded-lg bg-secondary/50 border border-border text-muted-foreground"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1.5">Contact</label>
              <input
                type="text"
                value={item.contactName}
                disabled
                className="w-full px-3 py-2 text-sm rounded-lg bg-secondary/50 border border-border text-muted-foreground"
              />
            </div>
          </div>

          {item.gravitasScore && (
            <div className="flex items-center gap-2 p-2.5 rounded-lg bg-secondary/30 border border-border/50">
              <span className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">Lead Score</span>
              <span className={`px-2 py-0.5 rounded-full text-xs font-bold capitalize ${
                item.gravitasScore === 'opportunity' ? 'bg-green-100 text-green-700 dark:bg-green-900 dark:text-green-300' :
                item.gravitasScore === 'reputation' ? 'bg-blue-100 text-blue-700 dark:bg-blue-900 dark:text-blue-300' :
                item.gravitasScore === 'noise' ? 'bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400' :
                'bg-red-100 text-red-700 dark:bg-red-900 dark:text-red-300'
              }`}>{item.gravitasScore}</span>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1.5">Website URL (optional)</label>
            <input
              type="url"
              value={companyUrl}
              onChange={e => setCompanyUrl(e.target.value)}
              placeholder="https://their-company.com"
              className="w-full px-3 py-2 text-sm rounded-lg bg-secondary/50 border border-border focus:outline-none focus:ring-1 focus:ring-primary"
            />
            <p className="text-[10px] text-muted-foreground mt-1">AI will analyze the site for tech stack, mobile, SEO, and performance issues</p>
          </div>

          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1.5">Project Brief</label>
            <textarea
              value={brief}
              onChange={e => setBrief(e.target.value)}
              required
              rows={4}
              placeholder="What does the client need? Website rebuild, AI integration, CRM, email automation..."
              className="w-full px-3 py-2 text-sm rounded-lg bg-secondary/50 border border-border focus:outline-none focus:ring-1 focus:ring-primary resize-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1.5">Pricing Notes <span className="font-normal">(internal only)</span></label>
            <textarea
              value={pricingNotes}
              onChange={e => setPricingNotes(e.target.value)}
              rows={2}
              placeholder="e.g. 'Custom app build, min $15k' or 'Budget is $25k' or 'Price aggressively'"
              className="w-full px-3 py-2 text-sm rounded-lg bg-secondary/50 border border-border focus:outline-none focus:ring-1 focus:ring-primary resize-none"
            />
          </div>

          <label className="flex items-center gap-3 p-3 rounded-lg bg-secondary/30 border border-border/50 cursor-pointer hover:bg-secondary/50 transition-colors">
            <input
              type="checkbox"
              checked={friendsAndFamily}
              onChange={e => setFriendsAndFamily(e.target.checked)}
              className="w-4 h-4 rounded border-border accent-primary"
            />
            <div>
              <span className="text-sm font-medium">Friends &amp; Family</span>
              <p className="text-[10px] text-muted-foreground">Apply 35% discount across all tiers</p>
            </div>
          </label>

          {error && (
            <div className="text-xs text-red-400 bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2">
              {error}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm rounded-lg text-muted-foreground hover:bg-secondary/50 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading || !brief.trim()}
              className="px-4 py-2 text-sm rounded-md bg-primary text-primary-foreground hover:bg-primary/90 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
            >
              <FileText className="h-3.5 w-3.5" />
              {loading ? status || 'Generating...' : 'Generate'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

function PipelineCard({
  item,
  onSelect,
  lastTouchMap,
  dueDate,
  isDragging,
}: {
  item: PipelineItem
  onSelect: (item: PipelineItem) => void
  lastTouchMap: Record<string, string>
  dueDate?: string
  isDragging?: boolean
}) {
  const { movePipelineItem, removePipelineItem, updatePipelineItem, updateContact } = useCRM()
  const [showMove, setShowMove] = useState(false)
  const [removing, setRemoving] = useState(false)
  const [showProposalModal, setShowProposalModal] = useState(false)
  const [scheduling, setScheduling] = useState(false)

  const { attributes, listeners, setNodeRef, transform, isDragging: dragging } = useDraggable({
    id: item.id,
    data: { type: "deal", stage: item.stage, item },
  })

  const style = transform
    ? { transform: CSS.Translate.toString(transform), opacity: dragging || isDragging ? 0.4 : 1 }
    : { opacity: isDragging ? 0.4 : 1 }

  const commStatus = (item.metadata?.communication_status as CommStatus) || null
  const slaStatus = (item.metadata?.sla_status as SlaStatus) || null
  const stages = Object.keys(STAGE_LABELS)
  const lastAt = lastTouchMap[item.contactId]
  const rot = rotCardClass(lastAt, item.lastTouch)

  const handleMove = async (stage: string) => {
    setShowMove(false)
    await movePipelineItem(item.id, stage)
  }

  const handleRemove = async (e: React.MouseEvent) => {
    e.stopPropagation()
    setRemoving(true)
    await removePipelineItem(item.id)
  }

  const handleSchedule = async () => {
    if (scheduling) return
    const action = window.prompt("Next action for this deal?", item.nextAction || "Follow up")
    if (action == null) return
    const trimmed = action.trim()
    if (!trimmed) return
    let date = window.prompt("Due date (YYYY-MM-DD, optional)", dueDate || "")
    // A nonempty but mistyped date must not fall through as an empty value:
    // that would send nextActionDate: null and erase the saved deadline.
    while (date != null && date.trim() && !/^\d{4}-\d{2}-\d{2}$/.test(date.trim())) {
      window.alert("That date didn't match YYYY-MM-DD (e.g., 2026-12-05). Leave the field blank to clear the date, or Cancel to keep the current one.")
      date = window.prompt("Due date (YYYY-MM-DD, optional)", date)
    }
    if (date == null) return
    const trimmedDate = date.trim()
    const validDate = /^\d{4}-\d{2}-\d{2}$/.test(trimmedDate) ? trimmedDate : ""
    setScheduling(true)
    try {
      // Update shared CRM state so the Table view (which reads pipeline and
      // contacts from context, not localNext) also shows the saved action.
      const dealSaved = await updatePipelineItem(item.id, { nextAction: trimmed })
      if (!dealSaved) {
        window.alert("Could not save next action. Try again.")
        return
      }
      if (item.contactId) {
        const contactSaved = await updateContact(item.contactId, {
          nextAction: trimmed,
          nextActionDate: validDate,
        })
        if (!contactSaved) {
          window.alert("Next action saved on the deal, but the contact due date failed. Refresh and try again.")
          return
        }
      }
      window.dispatchEvent(new CustomEvent("pipeline:next-action", {
        detail: {
          id: item.id,
          contactId: item.contactId,
          nextAction: trimmed,
          dueDate: validDate,
        },
      }))
    } catch {
      window.alert("Could not save next action. Check your connection and try again.")
    } finally {
      setScheduling(false)
    }
  }

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`group relative p-3 rounded-md bg-card border border-border hover:border-primary/40 transition-colors cursor-grab active:cursor-grabbing touch-manipulation ${rot}`}
      onClick={() => onSelect(item)}
      {...listeners}
      {...attributes}
    >
      <div className="flex items-start justify-between mb-3">
        <div className="flex items-start gap-2 flex-1 min-w-0 pr-2">
          <CompanyLogo
            domain={extractDomain(
              typeof item.metadata?.website === "string" && item.metadata.website
                ? item.metadata.website
                : null
            )}
            fallback={item.contactName}
            size={16}
            className="mt-0.5"
          />
          <div className="min-w-0">
          <p className="text-sm font-semibold text-foreground">{item.contactName}</p>
          {item.dealName && (
            <p className="text-xs text-muted-foreground truncate">{item.dealName}</p>
          )}
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0" onClick={e => e.stopPropagation()} onPointerDown={e => e.stopPropagation()}>
          <div className="relative">
            <button
              onClick={() => setShowMove(s => !s)}
              className="opacity-0 group-hover:opacity-100 transition-opacity p-1 rounded-md text-muted-foreground hover:text-foreground hover:bg-secondary/50"
              title="Move stage"
            >
              <ChevronDown className="h-3.5 w-3.5" />
            </button>
            {showMove && (
              <>
                <div className="fixed inset-0 z-40" onClick={() => setShowMove(false)} />
                <div className="absolute right-0 top-full mt-1 w-44 rounded-xl border border-border bg-popover border-border shadow-none z-50 overflow-hidden">
                  <div className="p-1">
                    {stages.filter(s => s !== item.stage).map(s => (
                      <button
                        key={s}
                        onClick={() => handleMove(s)}
                        className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm text-muted-foreground hover:bg-secondary/50 hover:text-foreground transition-colors"
                      >
                        <span className={`w-2 h-2 rounded-full ${
                          s === "lead"        ? "bg-blue-400" :
                          s === "qualified"   ? "bg-amber-500" :
                          s === "proposal"    ? "bg-amber-400" :
                          s === "negotiation" ? "bg-orange-400" :
                          s === "closed"      ? "bg-emerald-400" :
                          s === "lost"        ? "bg-red-400" : "bg-muted-foreground"
                        }`} />
                        {STAGE_LABELS[s]}
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}
          </div>
          <button
            onClick={e => { e.stopPropagation(); setShowProposalModal(true) }}
            className="opacity-0 group-hover:opacity-100 transition-opacity p-1 rounded-md text-muted-foreground hover:text-primary hover:bg-primary/10"
            title="Generate Proposal"
          >
            <FileText className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={handleRemove}
            disabled={removing}
            className="opacity-0 group-hover:opacity-100 transition-opacity p-1 rounded-md text-muted-foreground hover:text-red-400 hover:bg-red-500/10 disabled:opacity-50"
            title="Remove from pipeline"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div className="space-y-2.5">
        {(commStatus || (slaStatus && slaStatus !== 'none')) && (
          <div className="flex items-center gap-1.5 flex-wrap">
            {commStatus && (
              <span className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-semibold uppercase tracking-wider ${COMM_STATUS_BADGE[commStatus]}`}>
                {COMM_STATUS_LABELS[commStatus]}
              </span>
            )}
            {slaStatus && slaStatus !== 'none' && (
              <span className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-semibold uppercase tracking-wider ${SLA_STATUS_BADGE[slaStatus]}`}>
                {SLA_STATUS_LABELS[slaStatus]}
              </span>
            )}
          </div>
        )}

        {item.dealValue != null && (
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <DollarSign className="h-3.5 w-3.5 shrink-0 text-primary" />
            <span className="font-medium">${item.dealValue.toLocaleString()}</span>
            {item.probability != null && (
              <span className="text-[10px]">({item.probability}%)</span>
            )}
          </div>
        )}

        {item.closeDate && (
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Calendar className="h-3.5 w-3.5 shrink-0 text-primary" />
            <span>{item.closeDate}</span>
          </div>
        )}

        <div onClick={e => e.stopPropagation()} onPointerDown={e => e.stopPropagation()}>
          <NextActivityChip item={item} dueDate={dueDate} onSchedule={handleSchedule} />
        </div>

        {item.gravitasScore && (
          <div className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-md text-[10px] font-semibold uppercase tracking-wider ${GRAVITAS_BADGE[item.gravitasScore]}`}>
            <Star className="h-3 w-3" />
            {item.gravitasScore}
          </div>
        )}

        <LastTouchChip lastContactAt={lastAt} />
      </div>

      {showProposalModal && (
        <div onClick={e => e.stopPropagation()} onPointerDown={e => e.stopPropagation()}>
          <GenerateProposalModal item={item} onClose={() => setShowProposalModal(false)} />
        </div>
      )}
    </div>
  )
}

function StageColumn({
  stage,
  items,
  lastTouchMap,
  dueByContact,
  onSelect,
  activeId,
}: {
  stage: string
  items: PipelineItem[]
  lastTouchMap: Record<string, string>
  dueByContact: Record<string, string>
  onSelect: (item: PipelineItem) => void
  activeId: string | null
}) {
  const { setNodeRef, isOver } = useDroppable({ id: stage, data: { type: "stage", stage } })
  const totals = columnTotals(items)

  return (
    <div className="w-[280px] sm:w-72 shrink-0 flex flex-col max-h-full">
      <div className="mb-3 px-1 space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <span className={`px-3 py-1.5 rounded-lg text-[10px] font-semibold uppercase tracking-wider ${STAGE_COLORS[stage] ?? 'bg-secondary text-muted-foreground'}`}>
            {STAGE_LABELS[stage]}
          </span>
          <span className="px-2 py-1 rounded-md text-xs font-semibold bg-secondary/80 text-muted-foreground ring-1 ring-border">
            {totals.count}
          </span>
        </div>
        <div className="flex items-center justify-between gap-2 text-[10px] text-muted-foreground px-0.5">
          <span title="Deal value total">{formatMoney(totals.total)}</span>
          <span title="Weighted (value × probability)" className="font-medium text-foreground/70">
            wtd {formatMoney(totals.weighted)}
          </span>
        </div>
      </div>

      <div
        ref={setNodeRef}
        className={`flex-1 space-y-3 overflow-y-auto pr-1 rounded-xl p-1 min-h-[120px] transition-colors ${
          isOver ? "bg-primary/10 ring-2 ring-primary/30 ring-dashed" : ""
        }`}
      >
        {items.map(item => (
          <PipelineCard
            key={item.id}
            item={item}
            onSelect={onSelect}
            lastTouchMap={lastTouchMap}
            dueDate={dueByContact[item.contactId]}
            isDragging={activeId === item.id}
          />
        ))}

        {items.length === 0 && (
          <div className={`p-8 rounded-xl border-2 border-dashed text-center ${
            isOver ? "border-primary/50 bg-primary/5" : "border-border/50 bg-secondary/20"
          }`}>
            <p className="text-xs text-muted-foreground">{isOver ? "Drop here" : "Empty"}</p>
          </div>
        )}
      </div>
    </div>
  )
}

function PipelineBoard({ pipeline, workspace, deepLinkId }: {
  pipeline: PipelineItem[]
  workspace: Workspace
  deepLinkId?: string | null
}) {
  const router = useRouter()
  const { movePipelineItem } = useCRM()
  const [selectedItem, setSelectedItem] = useState<PipelineItem | null>(null)
  const deepLinkHandled = useRef<string | null>(null)

  const clearDealDeepLink = () => {
    setSelectedItem(null)
    if (!deepLinkId) return
    deepLinkHandled.current = null
    router.replace("/pipeline")
  }
  const [activeId, setActiveId] = useState<string | null>(null)
  const [localNext, setLocalNext] = useState<Record<string, string>>({})
  const [localDue, setLocalDue] = useState<Record<string, string>>({})
  useEffect(() => {
    if (!deepLinkId || deepLinkHandled.current === deepLinkId) return
    const match = pipeline.find(p => p.id === deepLinkId)
    if (!match) return
    if (match.workspace !== workspace) return
    setSelectedItem(match)
    deepLinkHandled.current = deepLinkId
  }, [deepLinkId, pipeline, workspace])

  const stages = Object.keys(STAGE_LABELS)
  const workspacePipeline = pipeline
    .filter(p => p.workspace === workspace)
    .map(p => localNext[p.id] != null ? { ...p, nextAction: localNext[p.id] } : p)
  const contactIds = pipeline.map(p => p.contactId).filter(Boolean)
  const lastTouchMap = useLastTouch(contactIds)
  const fetchedDue = useDueDates(contactIds)

  const dueByContact: Record<string, string> = { ...fetchedDue }
  for (const [contactId, due] of Object.entries(localDue)) {
    if (due) dueByContact[contactId] = due
    else delete dueByContact[contactId]
  }

  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent).detail as {
        id: string
        contactId?: string
        nextAction: string
        dueDate?: string
      }
      if (!detail?.id) return
      setLocalNext(prev => ({ ...prev, [detail.id]: detail.nextAction }))
      if (detail.contactId) {
        // Empty string marks an explicit clear so fetchedDue cannot resurrect a stale date.
        setLocalDue(prev => ({ ...prev, [detail.contactId!]: detail.dueDate || "" }))
      }
    }
    window.addEventListener("pipeline:next-action", handler)
    return () => window.removeEventListener("pipeline:next-action", handler)
  }, [])

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 8 } }),
  )

  const activeItem = activeId ? workspacePipeline.find(p => p.id === activeId) ?? null : null

  const onDragStart = (event: DragStartEvent) => {
    setActiveId(String(event.active.id))
  }

  const onDragEnd = async (event: DragEndEvent) => {
    setActiveId(null)
    const { active, over } = event
    if (!over) return
    const dealId = String(active.id)
    const fromStage = (active.data.current as { stage?: string } | undefined)?.stage
    // over can be a stage column or another card — resolve to stage
    let toStage: string | undefined
    if ((over.data.current as { type?: string } | undefined)?.type === "stage") {
      toStage = String(over.id)
    } else {
      const overDeal = workspacePipeline.find(p => p.id === over.id)
      toStage = overDeal?.stage
    }
    if (!toStage || toStage === fromStage) return
    await movePipelineItem(dealId, toStage)
  }

  if (workspacePipeline.length === 0) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center gap-4 p-8 animate-fade-in">
        <div className="relative">
          <div className="w-20 h-20 rounded-2xl bg-secondary/50 border border-border/50 flex items-center justify-center">
            <Kanban className="h-10 w-10 text-muted-foreground" />
          </div>
          <div className="absolute -top-1 -right-1 w-7 h-7 rounded-lg bg-primary/10 border border-primary/30 flex items-center justify-center">
            <Plus className="h-4 w-4 text-primary" />
          </div>
        </div>
        <div className="text-center space-y-2 max-w-md">
          <h3 className="text-lg font-semibold text-foreground">
            No {workspace} Deals in Pipeline
          </h3>
          <p className="text-sm text-muted-foreground leading-relaxed">
            Open a contact and click &quot;Add to Pipeline&quot; to track them here.
          </p>
        </div>
        <a
          href="/contacts"
          className="mt-2 px-5 py-2.5 text-sm font-medium rounded-md bg-primary text-primary-foreground hover:bg-primary/90 transition-colors flex items-center gap-2"
        >
          Go to Contacts
        </a>
      </div>
    )
  }

  return (
    <div className="flex-1 flex overflow-hidden">
      <DndContext
        sensors={sensors}
        collisionDetection={closestCorners}
        onDragStart={onDragStart}
        onDragEnd={onDragEnd}
        onDragCancel={() => setActiveId(null)}
      >
        <div className="flex-1 overflow-x-auto overflow-y-hidden">
          <div className="flex gap-3 sm:gap-4 p-4 sm:p-6 min-w-max h-full">
            {stages.map(stage => (
              <StageColumn
                key={stage}
                stage={stage}
                items={workspacePipeline.filter(p => p.stage === stage)}
                lastTouchMap={lastTouchMap}
                dueByContact={dueByContact}
                onSelect={i => {
                  setSelectedItem(prev => {
                    if (prev?.id === i.id) {
                      if (deepLinkId) {
                        deepLinkHandled.current = null
                        router.replace("/pipeline")
                      }
                      return null
                    }
                    return i
                  })
                }}
                activeId={activeId}
              />
            ))}
          </div>
        </div>
        <DragOverlay dropAnimation={null}>
          {activeItem ? (
            <div className="w-[280px] sm:w-72 opacity-95 rotate-1 border border-border pointer-events-none">
              <div className="p-4 rounded-xl bg-card border border-primary/40">
                <p className="text-sm font-semibold">{activeItem.contactName}</p>
                {activeItem.dealName && <p className="text-xs text-muted-foreground truncate">{activeItem.dealName}</p>}
                {activeItem.dealValue != null && (
                  <p className="text-xs text-muted-foreground mt-2">${activeItem.dealValue.toLocaleString()}</p>
                )}
              </div>
            </div>
          ) : null}
        </DragOverlay>
      </DndContext>
      {selectedItem && (
        <div className="fixed inset-0 z-50 md:static md:z-auto md:inset-auto flex justify-end">
          <button
            type="button"
            className="md:hidden absolute inset-0 bg-background/80"
            aria-label="Close deal detail"
            onClick={clearDealDeepLink}
          />
          <div className="relative z-10 h-full max-w-full">
            <DealDetailPanel
              key={selectedItem.id}
              item={selectedItem}
              lastTouchMap={lastTouchMap}
              onClose={clearDealDeepLink}
            />
          </div>
        </div>
      )}
    </div>
  )
}


function PipelineTable({
  pipeline,
  workspace,
  onSelect,
  selectedId,
}: {
  pipeline: PipelineItem[]
  workspace: Workspace
  onSelect: (item: PipelineItem) => void
  selectedId?: string | null
}) {
  const { movePipelineItem } = useCRM()
  const stages = Object.keys(STAGE_LABELS)
  const [sortBy, setSortBy] = useState<PipelineTableSortField>("stage")
  const [sortDir, setSortDir] = useState<PipelineTableSortDir>("asc")
  const [stageFilter, setStageFilter] = useState<string>("all")
  const rowRefs = useRef<Record<string, HTMLTableRowElement | null>>({})
  const stageFilterAllRef = useRef<HTMLButtonElement | null>(null)
  // Latest filter/workspace, read after an async stage save to skip stale focus moves.
  const stageFilterRef = useRef(stageFilter)
  stageFilterRef.current = stageFilter
  const workspaceRef = useRef(workspace)
  workspaceRef.current = workspace

  const workspaceRows = pipeline.filter(p => p.workspace === workspace)
  const filtered = stageFilter === "all"
    ? workspaceRows
    : workspaceRows.filter(p => p.stage === stageFilter)
  const contactIds = filtered.map(r => r.contactId).filter(Boolean)
  const lastTouchMap = useLastTouch(contactIds)
  const lastTouchByDeal: Record<string, string | undefined> = {}
  for (const item of filtered) {
    lastTouchByDeal[item.id] = lastTouchMap[item.contactId] || item.lastTouch || undefined
  }
  const rows = sortPipelineTableRows(filtered, sortBy, sortDir, stages, lastTouchByDeal)

  function toggleSort(field: PipelineTableSortField) {
    const next = nextPipelineTableSort(sortBy, sortDir, field)
    setSortBy(next.field)
    setSortDir(next.dir)
  }

  function focusRow(id: string) {
    rowRefs.current[id]?.focus()
  }

  function onRowKeyDown(e: KeyboardEvent<HTMLTableRowElement>, index: number, item: PipelineItem) {
    if (e.target !== e.currentTarget) return
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault()
      onSelect(item)
      return
    }
    if (e.key === "ArrowDown") {
      e.preventDefault()
      const next = rows[index + 1]
      if (next) focusRow(next.id)
      return
    }
    if (e.key === "ArrowUp") {
      e.preventDefault()
      const prev = rows[index - 1]
      if (prev) focusRow(prev.id)
      return
    }
    if (e.key === "Home") {
      e.preventDefault()
      if (rows[0]) focusRow(rows[0].id)
      return
    }
    if (e.key === "End") {
      e.preventDefault()
      const last = rows[rows.length - 1]
      if (last) focusRow(last.id)
    }
  }

  // Deep-link open/close is owned by PipelineView so row click + ?id= do not toggle-fight.

  if (workspaceRows.length === 0) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center gap-3 p-8 text-center">
        <Kanban className="h-8 w-8 text-muted-foreground" />
        <p className="text-sm text-muted-foreground">No {workspace} deals in pipeline.</p>
      </div>
    )
  }

  const sortLabel = (field: PipelineTableSortField, label: string) => (
    <button
      type="button"
      aria-label={`Sort by ${label}${sortBy === field ? `, currently ${sortDir}ending` : ""}`}
      className="inline-flex items-center gap-1 hover:text-foreground"
      onClick={() => toggleSort(field)}
    >
      {label} <ArrowUpDown className="h-3 w-3" aria-hidden />
    </button>
  )

  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      <div className="px-3 sm:px-4 py-2 border-b border-border/60 bg-card/60 flex items-center gap-1.5 overflow-x-auto">
        <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground shrink-0 mr-1">Stage</span>
        <button
          ref={stageFilterAllRef}
          type="button"
          aria-pressed={stageFilter === "all"}
          onClick={() => setStageFilter("all")}
          className={`shrink-0 px-2.5 py-1 rounded-md text-[10px] font-semibold uppercase tracking-wider ${
            stageFilter === "all" ? "bg-primary/10 text-primary ring-1 ring-primary/30" : "text-muted-foreground hover:text-foreground hover:bg-secondary/50"
          }`}
        >
          All
        </button>
        {stages.map(stage => (
          <button
            key={stage}
            type="button"
            aria-pressed={stageFilter === stage}
            onClick={() => setStageFilter(stage)}
            className={`shrink-0 px-2.5 py-1 rounded-md text-[10px] font-semibold uppercase tracking-wider ${
              stageFilter === stage ? "bg-primary/10 text-primary ring-1 ring-primary/30" : "text-muted-foreground hover:text-foreground hover:bg-secondary/50"
            }`}
          >
            {STAGE_LABELS[stage]}
          </button>
        ))}
      </div>
      <div className="flex-1 overflow-auto">
        {rows.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center gap-2 p-8 text-center">
            <p className="text-sm text-muted-foreground">No {STAGE_LABELS[stageFilter] || stageFilter} deals in {workspace}.</p>
            <button type="button" className="text-xs text-primary underline" onClick={() => setStageFilter("all")}>Clear stage filter</button>
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-card z-10 border-b border-border">
              <tr>
                <th scope="col" aria-sort={sortBy === "deal" ? (sortDir === "asc" ? "ascending" : "descending") : "none"} className="text-left text-[10px] font-semibold uppercase tracking-wider text-muted-foreground px-3 sm:px-4 py-2.5">
                  {sortLabel("deal", "Deal")}
                </th>
                <th scope="col" aria-sort={sortBy === "stage" ? (sortDir === "asc" ? "ascending" : "descending") : "none"} className="text-left text-[10px] font-semibold uppercase tracking-wider text-muted-foreground px-3 py-2.5">
                  {sortLabel("stage", "Stage")}
                </th>
                <th scope="col" aria-sort={sortBy === "value" ? (sortDir === "asc" ? "ascending" : "descending") : "none"} className="text-right text-[10px] font-semibold uppercase tracking-wider text-muted-foreground px-3 py-2.5 hidden sm:table-cell">
                  {sortLabel("value", "Value")}
                </th>
                <th scope="col" aria-sort={sortBy === "nextAction" ? (sortDir === "asc" ? "ascending" : "descending") : "none"} className="text-left text-[10px] font-semibold uppercase tracking-wider text-muted-foreground px-3 py-2.5">
                  {sortLabel("nextAction", "Next action")}
                </th>
                <th scope="col" aria-sort={sortBy === "lastTouch" ? (sortDir === "asc" ? "ascending" : "descending") : "none"} className="text-left text-[10px] font-semibold uppercase tracking-wider text-muted-foreground px-3 py-2.5 hidden md:table-cell">
                  {sortLabel("lastTouch", "Last touch")}
                </th>
                <th className="w-8" />
              </tr>
            </thead>
            <tbody>
              {rows.map((item, index) => {
                const lastAt = lastTouchMap[item.contactId]
                const rot = rotCardClass(lastAt, item.lastTouch)
                return (
                  <tr
                    key={item.id}
                    ref={el => { rowRefs.current[item.id] = el }}
                    onClick={() => onSelect(item)}
                    tabIndex={0}
                    aria-label={`Open deal ${item.contactName}`}
                    onKeyDown={e => onRowKeyDown(e, index, item)}
                    className={`border-b border-border cursor-pointer hover:bg-secondary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/40 ${
                      selectedId === item.id ? "bg-primary/5 ring-1 ring-inset ring-primary/20" : ""
                    } ${rot}`}
                  >
<td className="px-3 sm:px-4 py-2.5">
                  <div className="flex items-center gap-2 min-w-0">
                    <CompanyLogo
                      domain={extractDomain(
                        typeof item.metadata?.website === "string" && item.metadata.website
                          ? item.metadata.website
                          : null
                      )}
                      fallback={item.contactName}
                      size={16}
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-foreground truncate">{item.contactName}</p>
                      {item.dealName && (
                        <p className="text-[11px] text-muted-foreground truncate">{item.dealName}</p>
                      )}
                    </div>
                  </div>
                </td>
                <td className="px-3 py-2.5" onClick={e => e.stopPropagation()}>
                  <select
                    value={item.stage}
                    aria-label={`Stage for ${item.contactName}`}
                    onChange={async e => {
                      const selectEl = e.currentTarget
                      const nextStage = e.target.value
                      const filterAtChange = stageFilter
                      const workspaceAtChange = workspace
                      const leavesFilter = stageFilter !== "all" && nextStage !== stageFilter
                      const fallbackId = leavesFilter
                        ? (rows[index + 1]?.id || rows[index - 1]?.id || null)
                        : null
                      await movePipelineItem(item.id, nextStage)
                      if (!leavesFilter) return
                      // Skip if the user switched filter or workspace while the save was pending.
                      if (stageFilterRef.current !== filterAtChange || workspaceRef.current !== workspaceAtChange) return
                      requestAnimationFrame(() => {
                        // Only restore focus if it was lost with the removed row, not moved elsewhere by the user.
                        const active = document.activeElement
                        if (active && active !== document.body && active !== selectEl) return
                        if (fallbackId && rowRefs.current[fallbackId]) {
                          focusRow(fallbackId)
                        } else {
                          stageFilterAllRef.current?.focus()
                        }
                      })
                    }}
                    className="max-w-[8.5rem] px-2 py-1 text-[11px] rounded-md bg-secondary/60 border border-border text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                  >
                    {stages.map(s => (
                      <option key={s} value={s}>{STAGE_LABELS[s]}</option>
                    ))}
                  </select>
                </td>
                <td className="px-3 py-2.5 text-right hidden sm:table-cell tabular-nums text-xs text-foreground/90">
                  {item.dealValue != null ? `$${item.dealValue.toLocaleString()}` : "—"}
                </td>
                <td className="px-3 py-2.5">
                  <p className="text-xs text-foreground/85 truncate max-w-[180px]">{item.nextAction || "—"}</p>
                </td>
                <td className="px-3 py-2.5 hidden md:table-cell text-[11px] text-muted-foreground tabular-nums">
                  {(lastAt || item.lastTouch || "—").toString().slice(0, 10)}
                </td>
                <td className="px-2 py-2.5">
                  <ChevronRight className="h-4 w-4 text-muted-foreground" />
                </td>
              </tr>
            )
          })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}

export function PipelineView() {
  const { pipeline } = useCRM()
  const router = useRouter()
  const searchParams = useSearchParams()
  const deepLinkId = searchParams.get("id")
  const [activeWorkspace, setActiveWorkspace] = useState<Workspace>('Real Estate')
  const [viewMode, setViewMode] = useState<"board" | "table">("board")
  const [tableSelectedId, setTableSelectedId] = useState<string | null>(null)
  const deepLinkWorkspaceHandled = useRef<string | null>(null)
  const tableSelected = tableSelectedId
    ? pipeline.find(p => p.id === tableSelectedId) || null
    : null
  const tableLastTouchMap = useLastTouch(
    tableSelected?.contactId ? [tableSelected.contactId] : []
  )
  const tableRows = pipeline.filter(p => p.workspace === activeWorkspace)
  const tableTotals = columnTotals(tableRows)

  const workspaces: Workspace[] = ['Real Estate', 'Consulting', 'Product', 'GravitasIndex']

  useEffect(() => {
    if (!deepLinkId) return
    const match = pipeline.find(p => p.id === deepLinkId)
    if (!match) return
    if (deepLinkWorkspaceHandled.current !== deepLinkId) {
      setActiveWorkspace(match.workspace)
      deepLinkWorkspaceHandled.current = deepLinkId
    }
    if (viewMode === "table") setTableSelectedId(match.id)
  }, [deepLinkId, pipeline, viewMode])

  // Track the last non-null URL id so the selection clears exactly when the
  // URL param goes away (e.g. closing the deal from the Board view), without
  // clobbering a selection the user just made after landing on /pipeline.
  const lastDeepLinkId = useRef<string | null>(null)
  useEffect(() => {
    if (deepLinkId) {
      lastDeepLinkId.current = deepLinkId
      return
    }
    if (lastDeepLinkId.current) {
      lastDeepLinkId.current = null
      setTableSelectedId(null)
    }
  }, [deepLinkId])

  const clearTableDeepLink = () => {
    setTableSelectedId(null)
    if (deepLinkId) {
      deepLinkWorkspaceHandled.current = null
      router.replace("/pipeline")
    }
  }

  const selectTableItem = (item: PipelineItem) => {
    if (tableSelectedId === item.id) {
      clearTableDeepLink()
      return
    }
    setTableSelectedId(item.id)
    deepLinkWorkspaceHandled.current = item.id
    router.replace(`/pipeline?id=${encodeURIComponent(item.id)}`)
  }

  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      <div className="px-3 sm:px-6 py-3 border-b border-border bg-card flex items-center gap-2 overflow-x-auto">
        {workspaces.map(workspace => {
          const count = pipeline.filter(p => p.workspace === workspace).length
          return (
            <button
              key={workspace}
              onClick={() => setActiveWorkspace(workspace)}
              className={`shrink-0 px-4 py-2 text-[10px] font-semibold uppercase tracking-wider rounded-md transition-all ${
                activeWorkspace === workspace
                  ? "bg-primary/10 text-primary ring-1 ring-primary/30"
                  : "text-muted-foreground hover:text-foreground hover:bg-secondary/50"
              }`}
            >
              {workspace}
              <span className="ml-2 px-1.5 py-0.5 rounded-md text-[9px] font-bold bg-current/5 ring-1 ring-current/20">{count}</span>
            </button>
          )
        })}
        <div className="ml-auto flex items-center gap-1 shrink-0 border border-border rounded-md p-0.5 bg-secondary/40">
          <button
            type="button"
            onClick={() => setViewMode("board")}
            aria-pressed={viewMode === "board"}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded text-[10px] font-semibold uppercase tracking-wider ${
              viewMode === "board" ? "bg-card text-foreground ring-1 ring-border" : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <LayoutGrid className="h-3.5 w-3.5" />
            Board
          </button>
          <button
            type="button"
            onClick={() => setViewMode("table")}
            aria-pressed={viewMode === "table"}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded text-[10px] font-semibold uppercase tracking-wider ${
              viewMode === "table" ? "bg-card text-foreground ring-1 ring-border" : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <List className="h-3.5 w-3.5" />
            Table
          </button>
        </div>
      </div>

      {viewMode === "board" ? (
        <PipelineBoard pipeline={pipeline} workspace={activeWorkspace} deepLinkId={deepLinkId} />
      ) : (
        <div className="flex-1 flex flex-col overflow-hidden">
          <div className="px-3 sm:px-4 py-2 border-b border-border bg-card/80 flex items-center gap-3 text-[11px] text-muted-foreground tabular-nums">
            <span>{tableTotals.count} deals</span>
            <span title="Deal value total">{formatMoney(tableTotals.total)}</span>
            <span title="Weighted">wtd {formatMoney(tableTotals.weighted)}</span>
          </div>
          <div className="flex-1 flex overflow-hidden">
            <PipelineTable
              pipeline={pipeline}
              workspace={activeWorkspace}
              selectedId={tableSelected?.id}
              onSelect={selectTableItem}
            />
            {tableSelected && (
              <div className="fixed inset-0 z-50 md:static md:z-auto md:inset-auto flex justify-end">
                <button
                  type="button"
                  className="md:hidden absolute inset-0 bg-background/80"
                  aria-label="Close deal detail"
                  onClick={clearTableDeepLink}
                />
                <div className="relative z-10 h-full max-w-full">
                  <DealDetailPanel
                    key={tableSelected.id}
                    item={tableSelected}
                    lastTouchMap={tableLastTouchMap}
                    onClose={clearTableDeepLink}
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
