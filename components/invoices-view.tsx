"use client"

import { useState, useEffect, useCallback, useRef } from "react"
import { useSearchParams } from "next/navigation"
import Link from "next/link"
import { AiModeBadge } from "@/components/ai-mode-badge"
import { Plus, FileText, CheckCircle2, Clock, AlertTriangle, XCircle, Send, Eye, DollarSign, Trash2, ChevronDown, ChevronUp, X, Loader2 } from "lucide-react"
import { useCRM } from "@/lib/crm-context"
import { loadInvoicesWorkspace } from "@/lib/invoices-workspace"

interface LineItem {
  description: string
  quantity: number
  unit_price_cents: number
  amount_cents: number
}

interface Invoice {
  id: string
  invoice_number: string
  title: string
  status: string
  contact_id: string | null
  contact_name: string | null
  contact_email: string | null
  contact_company: string | null
  subtotal_cents: number
  tax_cents: number
  total_cents: number
  issued_date: string
  due_date: string | null
  paid_date: string | null
  sent_at: string | null
  line_items: LineItem[]
  notes: string | null
  proposal_id: string | null
  mercury_slug: string | null
  created_at: string
}

interface Summary {
  total: string
  paid_count: string
  outstanding_count: string
  overdue_count: string
  paid_total_cents: string
  outstanding_cents: string
  overdue_cents: string
}

const STATUS_CONFIG: Record<string, { label: string; color: string; icon: typeof Clock }> = {
  draft:     { label: "Draft",      color: "bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400",     icon: FileText },
  sent:      { label: "Sent",       color: "bg-blue-100 text-blue-700 dark:bg-blue-900 dark:text-blue-300",     icon: Send },
  viewed:    { label: "Viewed",     color: "bg-purple-100 text-purple-700 dark:bg-purple-900 dark:text-purple-300", icon: Eye },
  paid:      { label: "Paid",       color: "bg-green-100 text-green-700 dark:bg-green-900 dark:text-green-300", icon: CheckCircle2 },
  overdue:   { label: "Overdue",    color: "bg-red-100 text-red-700 dark:bg-red-900 dark:text-red-300",         icon: AlertTriangle },
  cancelled: { label: "Cancelled",  color: "bg-gray-100 text-gray-500 dark:bg-gray-800 dark:text-gray-500",     icon: XCircle },
  void:      { label: "Void",       color: "bg-gray-100 text-gray-400 dark:bg-gray-800 dark:text-gray-600",     icon: XCircle },
}

function fmt(cents: number | string) {
  const n = typeof cents === "string" ? parseInt(cents) : cents
  return "$" + (n / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

function fmtDate(iso: string | null) {
  if (!iso) return "—"
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })
}

function isOverdue(invoice: Invoice) {
  return invoice.status !== "paid" && invoice.due_date && new Date(invoice.due_date) < new Date()
}

