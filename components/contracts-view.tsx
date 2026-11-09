"use client"

import { useState, useEffect, useRef } from "react"
import { useSearchParams } from "next/navigation"
import Link from "next/link"
import { FileText, Plus, ExternalLink, ChevronDown, ChevronUp, Send, CheckCircle, XCircle, Clock } from "lucide-react"
import { loadContractsWorkspace } from "@/lib/contracts-workspace"

interface Recipient {
  email: string
  name: string
  signedAt?: string | null
  signingStatus?: string
  role?: string
}

interface Contract {
  id: string
  contact_id: string | null
  contact_name: string | null
  contact_email: string | null
  contact_company: string | null
  proposal_id: string | null
  documenso_document_id: string | null
  title: string
  status: string
  sent_at: string | null
  signed_at: string | null
  completed_at: string | null
  rejected_at: string | null
  cancelled_at: string | null
  recipients: Recipient[]
  document_url: string | null
  notes: string | null
  value_cents: number | null
  workspace: string
  created_at: string
}

interface Summary {
  draft: string
  sent: string
  signed: string
  rejected: string
  total: string
}

interface Contact {
  id: string
  name: string
  email: string
  company: string | null
}

const STATUS_COLORS: Record<string, string> = {
  draft:     "bg-gray-100 text-gray-600",
  sent:      "bg-blue-100 text-blue-700",
  signed:    "bg-purple-100 text-purple-700",
  completed: "bg-green-100 text-green-700",
  rejected:  "bg-red-100 text-red-700",
  cancelled: "bg-gray-100 text-gray-500",
  expired:   "bg-amber-100 text-amber-700",
}

function formatDate(iso: string | null): string {
  if (!iso) return "—"
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })
}

