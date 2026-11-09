"use client"

import { Suspense, useEffect, useRef, useState } from "react"
import { useSearchParams } from "next/navigation"
import { useCRM } from "@/lib/crm-context"
import Link from "next/link"
import { AlertCircle, Search, X } from "lucide-react"
import { toast } from "sonner"
import { loadUnmatchedPaymentsWorkspace, type UnmatchedPaymentRecord } from "@/lib/unmatched-payments-workspace"

type UnmatchedPayment = UnmatchedPaymentRecord

interface Contact {
  id: string
  name: string
  email: string | null
  company: string | null
}

function fmt(cents: number) {
  return "$" + (cents / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

function fmtDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })
}

const TYPE_COLORS: Record<string, string> = {
  charge: "bg-emerald-100 text-emerald-700 dark:bg-emerald-900 dark:text-emerald-300",
  payment_intent: "bg-blue-100 text-blue-700 dark:bg-blue-900 dark:text-blue-300",
  invoice: "bg-purple-100 text-purple-700 dark:bg-purple-900 dark:text-purple-300",
  refund: "bg-red-100 text-red-700 dark:bg-red-900 dark:text-red-300",
}

function ContactSearch({ onSelect, onClose }: { onSelect: (contactId: string) => void; onClose: () => void }) {
  const { contacts } = useCRM()
  const [search, setSearch] = useState("")

  const filtered = contacts.filter(c =>
    c.name.toLowerCase().includes(search.toLowerCase()) ||
    (c.email && c.email.toLowerCase().includes(search.toLowerCase())) ||
    (c.company && c.company.toLowerCase().includes(search.toLowerCase()))
  ).slice(0, 8)

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
      <div className="bg-card border border-border rounded-xl shadow-2xl w-full max-w-md flex flex-col">
        <div className="flex items-center justify-between px-5 py-4 border-b border-border">
          <h3 className="font-semibold text-foreground text-sm">Assign to Contact</h3>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="p-4">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <input
              autoFocus
              type="text"
              placeholder="Search by name, email, or company..."
              value={search}
              onChange={e => setSearch(e.target.value)}
              className="w-full bg-secondary/50 border border-border rounded-lg pl-10 pr-3 py-2 text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
            />
          </div>
        </div>
        <div className="max-h-[320px] overflow-y-auto px-4 pb-4 space-y-1">
          {filtered.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground text-sm">
              {search ? "No contacts found" : "No contacts available"}
            </div>
          ) : (
            filtered.map(c => (
              <button
                key={c.id}
                onClick={() => onSelect(c.id)}
                className="w-full text-left px-3 py-2.5 rounded-lg hover:bg-secondary/50 transition-colors"
              >
                <div className="text-sm font-medium text-foreground">{c.name}</div>
                {(c.email || c.company) && (
                  <div className="text-xs text-muted-foreground mt-0.5">
                    {[c.email, c.company].filter(Boolean).join(" · ")}
                  </div>
                )}
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  )
}

function PaymentRow({ payment, onAssigned, highlight }: { payment: UnmatchedPayment; onAssigned: () => void; highlight: boolean }) {
  const [showSearch, setShowSearch] = useState(false)
  const [assigning, setAssigning] = useState(false)

  // The deep-link handler asks this exact row to open its Assign modal.
  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent).detail as { id?: string } | null
      if (detail?.id === payment.id && !payment.contact_id) setShowSearch(true)
    }
    window.addEventListener("payments:open-assign", handler)
    return () => window.removeEventListener("payments:open-assign", handler)
  }, [payment.id, payment.contact_id])

  async function handleAssign(contactId: string) {
    setAssigning(true)
    try {
      const res = await fetch("/api/stripe/unmatched", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ paymentId: payment.id, contactId }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || "Failed to assign")
      toast.success("Payment assigned to contact")
      setShowSearch(false)
      onAssigned()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to assign payment")
    } finally {
      setAssigning(false)
    }
  }

  const typeColor = TYPE_COLORS[payment.type] ?? "bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400"

  return (
    <>
      {showSearch && <ContactSearch onSelect={handleAssign} onClose={() => setShowSearch(false)} />}
      <div
        id={`payment-row-${payment.id}`}
        className={`bg-card border rounded-xl px-5 py-4 hover:bg-secondary/20 transition-colors ${
          highlight ? "border-primary/60 ring-2 ring-primary/40" : "border-border"
        }`}
      >
        <div className="flex items-center gap-4">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-sm font-medium text-foreground">{fmtDate(payment.stripe_created_at)}</span>
              <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${typeColor}`}>
                {payment.type}
              </span>
              {payment.status && (
                <span className="text-xs px-2 py-0.5 rounded-full bg-secondary/50 text-muted-foreground">
                  {payment.status}
                </span>
              )}
            </div>
            {payment.description && (
              <div className="text-xs text-muted-foreground mt-1">{payment.description}</div>
            )}
            {payment.stripe_customer_id && (
              <div className="text-xs text-muted-foreground/70 mt-0.5 font-mono">
                {payment.stripe_customer_id}
              </div>
            )}
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <span className="text-base font-bold text-foreground">{fmt(payment.amount_cents)}</span>
            {payment.contact_id ? (
              <span className="text-xs px-3 py-1.5 rounded-lg bg-secondary text-muted-foreground font-medium">
                Already assigned
              </span>
            ) : (
              <button
                onClick={() => setShowSearch(true)}
                disabled={assigning}
                className="text-xs px-3 py-1.5 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 disabled:opacity-50 font-medium"
              >
                {assigning ? "..." : "Assign"}
              </button>
            )}
          </div>
        </div>
      </div>
    </>
  )
}

export function UnmatchedPaymentsView() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-muted-foreground">Loading payments…</div>}>
      <UnmatchedPaymentsViewInner />
    </Suspense>
  )
}

function UnmatchedPaymentsViewInner() {
  const searchParams = useSearchParams()
  const deepLinkId = searchParams.get("id")
  const deepLinkHandled = useRef<string | null>(null)
  const [highlightId, setHighlightId] = useState<string | null>(null)
  const [payments, setPayments] = useState<UnmatchedPayment[]>([])
  const [loading, setLoading] = useState(true)
  const [deepLinkMiss, setDeepLinkMiss] = useState<string | null>(null)
  const [deepLinkFailed, setDeepLinkFailed] = useState(false)
  const loadGeneration = useRef(0)

  async function fetchPayments() {
    const generation = ++loadGeneration.current
    try {
      const result = await loadUnmatchedPaymentsWorkspace(fetch, deepLinkId)
      if (generation !== loadGeneration.current) return
      setPayments(result.list)
      if (deepLinkId && result.exactFailed) {
        // The list loaded; only the exact lookup failed. Keep the list and
        // explain what happened instead of silently showing a capped list
        // without the linked payment.
        setDeepLinkFailed(true)
        setDeepLinkMiss("Could not confirm that payment. It may still be below the list cap — retry, or scroll the list below.")
      } else if (deepLinkId && result.exactMissing) {
        setDeepLinkFailed(false)
        setDeepLinkMiss("That payment is no longer available. It may already be assigned or removed.")
      } else if (deepLinkId && result.exact?.contact_id) {
        setDeepLinkFailed(false)
        setDeepLinkMiss("This payment is already assigned to a contact. It is shown for the deep link only.")
      } else {
        setDeepLinkFailed(false)
        setDeepLinkMiss(null)
      }
    } catch {
      if (generation !== loadGeneration.current) return
      toast.error("Failed to load unmatched payments")
    } finally {
      if (generation === loadGeneration.current) setLoading(false)
    }
  }

  useEffect(() => { fetchPayments() }, [deepLinkId])

  // Deep-link from Today / Needs Attention: /unmatched-payments?id= —
  // highlight the payment and open Assign only when it is still unmatched.
  useEffect(() => {
    if (!deepLinkId || deepLinkHandled.current === deepLinkId) return
    const match = payments.find(p => p.id === deepLinkId)
    if (!match) return
    deepLinkHandled.current = deepLinkId
    setHighlightId(deepLinkId)
    requestAnimationFrame(() => {
      document.getElementById(`payment-row-${deepLinkId}`)?.scrollIntoView({ block: "center" })
    })
    if (!match.contact_id) {
      window.dispatchEvent(new CustomEvent("payments:open-assign", { detail: { id: deepLinkId } }))
    }
    const timer = setTimeout(() => setHighlightId(null), 6000)
    return () => clearTimeout(timer)
  }, [deepLinkId, payments])

  function handleAssigned() {
    fetchPayments()
  }

  const unmatchedCount = payments.filter(p => !p.contact_id).length
  const visiblePayments = payments

  return (
    <div className="p-6 space-y-6 max-w-4xl mx-auto">
      <div>
        <div className="flex items-center gap-2">
          <h1 className="text-lg font-semibold text-foreground">Unmatched Payments</h1>
          {unmatchedCount > 0 && (
            <span className="text-xs px-2 py-1 bg-amber-500/20 text-amber-500 rounded-md font-semibold tabular-nums">
              {unmatchedCount}
            </span>
          )}
        </div>
        <p className="text-xs text-muted-foreground mt-0.5">
          Stripe payments not yet linked · <Link href="/finance" className="text-primary hover:underline">Money desk</Link>
          {" · "}
          <Link href="/invoices" className="text-primary hover:underline">Invoices</Link>
        </p>
      </div>

      {deepLinkMiss && (
        <div role="status" className="text-sm rounded-lg border border-border bg-card px-4 py-3 text-muted-foreground flex items-center gap-2 flex-wrap">
          <span className="flex-1 min-w-[14rem]">{deepLinkMiss}</span>
          {deepLinkFailed && (
            <button
              onClick={() => { setLoading(true); fetchPayments() }}
              className="text-xs font-medium text-amber-600 hover:text-amber-500 underline underline-offset-2 shrink-0"
            >
              Retry
            </button>
          )}
        </div>
      )}

      {loading ? (
        <div className="text-center py-16 text-muted-foreground text-sm">Loading payments...</div>
      ) : unmatchedCount === 0 && visiblePayments.length === 0 ? (
        <div className="text-center py-16">
          <AlertCircle className="h-10 w-10 text-muted-foreground/30 mx-auto mb-3" />
          <p className="text-muted-foreground text-sm">No unmatched payments</p>
          <p className="text-xs text-muted-foreground/70 mt-1">All payments are assigned to contacts</p>
        </div>
      ) : unmatchedCount === 0 && visiblePayments.every(p => p.contact_id) ? (
        <div className="space-y-3">
          {visiblePayments.map(p => (
            <PaymentRow key={p.id} payment={p} onAssigned={handleAssigned} highlight={highlightId === p.id} />
          ))}
          <div className="text-center py-8">
            <p className="text-muted-foreground text-sm">No unmatched payments</p>
            <p className="text-xs text-muted-foreground/70 mt-1">All open payments are assigned to contacts</p>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {visiblePayments.map(p => (
            <PaymentRow key={p.id} payment={p} onAssigned={handleAssigned} highlight={highlightId === p.id} />
          ))}
        </div>
      )}
    </div>
  )
}