// ── New Invoice Modal ───────────────────────────────────────────────────────
function NewInvoiceModal({ onClose, onCreated }: { onClose: () => void; onCreated: () => void }) {
  const { contacts } = useCRM()
  const [title, setTitle] = useState("")
  const [contactId, setContactId] = useState("")
  const [dueDate, setDueDate] = useState("")
  const [notes, setNotes] = useState("")
  const [lineItems, setLineItems] = useState<LineItem[]>([
    { description: "", quantity: 1, unit_price_cents: 0, amount_cents: 0 }
  ])
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  function updateLine(i: number, field: keyof LineItem, value: string | number) {
    setLineItems(prev => {
      const next = [...prev]
      next[i] = { ...next[i], [field]: value }
      if (field === "quantity" || field === "unit_price_cents") {
        next[i].amount_cents = Math.round(next[i].quantity * next[i].unit_price_cents)
      }
      return next
    })
  }

  function addLine() {
    setLineItems(prev => [...prev, { description: "", quantity: 1, unit_price_cents: 0, amount_cents: 0 }])
  }

  function removeLine(i: number) {
    setLineItems(prev => prev.filter((_, idx) => idx !== i))
  }

  const subtotal = lineItems.reduce((s, l) => s + l.amount_cents, 0)

  async function handleSubmit() {
    if (!title.trim()) { setError("Title is required"); return }
    setSaving(true); setError(null)
    try {
      const res = await fetch("/api/invoices", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          contact_id: contactId || null,
          due_date: dueDate || null,
          notes: notes || null,
          line_items: lineItems.filter(l => l.description.trim()),
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || "Failed")
      onCreated()
      onClose()
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to create invoice")
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
      <div className="bg-card border border-border rounded-xl shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between px-6 py-4 border-b border-border">
          <h2 className="font-semibold text-foreground">New Invoice</h2>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground"><X className="h-4 w-4" /></button>
        </div>
        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {error && <div className="text-sm text-destructive bg-destructive/10 rounded-lg px-3 py-2">{error}</div>}

          <div className="grid grid-cols-2 gap-4">
            <div className="col-span-2">
              <label className="text-xs text-muted-foreground mb-1 block">Title *</label>
              <input
                className="w-full bg-secondary/50 border border-border rounded-lg px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                placeholder="e.g. Website Redesign — Phase 1"
                value={title}
                onChange={e => setTitle(e.target.value)}
              />
            </div>
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Client</label>
              <select
                className="w-full bg-secondary/50 border border-border rounded-lg px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                value={contactId}
                onChange={e => setContactId(e.target.value)}
              >
                <option value="">No client</option>
                {contacts.map(c => (
                  <option key={c.id} value={c.id}>{c.name}{c.company ? ` — ${c.company}` : ""}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Due Date</label>
              <input
                type="date"
                className="w-full bg-secondary/50 border border-border rounded-lg px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                value={dueDate}
                onChange={e => setDueDate(e.target.value)}
              />
            </div>
          </div>

          {/* Line items */}
          <div>
            <label className="text-xs text-muted-foreground mb-2 block">Line Items</label>
            <div className="space-y-2">
              {lineItems.map((line, i) => (
                <div key={i} className="grid grid-cols-12 gap-2 items-center">
                  <input
                    className="col-span-6 bg-secondary/50 border border-border rounded-lg px-3 py-1.5 text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                    placeholder="Description"
                    value={line.description}
                    onChange={e => updateLine(i, "description", e.target.value)}
                  />
                  <input
                    type="number"
                    min="1"
                    className="col-span-2 bg-secondary/50 border border-border rounded-lg px-3 py-1.5 text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                    placeholder="Qty"
                    value={line.quantity}
                    onChange={e => updateLine(i, "quantity", parseFloat(e.target.value) || 1)}
                  />
                  <div className="col-span-3 relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm">$</span>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      className="w-full bg-secondary/50 border border-border rounded-lg pl-6 pr-3 py-1.5 text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                      placeholder="0.00"
                      value={(line.unit_price_cents / 100).toFixed(2)}
                      onChange={e => updateLine(i, "unit_price_cents", Math.round(parseFloat(e.target.value || "0") * 100))}
                    />
                  </div>
                  <button onClick={() => removeLine(i)} className="col-span-1 flex items-center justify-center text-muted-foreground hover:text-destructive">
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
            <button onClick={addLine} className="mt-2 text-xs text-primary hover:text-primary/80 flex items-center gap-1">
              <Plus className="h-3 w-3" /> Add line
            </button>
          </div>

          <div className="flex justify-end text-sm">
            <span className="text-muted-foreground mr-2">Subtotal:</span>
            <span className="font-semibold text-foreground">{fmt(subtotal)}</span>
          </div>

          <div>
            <label className="text-xs text-muted-foreground mb-1 block">Notes</label>
            <textarea
              rows={2}
              className="w-full bg-secondary/50 border border-border rounded-lg px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-primary resize-none"
              placeholder="Payment terms, bank details, etc."
              value={notes}
              onChange={e => setNotes(e.target.value)}
            />
          </div>
        </div>
        <div className="px-6 py-4 border-t border-border flex justify-end gap-3">
          <button onClick={onClose} className="px-4 py-2 text-sm text-muted-foreground hover:text-foreground rounded-lg hover:bg-secondary/50">Cancel</button>
          <button
            onClick={handleSubmit}
            disabled={saving}
            className="px-5 py-2 text-sm font-medium bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 disabled:opacity-50"
          >
            {saving ? "Creating..." : "Create Invoice"}
          </button>
        </div>
      </div>
    </div>
  )
}

// ── Invoice Row ─────────────────────────────────────────────────────────────
function InvoiceRow({ invoice, onUpdate, forceOpen = false }: { invoice: Invoice; onUpdate: () => void; forceOpen?: boolean }) {
  const [expanded, setExpanded] = useState(forceOpen)
  useEffect(() => { if (forceOpen) setExpanded(true) }, [forceOpen])
  const [updating, setUpdating] = useState(false)
  const [sending, setSending] = useState(false)
  const [sendError, setSendError] = useState<string | null>(null)
  const [paymentUrl, setPaymentUrl] = useState<string | null>(
    invoice.mercury_slug ? `https://app.mercury.com/pay/${invoice.mercury_slug}` : null
  )
  const cfg = STATUS_CONFIG[invoice.status] ?? STATUS_CONFIG.draft
  const Icon = cfg.icon
  const overdue = isOverdue(invoice)

  async function setStatus(status: string) {
    setUpdating(true)
    const body: Record<string, string> = { status }
    if (status === "paid") body.paid_date = new Date().toISOString().split("T")[0]
    if (status === "sent") body.sent_at = new Date().toISOString()
    await fetch(`/api/invoices?id=${invoice.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    })
    setUpdating(false)
    onUpdate()
  }

  async function sendInvoice() {
    setSendError(null)
    if (!invoice.contact_email) {
      setSendError("No contact email on this invoice.")
      return
    }
    if (!confirm(`Send invoice ${invoice.invoice_number} to ${invoice.contact_email} via Documenso?`)) return
    setSending(true)
    try {
      const res = await fetch(`/api/invoices/${invoice.id}/send`, { method: "POST" })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || "Failed to send")
      if (data.paymentPageUrl) setPaymentUrl(data.paymentPageUrl)
      onUpdate()
    } catch (e) {
      setSendError(e instanceof Error ? e.message : "Failed to send invoice")
    } finally {
      setSending(false)
    }
  }

  async function voidInvoice() {
    if (!confirm("Void this invoice?")) return
    await fetch(`/api/invoices?id=${invoice.id}`, { method: "DELETE" })
    onUpdate()
  }

  return (
    <div
      id={`invoice-row-${invoice.id}`}
      className={`bg-card border rounded-xl overflow-hidden transition-colors ${
        overdue ? "border-red-500/30" : "border-border"
      } ${forceOpen ? "ring-2 ring-primary/40 border-primary/60" : ""}`}
    >
      <div
        className="flex items-center gap-4 px-5 py-4 cursor-pointer hover:bg-secondary/20"
        onClick={() => setExpanded(e => !e)}
      >
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-medium text-foreground text-sm">{invoice.invoice_number}</span>
            <span className="text-muted-foreground text-sm truncate">{invoice.title}</span>
          </div>
          {invoice.contact_name && (
            <div className="text-xs text-muted-foreground mt-0.5">
              {invoice.contact_name}{invoice.contact_company ? ` · ${invoice.contact_company}` : ""}
            </div>
          )}
        </div>

        <div className="hidden sm:flex items-center gap-6 text-xs text-muted-foreground shrink-0">
          <div>
            <div className="text-muted-foreground/60">Issued</div>
            <div>{fmtDate(invoice.issued_date)}</div>
          </div>
          <div>
            <div className={`${overdue ? "text-destructive/70" : "text-muted-foreground/60"}`}>Due</div>
            <div className={overdue ? "text-destructive font-medium" : ""}>{fmtDate(invoice.due_date)}</div>
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <span className="text-base font-bold text-foreground">{fmt(invoice.total_cents)}</span>
          <span className={`flex items-center gap-1 text-xs px-2 py-1 rounded-full font-medium ${cfg.color}`}>
            <Icon className="h-3 w-3" />
            {cfg.label}
          </span>
          {expanded ? <ChevronUp className="h-4 w-4 text-muted-foreground" /> : <ChevronDown className="h-4 w-4 text-muted-foreground" />}
        </div>
      </div>

      {expanded && (
        <div className="border-t border-border px-5 py-4 space-y-4">
          {/* Line items */}
          {invoice.line_items.length > 0 && (
            <table className="w-full text-sm">
              <thead>
                <tr className="text-xs text-muted-foreground border-b border-border">
                  <th className="text-left pb-2 font-medium">Description</th>
                  <th className="text-right pb-2 font-medium w-12">Qty</th>
                  <th className="text-right pb-2 font-medium w-24">Unit Price</th>
                  <th className="text-right pb-2 font-medium w-24">Amount</th>
                </tr>
              </thead>
              <tbody>
                {invoice.line_items.map((l, i) => (
                  <tr key={i} className="border-b border-border/50 last:border-0">
                    <td className="py-2 text-foreground">{l.description}</td>
                    <td className="py-2 text-right text-muted-foreground">{l.quantity}</td>
                    <td className="py-2 text-right text-muted-foreground">{fmt(l.unit_price_cents)}</td>
                    <td className="py-2 text-right font-medium text-foreground">{fmt(l.amount_cents)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td colSpan={3} className="pt-2 text-right text-xs text-muted-foreground">Total</td>
                  <td className="pt-2 text-right font-bold text-foreground">{fmt(invoice.total_cents)}</td>
                </tr>
              </tfoot>
            </table>
          )}

          {invoice.notes && (
            <p className="text-xs text-muted-foreground border-t border-border/50 pt-3">{invoice.notes}</p>
          )}

          {/* Mercury payment link */}
          {paymentUrl && (
            <div className="flex items-center gap-2 text-xs bg-blue-500/10 border border-blue-500/20 rounded-lg px-3 py-2">
              <span className="text-muted-foreground">Payment link:</span>
              <a
                href={paymentUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-blue-400 hover:text-blue-300 font-mono truncate"
              >
                {paymentUrl}
              </a>
              <button
                onClick={() => { navigator.clipboard.writeText(paymentUrl) }}
                className="ml-auto text-muted-foreground hover:text-foreground shrink-0"
                title="Copy link"
              >
                Copy
              </button>
            </div>
          )}

          {/* Actions */}
          {sendError && (
            <div className="text-xs text-destructive bg-destructive/10 rounded-lg px-3 py-2 mb-2">{sendError}</div>
          )}
          <div className="flex items-center gap-2 flex-wrap pt-1">
            {(invoice.status === "draft" || invoice.status === "sent") && invoice.contact_email && (
              <button
                onClick={sendInvoice}
                disabled={sending}
                className="text-xs px-3 py-1.5 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 flex items-center gap-1"
                title="Generate PDF and send via Documenso"
              >
                {sending ? <Loader2 className="h-3 w-3 animate-spin" /> : <Send className="h-3 w-3" />}
                {sending ? "Sending…" : (<span className="inline-flex items-center gap-1.5">Send Invoice <AiModeBadge mode="act" /></span>)}
              </button>
            )}
            {invoice.status === "draft" && !invoice.contact_email && (
              <button onClick={() => setStatus("sent")} disabled={updating} className="text-xs px-3 py-1.5 bg-secondary text-muted-foreground rounded-lg hover:bg-secondary/80 disabled:opacity-50 flex items-center gap-1">
                <Send className="h-3 w-3" /> Mark Sent
              </button>
            )}
            {(invoice.status === "sent" || invoice.status === "viewed" || invoice.status === "overdue") && (
              <button onClick={() => setStatus("paid")} disabled={updating} className="text-xs px-3 py-1.5 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 disabled:opacity-50 flex items-center gap-1">
                <CheckCircle2 className="h-3 w-3" /> Mark Paid
              </button>
            )}
            {invoice.status !== "paid" && invoice.status !== "void" && invoice.status !== "cancelled" && (
              <button onClick={() => setStatus("overdue")} disabled={updating} className="text-xs px-3 py-1.5 bg-red-600/20 text-red-500 rounded-lg hover:bg-red-600/30 disabled:opacity-50 flex items-center gap-1">
                <AlertTriangle className="h-3 w-3" /> Mark Overdue
              </button>
            )}
            {invoice.status !== "void" && invoice.status !== "paid" && (
              <button onClick={voidInvoice} className="text-xs px-3 py-1.5 text-muted-foreground hover:text-destructive flex items-center gap-1 ml-auto">
                <Trash2 className="h-3 w-3" /> Void
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

// ── Main View ───────────────────────────────────────────────────────────────
export function InvoicesView() {
  const searchParams = useSearchParams()
  const statusParam = searchParams.get("status")
  const deepLinkId = searchParams.get("id")
  const invoiceStatusFilters = new Set(["all", "draft", "sent", "overdue", "paid"])
  const safeStatus = statusParam && invoiceStatusFilters.has(statusParam) ? statusParam : "all"
  const [invoices, setInvoices] = useState<Invoice[]>([])
  const [summary, setSummary] = useState<Summary | null>(null)
  const [loading, setLoading] = useState(true)
  const [filter, setFilter] = useState(safeStatus)
  const [showNew, setShowNew] = useState(false)
  const [deepLinkMiss, setDeepLinkMiss] = useState<string | null>(null)
  const [deepLinkFailed, setDeepLinkFailed] = useState(false)
  const deepLinkHandled = useRef<string | null>(null)
  const loadInFlight = useRef(false)
  const loadGeneration = useRef(0)

  useEffect(() => {
    setFilter(statusParam && invoiceStatusFilters.has(statusParam) ? statusParam : "all")
  }, [statusParam])

  const fetchInvoices = useCallback(async () => {
    const generation = ++loadGeneration.current
    // Ref, not state: effects reading `loading` from the render closure see it
    // one commit late, which is exactly the stale-false window that let the
    // reveal effect below latch during an in-flight refetch. `loading` stays
    // put during refetches on purpose: flipping it here would unmount every
    // InvoiceRow, closing manually expanded rows and hiding the payment link
    // of an invoice just sent. Only the initial load shows the loading branch.
    loadInFlight.current = true
    try {
      let summaryPayload: Summary | null = null
      const request: typeof fetch = async (input, init) => {
        const response = await fetch(input, init)
        const url = String(input)
        if (response.ok && url.includes('/api/invoices') && !url.includes('id=')) {
          const clone = response.clone()
          try {
            const body = await clone.json()
            if (body?.summary) summaryPayload = body.summary
          } catch { /* ignore non-JSON */ }
        }
        return response
      }
      const result = await loadInvoicesWorkspace(request, { status: filter, exactId: deepLinkId })
      if (generation !== loadGeneration.current) return
      setInvoices(result.list as Invoice[])
      if (summaryPayload) setSummary(summaryPayload)
      if (deepLinkId && result.exactFailed) {
        setDeepLinkFailed(true)
        setDeepLinkMiss("Could not confirm that invoice. Retry, or clear the link and browse the list.")
      } else if (deepLinkId && result.exactMissing) {
        setDeepLinkFailed(false)
        setDeepLinkMiss("That invoice is no longer available.")
      } else {
        setDeepLinkFailed(false)
        setDeepLinkMiss(null)
      }
    } catch {
      if (generation !== loadGeneration.current) return
      setDeepLinkFailed(true)
      setDeepLinkMiss("Could not load invoices.")
    } finally {
      if (generation === loadGeneration.current) {
        setLoading(false)
        loadInFlight.current = false
      }
    }
  }, [filter, deepLinkId])

  useEffect(() => { fetchInvoices() }, [fetchInvoices])

  // Reveal the deep-linked row only once a settled list actually contains it.
  // A refetch triggered by a new ?id= runs while rows stay mounted, so
  // `loading` from the render closure is false and `invoices` is the old
  // list — neither can be trusted to say "the row is rendered".
  // The in-flight ref is set synchronously by fetchInvoices and cleared in
  // its finally, so this effect holds the latch until the fresh list
  // commits, then scrolls the rendered row exactly once.
  useEffect(() => {
    if (!deepLinkId || deepLinkHandled.current === deepLinkId) return
    if (loadInFlight.current) return
    if (!invoices.some(inv => inv.id === deepLinkId)) return
    deepLinkHandled.current = deepLinkId
    requestAnimationFrame(() => {
      document.getElementById(`invoice-row-${deepLinkId}`)?.scrollIntoView({ block: "center" })
    })
  }, [deepLinkId, invoices, loading])

  const FILTERS = [
    { id: "all", label: "All" },
    { id: "draft", label: "Draft" },
    { id: "sent", label: "Sent" },
    { id: "overdue", label: "Overdue" },
    { id: "paid", label: "Paid" },
  ]

  return (
    <div className="p-6 space-y-6 max-w-5xl mx-auto">
      {showNew && <NewInvoiceModal onClose={() => setShowNew(false)} onCreated={fetchInvoices} />}

      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-lg font-semibold text-foreground">Invoices</h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Billables and collection · <Link href="/finance" className="text-primary hover:underline">Money desk</Link>
            {" · "}
            <Link href="/unmatched-payments" className="text-primary hover:underline">Unmatched</Link>
          </p>
        </div>
        <button
          onClick={() => setShowNew(true)}
          className="flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded-lg text-sm font-medium hover:bg-primary/90"
        >
          <Plus className="h-4 w-4" /> New Invoice
        </button>
      </div>

      {/* Summary cards */}
      {summary && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="bg-card border border-border rounded-xl p-4">
            <div className="text-xs text-muted-foreground mb-1">Outstanding</div>
            <div className="text-xl font-bold text-blue-400">{fmt(summary.outstanding_cents)}</div>
            <div className="text-xs text-muted-foreground mt-0.5">{summary.outstanding_count} invoices</div>
          </div>
          <div className="bg-card border border-border rounded-xl p-4">
            <div className="text-xs text-muted-foreground mb-1">Overdue</div>
            <div className={`text-xl font-bold ${parseInt(summary.overdue_cents) > 0 ? "text-destructive" : "text-muted-foreground"}`}>
              {fmt(summary.overdue_cents)}
            </div>
            <div className="text-xs text-muted-foreground mt-0.5">{summary.overdue_count} invoices</div>
          </div>
          <div className="bg-card border border-border rounded-xl p-4">
            <div className="text-xs text-muted-foreground mb-1">Collected</div>
            <div className="text-xl font-bold text-emerald-400">{fmt(summary.paid_total_cents)}</div>
            <div className="text-xs text-muted-foreground mt-0.5">{summary.paid_count} paid</div>
          </div>
          <div className="bg-card border border-border rounded-xl p-4">
            <div className="text-xs text-muted-foreground mb-1">Total Invoices</div>
            <div className="text-xl font-bold text-foreground">{summary.total}</div>
          </div>
        </div>
      )}

      {deepLinkMiss && (
        <div role="status" className="text-sm rounded-lg border border-border bg-card px-4 py-3 text-muted-foreground flex items-center justify-between gap-3">
          <span>{deepLinkMiss}</span>
          {deepLinkFailed && (
            <button type="button" onClick={fetchInvoices} className="underline text-primary shrink-0">Retry</button>
          )}
        </div>
      )}

      {/* Filters */}
      <div className="flex gap-2 flex-wrap">
        {FILTERS.map(f => (
          <button
            key={f.id}
            onClick={() => setFilter(f.id)}
            className={`text-xs px-3 py-1.5 rounded-lg font-medium transition-colors ${
              filter === f.id
                ? "bg-primary text-primary-foreground"
                : "bg-secondary/50 text-muted-foreground hover:text-foreground"
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {/* Invoice list */}
      {loading ? (
        <div className="text-center py-16 text-muted-foreground text-sm">Loading invoices...</div>
      ) : invoices.length === 0 ? (
        <div className="text-center py-16">
          <DollarSign className="h-10 w-10 text-muted-foreground/30 mx-auto mb-3" />
          <p className="text-muted-foreground text-sm">No invoices yet</p>
          <button onClick={() => setShowNew(true)} className="mt-3 text-xs text-primary hover:text-primary/80">
            Create your first invoice →
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {invoices.map(inv => (
            <InvoiceRow key={inv.id} invoice={inv} onUpdate={fetchInvoices} forceOpen={deepLinkId === inv.id} />
          ))}
        </div>
      )}
    </div>
  )
}