function StatusBadge({ status }: { status: string }) {
  const cls = STATUS_COLORS[status] ?? "bg-gray-100 text-gray-600"
  return (
    <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${cls}`}>
      {status.charAt(0).toUpperCase() + status.slice(1)}
    </span>
  )
}

function ContractRow({ contract, onStatusChange, onDelete, forceOpen = false }: {
  contract: Contract
  onStatusChange: (id: string, status: string) => void
  onDelete: (id: string) => void
  forceOpen?: boolean
}) {
  const [expanded, setExpanded] = useState(forceOpen)
  useEffect(() => { if (forceOpen) setExpanded(true) }, [forceOpen])

  const statusActions: Record<string, { label: string; next: string; icon: React.ReactNode }[]> = {
    draft:  [{ label: "Mark Sent", next: "sent", icon: <Send className="h-3 w-3" /> }],
    sent:   [
      { label: "Mark Signed", next: "signed", icon: <CheckCircle className="h-3 w-3" /> },
      { label: "Mark Rejected", next: "rejected", icon: <XCircle className="h-3 w-3" /> },
    ],
    signed: [{ label: "Mark Completed", next: "completed", icon: <CheckCircle className="h-3 w-3" /> }],
  }

  const actions = statusActions[contract.status] ?? []

  return (
    <div
      id={`contract-row-${contract.id}`}
      className={`rounded-lg border bg-card overflow-hidden ${
        forceOpen ? "border-primary/60 ring-2 ring-primary/40" : "border-border"
      }`}
    >
      <div
        className="flex items-center gap-4 p-4 cursor-pointer hover:bg-gray-50"
        onClick={() => setExpanded(e => !e)}
      >
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-sm font-medium text-foreground truncate">{contract.title}</span>
            <StatusBadge status={contract.status} />
          </div>
          <div className="text-xs text-muted-foreground mt-0.5">
            {contract.contact_name && (
              <span>{contract.contact_name}{contract.contact_company ? ` · ${contract.contact_company}` : ""} · </span>
            )}
            Created {formatDate(contract.created_at)}
            {contract.sent_at && <> · Sent {formatDate(contract.sent_at)}</>}
            {contract.completed_at && <> · Completed {formatDate(contract.completed_at)}</>}
          </div>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          {contract.value_cents != null && (
            <span className="text-sm font-semibold text-foreground">
              ${(contract.value_cents / 100).toLocaleString("en-US", { minimumFractionDigits: 0 })}
            </span>
          )}
          {contract.document_url && (
            <a
              href={contract.document_url}
              target="_blank"
              rel="noopener noreferrer"
              onClick={e => e.stopPropagation()}
              className="text-muted-foreground hover:text-blue-600"
            >
              <ExternalLink className="h-4 w-4" />
            </a>
          )}
          {expanded ? <ChevronUp className="h-4 w-4 text-muted-foreground" /> : <ChevronDown className="h-4 w-4 text-muted-foreground" />}
        </div>
      </div>

      {expanded && (
        <div className="border-t border-border p-4 space-y-4">
          {contract.recipients.length > 0 && (
            <div>
              <p className="text-xs font-medium text-gray-500 uppercase tracking-wide mb-2">Recipients</p>
              <div className="space-y-1">
                {contract.recipients.map((r, i) => (
                  <div key={i} className="flex items-center gap-3 text-sm">
                    <div className="flex-1">
                      <span className="font-medium text-gray-800">{r.name}</span>
                      <span className="text-gray-400 ml-2">{r.email}</span>
                      {r.role && <span className="text-xs text-gray-400 ml-2">({r.role})</span>}
                    </div>
                    <div className="shrink-0">
                      {r.signingStatus === 'SIGNED' || r.signedAt ? (
                        <span className="text-xs text-green-600 flex items-center gap-1">
                          <CheckCircle className="h-3 w-3" /> Signed {r.signedAt ? formatDate(r.signedAt) : ""}
                        </span>
                      ) : (
                        <span className="text-xs text-amber-600 flex items-center gap-1">
                          <Clock className="h-3 w-3" /> Pending
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {contract.notes && (
            <div>
              <p className="text-xs font-medium text-gray-500 uppercase tracking-wide mb-1">Notes</p>
              <p className="text-sm text-gray-700">{contract.notes}</p>
            </div>
          )}

          {contract.documenso_document_id && (
            <p className="text-xs text-gray-400">Documenso ID: {contract.documenso_document_id}</p>
          )}

          <div className="flex items-center gap-2 pt-1">
            {actions.map(a => (
              <button
                key={a.next}
                onClick={() => onStatusChange(contract.id, a.next)}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-gray-200 hover:bg-secondary/50 transition-colors"
              >
                {a.icon}
                {a.label}
              </button>
            ))}
            {contract.status !== "cancelled" && contract.status !== "completed" && (
              <button
                onClick={() => onDelete(contract.id)}
                className="ml-auto px-3 py-1.5 text-xs font-medium rounded-lg text-red-500 hover:bg-red-50 transition-colors"
              >
                Cancel
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

function NewContractModal({ onClose, onCreated }: { onClose: () => void; onCreated: (c: Contract) => void }) {
  const [contacts, setContacts] = useState<Contact[]>([])
  const [form, setForm] = useState({
    title: "",
    contact_id: "",
    documenso_document_id: "",
    document_url: "",
    value_cents: "",
    notes: "",
    workspace: "Consulting",
  })
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    fetch("/api/contacts?limit=200")
      .then(r => r.json())
      .then(d => setContacts(d.contacts || []))
  }, [])

  async function submit() {
    if (!form.title.trim()) return
    setSaving(true)
    const body: Record<string, unknown> = {
      title: form.title.trim(),
      workspace: form.workspace,
    }
    if (form.contact_id) body.contact_id = form.contact_id
    if (form.documenso_document_id.trim()) body.documenso_document_id = form.documenso_document_id.trim()
    if (form.document_url.trim()) body.document_url = form.document_url.trim()
    if (form.value_cents) body.value_cents = Math.round(parseFloat(form.value_cents) * 100)
    if (form.notes.trim()) body.notes = form.notes.trim()

    const res = await fetch("/api/contracts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    })
    const d = await res.json()
    if (d.contract) onCreated(d.contract)
    setSaving(false)
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
      <div className="bg-card rounded-xl shadow-xl border border-border w-full max-w-lg">
        <div className="flex items-center justify-between p-5 border-b border-border">
          <h3 className="font-semibold text-foreground">New Contract</h3>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 text-xl leading-none">&times;</button>
        </div>
        <div className="p-5 space-y-4">
          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1">Title *</label>
            <input
              value={form.title}
              onChange={e => setForm(f => ({ ...f, title: e.target.value }))}
              placeholder="Service Agreement — Acme Corp"
              className="w-full px-3 py-2 text-sm border border-border rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1">Contact</label>
              <select
                value={form.contact_id}
                onChange={e => setForm(f => ({ ...f, contact_id: e.target.value }))}
                className="w-full px-3 py-2 text-sm border border-border rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-ring"
              >
                <option value="">— None —</option>
                {contacts.map(c => (
                  <option key={c.id} value={c.id}>{c.name}{c.company ? ` (${c.company})` : ""}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1">Workspace</label>
              <select
                value={form.workspace}
                onChange={e => setForm(f => ({ ...f, workspace: e.target.value }))}
                className="w-full px-3 py-2 text-sm border border-border rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-ring"
              >
                <option>Consulting</option>
                <option>Real Estate</option>
                <option>Product</option>
                <option>GravitasIndex</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1">Value ($)</label>
              <input
                type="number"
                value={form.value_cents}
                onChange={e => setForm(f => ({ ...f, value_cents: e.target.value }))}
                placeholder="5000"
                className="w-full px-3 py-2 text-sm border border-border rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-ring"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1">Documenso Doc ID</label>
              <input
                value={form.documenso_document_id}
                onChange={e => setForm(f => ({ ...f, documenso_document_id: e.target.value }))}
                placeholder="Optional"
                className="w-full px-3 py-2 text-sm border border-border rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-ring"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1">Document URL</label>
            <input
              value={form.document_url}
              onChange={e => setForm(f => ({ ...f, document_url: e.target.value }))}
              placeholder="https://..."
              className="w-full px-3 py-2 text-sm border border-border rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1">Notes</label>
            <textarea
              value={form.notes}
              onChange={e => setForm(f => ({ ...f, notes: e.target.value }))}
              rows={2}
              className="w-full px-3 py-2 text-sm border border-border rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-ring resize-none"
            />
          </div>
        </div>
        <div className="flex justify-end gap-2 p-5 border-t border-border">
          <button onClick={onClose} className="px-4 py-2 text-sm rounded-lg border border-gray-200 hover:bg-gray-50">Cancel</button>
          <button
            onClick={submit}
            disabled={saving || !form.title.trim()}
            className="px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50"
          >
            {saving ? "Saving..." : "Create Contract"}
          </button>
        </div>
      </div>
    </div>
  )
}

const FILTER_TABS = [
  { label: "All", value: "" },
  { label: "Draft", value: "draft" },
  { label: "Sent", value: "sent" },
  { label: "Signed", value: "signed" },
  { label: "Completed", value: "completed" },
  { label: "Rejected", value: "rejected" },
]

const CONTRACT_STATUS_FILTERS = new Set(["", "draft", "sent", "signed", "completed", "rejected"])

export function ContractsView() {
  const searchParams = useSearchParams()
  const statusParam = searchParams.get("status") || ""
  const deepLinkId = searchParams.get("id")
  const safeStatus = CONTRACT_STATUS_FILTERS.has(statusParam) ? statusParam : ""
  const [contracts, setContracts] = useState<Contract[]>([])
  const [summary, setSummary] = useState<Summary | null>(null)
  const [filter, setFilter] = useState(safeStatus)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [showNew, setShowNew] = useState(false)
  const [deepLinkMiss, setDeepLinkMiss] = useState<string | null>(null)
  const [deepLinkFailed, setDeepLinkFailed] = useState(false)
  const deepLinkHandled = useRef<string | null>(null)
  const loadInFlight = useRef(false)
  const loadGeneration = useRef(0)

  useEffect(() => {
    setFilter(CONTRACT_STATUS_FILTERS.has(statusParam) ? statusParam : "")
  }, [statusParam])

  useEffect(() => {
    load()
  }, [filter, deepLinkId])

  async function load() {
    const generation = ++loadGeneration.current
    // Ref, not state: effects reading `loading` from the render closure see it
    // one commit late, which is exactly the stale-false window that let the
    // reveal effect below latch during an in-flight refetch.
    loadInFlight.current = true
    setLoading(true)
    setLoadError(null)
    try {
      let summaryPayload: Summary | null = null
      const request: typeof fetch = async (input, init) => {
        const response = await fetch(input, init)
        const url = String(input)
        if (response.ok && url.includes('/api/contracts') && !url.includes('id=')) {
          const clone = response.clone()
          try {
            const body = await clone.json()
            if (body?.summary) summaryPayload = body.summary
          } catch { /* ignore */ }
        }
        return response
      }
      const result = await loadContractsWorkspace(request, {
        status: filter || null,
        exactId: deepLinkId,
      })
      if (generation !== loadGeneration.current) return
      setContracts(result.list as Contract[])
      if (summaryPayload) setSummary(summaryPayload)
      if (deepLinkId && result.exactFailed) {
        setDeepLinkFailed(true)
        setDeepLinkMiss("Could not confirm that contract. Retry, or clear the link and browse the list.")
      } else if (deepLinkId && result.exactMissing) {
        setDeepLinkFailed(false)
        setDeepLinkMiss("That contract is no longer available.")
      } else {
        setDeepLinkFailed(false)
        setDeepLinkMiss(null)
      }
    } catch {
      if (generation !== loadGeneration.current) return
      setLoadError("Could not load contracts. Retry or open Money desk.")
      setContracts([])
    } finally {
      if (generation === loadGeneration.current) {
        setLoading(false)
        loadInFlight.current = false
      }
    }
  }

  // Reveal the deep-linked row only once a settled list actually contains it.
  // A refetch triggered by a new ?id= flips the loading branch before effects
  // run, so `loading` from the render closure is stale-false and `contracts`
  // is the old list — neither can be trusted to say "the row is rendered".
  // The in-flight ref is set synchronously by load() and cleared in its
  // finally, so this effect holds the latch until the fresh list commits,
  // then scrolls the rendered row exactly once.
  useEffect(() => {
    if (!deepLinkId || deepLinkHandled.current === deepLinkId) return
    if (loadInFlight.current) return
    if (!contracts.some(c => c.id === deepLinkId)) return
    deepLinkHandled.current = deepLinkId
    requestAnimationFrame(() => {
      document.getElementById(`contract-row-${deepLinkId}`)?.scrollIntoView({ block: "center" })
    })
  }, [deepLinkId, contracts, loading])

  async function handleStatusChange(id: string, status: string) {
    const res = await fetch("/api/contracts", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, status }),
    })
    const d = await res.json()
    if (d.contract) {
      setContracts(prev => prev.map(c => c.id === id ? { ...c, ...d.contract } : c))
      load()
    }
  }

  async function handleDelete(id: string) {
    await fetch(`/api/contracts?id=${id}`, { method: "DELETE" })
    load()
  }

  return (
    <div className="flex-1 overflow-auto p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-lg font-semibold text-foreground">Contracts</h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Agreements and signing · <Link href="/finance" className="text-primary hover:underline">Money desk</Link>
            {" · "}
            <Link href="/proposals" className="text-primary hover:underline">Proposals</Link>
          </p>
        </div>
        <button
          onClick={() => setShowNew(true)}
          className="flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground text-sm font-medium rounded-md hover:bg-primary/90 transition-colors"
        >
          <Plus className="h-4 w-4" />
          New Contract
        </button>
      </div>

      {summary && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[
            { label: "Total",     value: summary.total,    color: "text-foreground" },
            { label: "Sent",      value: summary.sent,     color: "text-blue-600" },
            { label: "Signed",    value: summary.signed,   color: "text-purple-600" },
            { label: "Rejected",  value: summary.rejected, color: "text-red-600" },
          ].map(s => (
            <div key={s.label} className="rounded-lg border border-border bg-card p-4">
              <p className="text-xs text-muted-foreground">{s.label}</p>
              <p className={`text-2xl font-bold mt-1 ${s.color}`}>{s.value}</p>
            </div>
          ))}
        </div>
      )}

      {loadError && (
        <div className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {loadError}
        </div>
      )}

      {deepLinkMiss && (
        <div role="status" className="rounded-md border border-border bg-card px-3 py-2 text-sm text-muted-foreground flex items-center justify-between gap-3">
          <span>{deepLinkMiss}</span>
          {deepLinkFailed && (
            <button type="button" onClick={load} className="underline text-primary shrink-0">Retry</button>
          )}
        </div>
      )}

      <div className="flex gap-1 border-b border-border">
        {FILTER_TABS.map(tab => (
          <button
            key={tab.value}
            onClick={() => setFilter(tab.value)}
            className={`px-3 py-2 text-sm font-medium border-b-2 transition-colors ${
              filter === tab.value
                ? "border-primary text-primary"
                : "border-transparent text-gray-500 hover:text-gray-700"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="text-center py-12 text-gray-400 text-sm">Loading...</div>
      ) : contracts.length === 0 ? (
        <div className="text-center py-16">
          <FileText className="h-8 w-8 text-gray-300 mx-auto mb-3" />
          <p className="text-sm text-gray-500">No contracts yet</p>
          <p className="text-xs text-gray-400 mt-1">Create a contract or connect Documenso webhooks to sync automatically</p>
        </div>
      ) : (
        <div className="space-y-3">
          {contracts.map(c => (
            <ContractRow
              key={c.id}
              contract={c}
              onStatusChange={handleStatusChange}
              onDelete={handleDelete}
              forceOpen={deepLinkId === c.id}
            />
          ))}
        </div>
      )}

      {showNew && (
        <NewContractModal
          onClose={() => setShowNew(false)}
          onCreated={c => {
            setContracts(prev => [c, ...prev])
            setShowNew(false)
            load()
          }}
        />
      )}
    </div>
  )
}
