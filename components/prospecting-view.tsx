"use client"

import { useState, useEffect, useCallback } from "react"
import { Crosshair, Plus, Send, SkipForward, Pencil, Trash2, ExternalLink, RefreshCw, Search, Eye, MousePointerClick, Mail } from "lucide-react"
import { AiModeBadge } from "@/components/ai-mode-badge"

type Tab = "queue" | "watchlist"

interface OutreachItem {
  id: string
  prospect_id: string
  to_email: string
  to_name: string | null
  subject: string
  html_body: string
  edited_subject: string | null
  edited_body: string | null
  status: string
  trigger_summary: string | null
  audit_summary: string | null
  created_at: string
  company_name: string
  website_url: string
  audit_score: number | null
  prospect_score: number | null
}

interface Prospect {
  id: string
  company_name: string
  website_url: string
  industry: string | null
  location: string | null
  contact_name: string | null
  contact_email: string | null
  contact_title: string | null
  status: string
  audit_score: number | null
  prospect_score: number
  last_audit_at: string | null
  pending_signals: number
  latest_signal_at: string | null
  created_at: string
}

export function ProspectingView() {
  const [tab, setTab] = useState<Tab>("queue")
  const [queue, setQueue] = useState<OutreachItem[]>([])
  const [prospects, setProspects] = useState<Prospect[]>([])
  const [counts, setCounts] = useState({ pending: 0, sent_this_week: 0, total_sent: 0 })
  const [loading, setLoading] = useState(true)
  const [showAddModal, setShowAddModal] = useState(false)

  const fetchQueue = useCallback(async () => {
    const res = await fetch("/api/prospecting/outreach?status=pending")
    if (res.ok) {
      const data = await res.json()
      setQueue(data.items)
      setCounts(data.counts)
    }
  }, [])

  const fetchWatchlist = useCallback(async () => {
    const res = await fetch("/api/prospecting/watchlist?status=active")
    if (res.ok) {
      const data = await res.json()
      setProspects(data.prospects)
    }
  }, [])

  useEffect(() => {
    setLoading(true)
    Promise.all([fetchQueue(), fetchWatchlist()]).finally(() => setLoading(false))
  }, [fetchQueue, fetchWatchlist])

  async function handleSend(id: string) {
    const res = await fetch(`/api/prospecting/outreach/${id}/send`, { method: "POST" })
    if (res.ok) {
      setQueue(q => q.filter(i => i.id !== id))
      setCounts(c => ({ ...c, pending: c.pending - 1, sent_this_week: c.sent_this_week + 1 }))
    }
  }

  async function handleSkip(id: string) {
    await fetch(`/api/prospecting/outreach/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "skip" }),
    })
    setQueue(q => q.filter(i => i.id !== id))
    setCounts(c => ({ ...c, pending: c.pending - 1 }))
  }

  async function handleDiscard(id: string) {
    await fetch(`/api/prospecting/outreach/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "discard" }),
    })
    setQueue(q => q.filter(i => i.id !== id))
    setCounts(c => ({ ...c, pending: c.pending - 1 }))
  }

  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      {/* Header */}
      <div className="shrink-0 px-6 py-4 border-b border-border/50 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Crosshair className="h-5 w-5 text-primary" />
          <div>
            <h1 className="text-lg font-semibold">Prospecting</h1>
            <p className="text-xs text-muted-foreground">Trigger-based outbound with human approval</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowAddModal(true)}
            className="flex items-center gap-2 px-3 py-2 text-sm rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 transition-colors"
          >
            <Plus className="h-4 w-4" />
            Add Prospect
          </button>
        </div>
      </div>

      {/* Stats bar */}
      <div className="shrink-0 px-6 py-3 border-b border-border/30 flex items-center gap-6 text-sm">
        <div className="flex items-center gap-2">
          <Mail className="h-3.5 w-3.5 text-amber-500" />
          <span className="text-muted-foreground">Pending:</span>
          <span className="font-semibold">{counts.pending}</span>
        </div>
        <div className="flex items-center gap-2">
          <Send className="h-3.5 w-3.5 text-green-500" />
          <span className="text-muted-foreground">Sent this week:</span>
          <span className="font-semibold">{counts.sent_this_week}</span>
        </div>
        <div className="flex items-center gap-2">
          <Eye className="h-3.5 w-3.5 text-blue-500" />
          <span className="text-muted-foreground">Total sent:</span>
          <span className="font-semibold">{counts.total_sent}</span>
        </div>
      </div>

      {/* Tabs */}
      <div className="shrink-0 px-6 pt-3 flex gap-1">
        <button
          onClick={() => setTab("queue")}
          className={`px-4 py-2 text-sm rounded-t-lg font-medium transition-colors ${
            tab === "queue" ? "bg-card border border-b-0 border-border text-foreground" : "text-muted-foreground hover:text-foreground"
          }`}
        >
          Review Queue {counts.pending > 0 && <span className="ml-1.5 px-1.5 py-0.5 text-[10px] rounded-md bg-amber-500/20 text-amber-600 font-semibold">{counts.pending}</span>}
        </button>
        <button
          onClick={() => setTab("watchlist")}
          className={`px-4 py-2 text-sm rounded-t-lg font-medium transition-colors ${
            tab === "watchlist" ? "bg-card border border-b-0 border-border text-foreground" : "text-muted-foreground hover:text-foreground"
          }`}
        >
          Watchlist <span className="ml-1.5 text-xs text-muted-foreground">({prospects.length})</span>
        </button>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-6 bg-card/50">
        {loading ? (
          <div className="flex items-center justify-center py-12">
            <RefreshCw className="h-5 w-5 animate-spin text-muted-foreground" />
          </div>
        ) : tab === "queue" ? (
          <QueueView items={queue} onSend={handleSend} onSkip={handleSkip} onDiscard={handleDiscard} />
        ) : (
          <WatchlistView prospects={prospects} onRefresh={fetchWatchlist} />
        )}
      </div>

      {showAddModal && <AddProspectModal onClose={() => setShowAddModal(false)} onAdded={() => { setShowAddModal(false); fetchWatchlist() }} />}
    </div>
  )
}

function QueueView({ items, onSend, onSkip, onDiscard }: {
  items: OutreachItem[]
  onSend: (id: string) => void
  onSkip: (id: string) => void
  onDiscard: (id: string) => void
}) {
  const [sending, setSending] = useState<string | null>(null)

  if (items.length === 0) {
    return (
      <div className="text-center py-16 text-muted-foreground">
        <Mail className="h-8 w-8 mx-auto mb-3 opacity-40" />
        <p className="text-sm">No outreach pending review.</p>
        <p className="text-xs mt-1">Signals, audits, and email drafts are generated automatically each morning.</p>
      </div>
    )
  }

  return (
    <div className="space-y-4 max-w-3xl">
      {items.map(item => (
        <div key={item.id} className="rounded-md border border-border bg-card p-5 space-y-3">
          {/* Header */}
          <div className="flex items-start justify-between">
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-semibold text-sm">{item.company_name}</h3>
                {item.prospect_score && (
                  <span className="px-1.5 py-0.5 text-[10px] font-semibold rounded bg-primary/10 text-primary">
                    Score: {item.prospect_score}
                  </span>
                )}
              </div>
              <p className="text-xs text-muted-foreground mt-0.5">
                {item.to_name || item.to_email} {item.to_name && `<${item.to_email}>`}
              </p>
            </div>
            <a href={item.website_url} target="_blank" rel="noopener noreferrer" className="text-muted-foreground hover:text-foreground">
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>

          {/* Evidence before outreach — make provenance obvious */}
          {(item.trigger_summary || item.audit_summary || item.audit_score != null) && (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Evidence before outreach
                </p>
                {item.audit_score != null && (
                  <span className={`px-1.5 py-0.5 text-[10px] font-semibold rounded-md tabular-nums ${
                    item.audit_score < 40
                      ? "bg-red-500/15 text-red-500 ring-1 ring-red-500/30"
                      : item.audit_score < 70
                        ? "bg-amber-500/15 text-amber-500 ring-1 ring-amber-500/30"
                        : "bg-emerald-500/15 text-emerald-500 ring-1 ring-emerald-500/30"
                  }`}>
                    Audit {item.audit_score}/100
                  </span>
                )}
              </div>
              <div className="flex gap-3 text-xs">
                {item.trigger_summary && (
                  <div className="flex-1 px-3 py-2 rounded-md bg-amber-500/10 border border-amber-500/20">
                    <span className="font-semibold text-amber-600">Trigger</span>
                    <p className="text-foreground/80 mt-0.5 leading-relaxed">{item.trigger_summary}</p>
                  </div>
                )}
                {item.audit_summary && (
                  <div className="flex-1 px-3 py-2 rounded-md bg-secondary/60 border border-border">
                    <span className="font-semibold text-foreground">Website audit</span>
                    <p className="text-foreground/80 mt-0.5 leading-relaxed">{item.audit_summary}</p>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Email preview */}
          <div className="border border-border/50 rounded-lg p-4 bg-background/50">
            <p className="text-xs font-semibold text-muted-foreground mb-1">Subject: {item.edited_subject || item.subject}</p>
            <div
              className="text-sm text-foreground/80 leading-relaxed prose prose-sm max-w-none"
              dangerouslySetInnerHTML={{ __html: item.edited_body || item.html_body }}
            />
          </div>

          {/* Actions */}
          <div className="flex items-center gap-2 pt-1">
            <button
              onClick={async () => { setSending(item.id); await onSend(item.id); setSending(null) }}
              disabled={sending === item.id}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-green-600 text-white hover:bg-green-700 transition-colors disabled:opacity-50"
            >
              <Send className="h-3 w-3" />
              {sending === item.id ? "Sending..." : (
                <span className="inline-flex items-center gap-1.5">Approve &amp; Send <AiModeBadge mode="act" className="border-white/30 text-white bg-white/10" /></span>
              )}
            </button>
            <button
              onClick={() => onSkip(item.id)}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-border hover:bg-secondary/50 transition-colors"
            >
              <SkipForward className="h-3 w-3" />
              Skip
            </button>
            <button
              onClick={() => onDiscard(item.id)}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs text-muted-foreground hover:text-red-500 transition-colors ml-auto"
            >
              <Trash2 className="h-3 w-3" />
            </button>
          </div>
        </div>
      ))}
    </div>
  )
}

function WatchlistView({ prospects, onRefresh }: { prospects: Prospect[]; onRefresh: () => void }) {
  if (prospects.length === 0) {
    return (
      <div className="text-center py-16 text-muted-foreground">
        <Crosshair className="h-8 w-8 mx-auto mb-3 opacity-40" />
        <p className="text-sm">No prospects in your watchlist yet.</p>
        <p className="text-xs mt-1">Add companies to monitor for trigger signals.</p>
      </div>
    )
  }

  return (
    <div className="space-y-1">
      <div className="grid grid-cols-[2fr_1fr_1fr_80px_80px_100px] gap-3 px-4 py-2 text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">
        <span>Company</span>
        <span>Contact</span>
        <span>Location</span>
        <span>Audit</span>
        <span>Signals</span>
        <span>Evidence</span>
      </div>
      {prospects.map(p => (
        <div key={p.id} className="grid grid-cols-[2fr_1fr_1fr_80px_80px_100px] gap-3 px-4 py-3 rounded-lg border border-border/50 bg-card hover:border-border transition-colors items-center">
          <div>
            <p className="text-sm font-medium truncate">{p.company_name}</p>
            <a href={p.website_url} target="_blank" rel="noopener noreferrer" className="text-[11px] text-muted-foreground hover:text-primary truncate block">
              {p.website_url.replace(/^https?:\/\//, "")}
            </a>
          </div>
          <div className="text-xs text-muted-foreground truncate">
            {p.contact_name || <span className="italic">Not enriched</span>}
          </div>
          <div className="text-xs text-muted-foreground truncate">{p.location || "-"}</div>
          <div>
            {p.audit_score !== null ? (
              <span className={`text-xs font-semibold ${p.audit_score < 40 ? "text-red-500" : p.audit_score < 70 ? "text-amber-500" : "text-green-500"}`}>
                {p.audit_score}/100
              </span>
            ) : (
              <span className="text-xs text-muted-foreground">-</span>
            )}
          </div>
          <div>
            {p.pending_signals > 0 ? (
              <span className="px-1.5 py-0.5 text-[10px] font-semibold rounded bg-amber-500/20 text-amber-600">{p.pending_signals} new</span>
            ) : (
              <span className="text-xs text-muted-foreground">0</span>
            )}
          </div>
          <div className="text-[11px] text-muted-foreground">
            {p.last_audit_at ? (
              <span title="Last website audit">Audited {new Date(p.last_audit_at).toLocaleDateString()}</span>
            ) : (
              <span className="italic">No audit yet</span>
            )}
          </div>
        </div>
      ))}
    </div>
  )
}

function AddProspectModal({ onClose, onAdded }: { onClose: () => void; onAdded: () => void }) {
  const [form, setForm] = useState({ companyName: "", websiteUrl: "", contactName: "", contactEmail: "", industry: "", location: "" })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState("")

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!form.companyName || !form.websiteUrl) { setError("Company name and URL are required"); return }

    setSaving(true)
    setError("")

    const res = await fetch("/api/prospecting/watchlist", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    })

    if (res.ok) {
      onAdded()
    } else {
      const data = await res.json()
      setError(data.error || "Failed to add prospect")
    }
    setSaving(false)
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-background/80 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-2xl bg-card border border-border shadow-2xl">
        <div className="px-6 py-4 border-b border-border/50">
          <h2 className="text-base font-semibold">Add Prospect</h2>
          <p className="text-xs text-muted-foreground mt-0.5">Add a company to your watchlist for trigger monitoring</p>
        </div>
        <form onSubmit={handleSubmit} className="p-6 space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Company Name *</label>
              <input type="text" value={form.companyName} onChange={e => setForm(f => ({ ...f, companyName: e.target.value }))} placeholder="Acme Corp" className="w-full px-3 py-2 text-sm rounded-lg border border-border bg-background focus:outline-none focus:ring-2 focus:ring-primary/20" />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Website URL *</label>
              <input type="text" value={form.websiteUrl} onChange={e => setForm(f => ({ ...f, websiteUrl: e.target.value }))} placeholder="https://acme.com" className="w-full px-3 py-2 text-sm rounded-lg border border-border bg-background focus:outline-none focus:ring-2 focus:ring-primary/20" />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Contact Name</label>
              <input type="text" value={form.contactName} onChange={e => setForm(f => ({ ...f, contactName: e.target.value }))} placeholder="Jane Smith" className="w-full px-3 py-2 text-sm rounded-lg border border-border bg-background focus:outline-none focus:ring-2 focus:ring-primary/20" />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Contact Email</label>
              <input type="email" value={form.contactEmail} onChange={e => setForm(f => ({ ...f, contactEmail: e.target.value }))} placeholder="jane@acme.com" className="w-full px-3 py-2 text-sm rounded-lg border border-border bg-background focus:outline-none focus:ring-2 focus:ring-primary/20" />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Industry</label>
              <input type="text" value={form.industry} onChange={e => setForm(f => ({ ...f, industry: e.target.value }))} placeholder="Restaurant, Contractor, etc." className="w-full px-3 py-2 text-sm rounded-lg border border-border bg-background focus:outline-none focus:ring-2 focus:ring-primary/20" />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Location</label>
              <input type="text" value={form.location} onChange={e => setForm(f => ({ ...f, location: e.target.value }))} placeholder="Portsmouth, NH" className="w-full px-3 py-2 text-sm rounded-lg border border-border bg-background focus:outline-none focus:ring-2 focus:ring-primary/20" />
            </div>
          </div>
          {error && <p className="text-xs text-red-500">{error}</p>}
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={onClose} className="px-4 py-2 text-sm rounded-lg text-muted-foreground hover:bg-secondary/50 transition-colors">Cancel</button>
            <button type="submit" disabled={saving} className="px-4 py-2 text-sm font-medium rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-50 transition-colors">
              {saving ? "Adding..." : "Add to Watchlist"}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
