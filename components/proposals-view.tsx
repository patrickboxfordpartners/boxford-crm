"use client"

import { useEffect, useRef, useState, useCallback } from "react"
import Link from "next/link"
import { loadProposalWorkspace } from "@/lib/proposal-workspace"
import { AiModeBadge } from "@/components/ai-mode-badge"
import { useRouter, useSearchParams } from "next/navigation"
import { FileText, ExternalLink, Trash2, Clock, CheckCircle2, Send, XCircle, Eye, Mail, DollarSign, RefreshCw, History, RotateCcw, TrendingUp, Copy, Check, MessageSquare, Plus, Search, FileSignature } from "lucide-react"
import { toast } from "sonner"
import { buildImessageHref, buildProposalSmsBody } from "@/lib/imessage"
import { useCRM } from "@/lib/crm-context"

interface Proposal {
  id: string
  company_name: string
  contact_name: string
  contact_email: string | null
  company_url: string | null
  status: string
  contact_id: string | null
  pipeline_item_id: string | null
  selected_tier_price: string | null
  created_at: string
  updated_at: string
  first_viewed_at: string | null
  deposit_amount_cents: number | null
  selected_tier_name: string | null
}

const STATUS_CONFIG: Record<string, { label: string; color: string; icon: typeof Clock }> = {
  draft:    { label: "Draft",    color: "bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400", icon: Clock },
  sent:     { label: "Sent",     color: "bg-blue-100 text-blue-700 dark:bg-blue-900 dark:text-blue-300", icon: Send },
  viewed:   { label: "Viewed",   color: "bg-primary/10 text-primary", icon: Eye },
  accepted: { label: "Accepted", color: "bg-green-100 text-green-700 dark:bg-green-900 dark:text-green-300", icon: CheckCircle2 },
  declined: { label: "Declined", color: "bg-red-100 text-red-700 dark:bg-red-900 dark:text-red-300", icon: XCircle },
}

export function ProposalsView() {
  const { contacts } = useCRM()
  const router = useRouter()
  const searchParams = useSearchParams()
  const [proposals, setProposals] = useState<Proposal[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const requestGeneration = useRef(0)
  const [filter, setFilter] = useState<string>("all")
  const [emailing, setEmailing] = useState<string | null>(null)
  const [finalLoading, setFinalLoading] = useState<string | null>(null)
  const [retainerModal, setRetainerModal] = useState<{ id: string; companyName: string } | null>(null)
  const [versionsModal, setVersionsModal] = useState<{ id: string; companyName: string } | null>(null)
  const [versions, setVersions] = useState<Array<{ id: string; version_number: number; saved_at: string }>>([])
  const [loadingVersions, setLoadingVersions] = useState(false)
  const [counterModal, setCounterModal] = useState<{ id: string; companyName: string } | null>(null)
  const [counterResult, setCounterResult] = useState<Record<string, unknown> | null>(null)
  const [counterLoading, setCounterLoading] = useState(false)
  const [retainerAmount, setRetainerAmount] = useState('')
  const [retainerLoading, setRetainerLoading] = useState(false)
  const [smsModal, setSmsModal] = useState<{ id: string; companyName: string; contactName: string } | null>(null)
  const [smsPhone, setSmsPhone] = useState('')
  const [smsMessage, setSmsMessage] = useState('')
  const [smsLoading, setSmsLoading] = useState(false)
  const [contractSending, setContractSending] = useState<string | null>(null)
  const [showGenerateModal, setShowGenerateModal] = useState(false)
  const [prefillData, setPrefillData] = useState<{companyName: string; contactName: string; contactEmail: string; companyUrl: string; brief: string} | null>(null)

  const prefillCompany = searchParams.get("company")
  // Linked-work chips use contact_id to list that contact's proposals —
  // not company=, which prefills the generate modal.
  const filterContactId = searchParams.get("contact_id")
  // Deep-link from Today / Needs Attention: /proposals?id= — reveal and
  // highlight the exact proposal the row pointed at.
  const deepLinkId = searchParams.get("id")
  const deepLinkHandled = useRef<string | null>(null)
  const [highlightId, setHighlightId] = useState<string | null>(null)
  const [contactFilterLabel, setContactFilterLabel] = useState<string | null>(null)

  useEffect(() => {
    fetchProposals(filterContactId)
    return () => { requestGeneration.current += 1 }
  }, [filterContactId, deepLinkId]) // eslint-disable-line react-hooks/exhaustive-deps

  // Do not latch until the proposal is actually present: the list loads
  // asynchronously, and latching on the empty list would lose the link.
  useEffect(() => {
    if (!deepLinkId) { deepLinkHandled.current = null; return }
    if (deepLinkHandled.current === deepLinkId) return
    if (!proposals.some(p => p.id === deepLinkId)) return
    deepLinkHandled.current = deepLinkId
    // A status filter can hide the row; reset to All so it shows.
    if (filter !== "all") setFilter("all")
    setHighlightId(deepLinkId)
    requestAnimationFrame(() => {
      document.getElementById(`proposal-row-${deepLinkId}`)?.scrollIntoView({ block: "center" })
    })
  }, [deepLinkId, proposals, filter])

  // Keep the clear timer on highlightId alone so changing the status
  // filter cannot cancel it and leave the row highlighted forever.
  useEffect(() => {
    if (!highlightId) return
    const timer = setTimeout(() => setHighlightId(null), 4000)
    return () => clearTimeout(timer)
  }, [highlightId])

  useEffect(() => {
    if (prefillCompany) {
      setPrefillData({
        companyName: prefillCompany,
        contactName: searchParams.get("contact") || "",
        contactEmail: searchParams.get("email") || "",
        companyUrl: searchParams.get("url") || "",
        brief: searchParams.get("brief") || "",
      })
      setShowGenerateModal(true)
    }
  }, [prefillCompany])

  async function fetchProposals(contactId?: string | null) {
    // Refreshes default to the currently filtered contact so an SMS/contract
    // send while viewing one contact's proposals reloads that contact's list
    // instead of silently swapping in every proposal under a contact header.
    const target = contactId ?? filterContactId
    const generation = ++requestGeneration.current
    setLoading(true)
    setLoadError(null)
    try {
      const list = await loadProposalWorkspace<Proposal>(fetch, target, deepLinkId)
      if (generation === requestGeneration.current) {
        setProposals(list)
        if (target) {
          const label = list[0]?.contact_name || list[0]?.company_name || "This contact"
          setContactFilterLabel(label)
        } else {
          setContactFilterLabel(null)
        }
      }
    } catch {
      if (generation === requestGeneration.current) {
        setLoadError("Could not load the proposal list. Retry to reload.")
        setProposals([])
        setContactFilterLabel(null)
      }
    } finally {
      // A superseded response leaves loading alone: the newer request that
      // replaced it owns the spinner.
      if (generation === requestGeneration.current) {
        setLoading(false)
      }
    }
  }

  async function openCounter(id: string, companyName: string) {
    setCounterResult(null)
    setCounterModal({ id, companyName })
    setCounterLoading(true)
    try {
      const res = await fetch('/api/proposals/counter', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ proposalId: id }),
      })
      const data = await res.json()
      setCounterResult(data.counter || null)
    } catch {
      setCounterResult({ error: 'Failed to generate counter-proposal.' })
    } finally {
      setCounterLoading(false)
    }
  }

  async function openVersions(id: string, companyName: string) {
    setVersionsModal({ id, companyName })
    setLoadingVersions(true)
    try {
      const res = await fetch(`/api/proposals/versions?proposal_id=${id}`)
      const data = await res.json()
      setVersions(data.versions || [])
    } finally {
      setLoadingVersions(false)
    }
  }

  async function restoreVersion(versionId: string) {
    if (!versionsModal) return
    if (!confirm('Restore this version? The current content will be saved as a new version.')) return
    await fetch('/api/proposals/versions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ proposal_id: versionsModal.id, version_id: versionId }),
    })
    setVersionsModal(null)
    toast.success('Version restored.')
  }

  async function handleEmail(id: string, contactEmail: string | null) {
    if (!contactEmail) {
      toast.error("No email address on file for this contact.")
      return
    }
    if (!confirm(`Send proposal link to ${contactEmail}?`)) return
    setEmailing(id)
    try {
      const res = await fetch("/api/proposals/email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ proposalId: id }),
      })
      const data = await res.json()
      if (data.success) {
        toast.success(`Sent to ${contactEmail}`)
        fetchProposals()
      } else {
        toast.error(data.error || "Failed to send email")
      }
    } catch {
      toast.error("Network error. Please try again.")
    } finally {
      setEmailing(null)
    }
  }

  async function handleSmsSubmit() {
    if (!smsModal || !smsPhone) return
    setSmsLoading(true)
    try {
      const res = await fetch('/api/proposals/sms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          proposalId: smsModal.id,
          phoneNumber: smsPhone,
          customMessage: smsMessage || undefined,
        }),
      })
      const data = await res.json()
      if (data.success) {
        toast.success(`SMS sent to ${smsPhone}`)
        setSmsModal(null)
        setSmsPhone('')
        setSmsMessage('')
        fetchProposals()
      } else {
        toast.error(data.error || 'Failed to send SMS')
      }
    } catch {
      toast.error('Network error. Please try again.')
    } finally {
      setSmsLoading(false)
    }
  }

  async function handleSendContract(id: string, clientName: string) {
    if (!confirm(`Send contract for e-signature to ${clientName}?`)) return
    setContractSending(id)
    try {
      const res = await fetch(`/api/proposals/${id}/contract`, { method: 'POST' })
      const data = await res.json()
      if (data.success) {
        toast.success('Contract sent for e-signature.')
        fetchProposals()
      } else {
        toast.error(data.error || 'Failed to send contract')
      }
    } catch {
      toast.error('Network error. Please try again.')
    } finally {
      setContractSending(null)
    }
  }

  async function handleFinalPayment(id: string) {
    setFinalLoading(id)
    try {
      const res = await fetch('/api/proposals/final-payment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ proposalId: id }),
      })
      const data = await res.json()
      if (data.url) {
        window.open(data.url, '_blank')
      } else {
        toast.error(data.error || 'Failed to create final payment checkout')
      }
    } catch {
      toast.error('Network error. Please try again.')
    } finally {
      setFinalLoading(null)
    }
  }

  async function handleRetainerSubmit() {
    if (!retainerModal || !retainerAmount || isNaN(parseFloat(retainerAmount))) return
    setRetainerLoading(true)
    try {
      const res = await fetch('/api/proposals/retainer', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ proposalId: retainerModal.id, monthlyAmount: retainerAmount }),
      })
      const data = await res.json()
      if (data.url) {
        window.open(data.url, '_blank')
        setRetainerModal(null)
        setRetainerAmount('')
      } else {
        toast.error(data.error || 'Failed to create retainer')
      }
    } catch {
      toast.error('Network error. Please try again.')
    } finally {
      setRetainerLoading(false)
    }
  }

  async function handleDelete(id: string) {
    if (!confirm("Delete this proposal?")) return
    try {
      const response = await fetch(`/api/proposals?id=${id}`, { method: "DELETE" })
      if (!response.ok) throw new Error("Delete failed")
      setProposals(prev => prev.filter(p => p.id !== id))
      // Clear a stale deep link so later refreshes (email/SMS/etc.) do not
      // re-request the deleted record and brick the workspace. Read the live
      // URL after await so a mid-delete navigation (Show all, another filter)
      // is not overwritten with the pre-request contact/id params.
      const params = new URLSearchParams(window.location.search)
      if (params.get("id") === id) {
        params.delete("id")
        const qs = params.toString()
        router.replace(qs ? `/proposals?${qs}` : "/proposals")
      }
    } catch { toast.error("Could not delete proposal. Please try again.") }
  }

  const filtered = filter === "all" ? proposals : proposals.filter(p => p.status === filter)

  const counts = proposals.reduce((acc, p) => {
    acc[p.status] = (acc[p.status] || 0) + 1
    return acc
  }, {} as Record<string, number>)

  if (loading) {
    return (
      <div className="flex-1 flex items-center justify-center">
        <div className="animate-pulse text-muted-foreground text-sm">Loading proposals...</div>
      </div>
    )
  }

  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      {/* Header */}
      <div className="px-6 py-4 border-b border-border/50 flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold">Proposals</h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            {filterContactId
              ? <>Linked to {contactFilterLabel || "contact"} · {proposals.length} shown · <button type="button" className="text-primary hover:underline" onClick={() => router.push("/proposals")}>Show all</button></>
              : <>{proposals.length} loaded · <Link href="/finance" className="text-primary hover:underline">Money desk</Link></>}
          </p>
        </div>
        <button
          onClick={() => setShowGenerateModal(true)}
          className="flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 transition-colors shadow-sm"
        >
          <Plus className="h-4 w-4" />
          Generate Proposal
          <AiModeBadge mode="draft" />
        </button>
      </div>

      {loadError && <div role="alert" className="px-6 py-4 border-b border-border text-sm text-destructive">{loadError} <button type="button" className="underline ml-2" onClick={() => fetchProposals()}>Retry</button></div>}
      <p className="px-6 py-2 text-xs text-muted-foreground border-b border-border">Draft creates editable content and may update linked CRM fields. Act sends or applies changes when you confirm.</p>
      {/* Filters */}
      <div className="px-6 py-3 border-b border-border/50 flex gap-2 overflow-x-auto">
        {[
          { key: "all", label: "All", count: proposals.length },
          { key: "draft", label: "Draft", count: counts.draft || 0 },
          { key: "sent", label: "Sent", count: counts.sent || 0 },
          { key: "viewed", label: "Viewed", count: counts.viewed || 0 },
          { key: "accepted", label: "Accepted", count: counts.accepted || 0 },
          { key: "declined", label: "Declined", count: counts.declined || 0 },
        ].map(f => (
          <button
            key={f.key}
            aria-pressed={filter === f.key}
            onClick={() => setFilter(f.key)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
              filter === f.key
                ? "bg-primary/10 text-foreground ring-1 ring-primary/20"
                : "text-muted-foreground hover:bg-secondary/50"
            }`}
          >
            {f.label} ({f.count})
          </button>
        ))}
      </div>

      {/* List */}
      <div className="flex-1 overflow-y-auto">
        {loadError ? null : filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-muted-foreground">
            <FileText className="h-8 w-8 mb-2 opacity-50" />
            <p className="text-sm">{filter !== "all" ? "No proposals in this status" : filterContactId ? "No proposals linked to this contact" : "No proposals yet"}</p>
            <p className="text-xs mt-1">{filter !== "all" ? "Choose All to see other statuses." : "Generate a proposal here or from a pipeline deal."}</p>
          </div>
        ) : (
          <div className="divide-y divide-border/50">
            {filtered.map(p => {
              const cfg = STATUS_CONFIG[p.status] || STATUS_CONFIG.draft
              const StatusIcon = cfg.icon
              const created = new Date(p.created_at)
              const relative = formatRelative(created)

              return (
                <div
                  key={p.id}
                  id={`proposal-row-${p.id}`}
                  className={`px-6 py-4 hover:bg-secondary/30 transition-colors group ${
                    highlightId === p.id ? "ring-2 ring-primary/50 bg-primary/5 rounded-lg" : ""
                  }`}
                >
                  <div className="flex flex-col sm:flex-row items-start justify-between gap-4">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 mb-1">
                        <Link href={`/proposals/${p.id}`} className="font-medium text-sm truncate hover:underline text-foreground">{p.company_name}</Link>
                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold ${cfg.color}`}>
                          <StatusIcon className="h-3 w-3" />
                          {STATUS_CONFIG[p.status]?.label || p.status || "Unknown status"}
                        </span>
                      </div>
                      <p className="text-xs text-muted-foreground truncate">
                        {p.contact_name}{p.contact_email ? ` — ${p.contact_email}` : ""}
                      </p>
                      <div className="flex flex-wrap gap-3 mt-2 text-xs text-muted-foreground">
                        {p.contact_id && <Link className="text-primary hover:underline" href={`/contacts?id=${encodeURIComponent(p.contact_id)}`}>Contact 360</Link>}
                        {p.pipeline_item_id && <Link className="text-primary hover:underline" href={`/pipeline?id=${encodeURIComponent(p.pipeline_item_id)}`}>Linked deal</Link>}
                        <span>{p.selected_tier_name || "No tier selected"}{p.selected_tier_price != null ? ` · ${p.selected_tier_price}` : ""}</span>
                        {p.deposit_amount_cents != null && <span>Deposit · ${(Number(p.deposit_amount_cents) / 100).toLocaleString()}</span>}
                      </div>
                      <p className="text-[10px] text-muted-foreground/70 mt-1">
                        {relative}
                        {p.first_viewed_at && (
                          <span className="ml-2 text-purple-500 dark:text-purple-400">· viewed {formatRelative(new Date(p.first_viewed_at))}</span>
                        )}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1">
                      <a
                        href={`/proposals/${p.id}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="p-1.5 rounded-md hover:bg-secondary text-muted-foreground hover:text-foreground transition-colors"
                        aria-label="Open proposal"
                        title="Open proposal"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                      <button
                        onClick={async () => {
                          try {
                            await navigator.clipboard.writeText(`${window.location.origin}/proposals/${p.id}`)
                            toast.success("Link copied!")
                          } catch { toast.error("Could not copy link") }
                        }}
                        className="p-1.5 rounded-md hover:bg-secondary text-muted-foreground hover:text-foreground transition-colors"
                        aria-label="Copy link"
                        title="Copy link"
                      >
                        <FileText className="h-3.5 w-3.5" />
                      </button>
                      <button
                        onClick={() => handleEmail(p.id, p.contact_email)}
                        disabled={emailing === p.id}
                        className="p-1.5 rounded-md hover:bg-blue-50 dark:hover:bg-blue-950/30 text-muted-foreground hover:text-blue-600 transition-colors disabled:opacity-50"
                        aria-label={p.contact_email ? `Act: email proposal link to ${p.contact_email}` : "No email on file"}
                        title={p.contact_email ? `Act: email proposal link to ${p.contact_email}` : "No email on file"}
                      >
                        <Mail className="h-3.5 w-3.5" />
                      </button>
                      <button
                        onClick={() => {
                          setSmsModal({ id: p.id, companyName: p.company_name, contactName: p.contact_name })
                          setSmsPhone('')
                          setSmsMessage('')
                        }}
                        className="p-1.5 rounded-md hover:bg-green-50 dark:hover:bg-green-950/30 text-muted-foreground hover:text-green-600 transition-colors"
                        aria-label="Act: send proposal via SMS"
                        title="Act: send proposal via SMS"
                      >
                        <MessageSquare className="h-3.5 w-3.5" />
                      </button>
                      {p.status === 'accepted' && (
                        <button
                          onClick={() => handleSendContract(p.id, p.contact_name)}
                          disabled={contractSending === p.id}
                          className="p-1.5 rounded-md hover:bg-indigo-50 dark:hover:bg-indigo-950/30 text-muted-foreground hover:text-indigo-600 transition-colors disabled:opacity-50"
                          aria-label="Send contract for e-signature"
                          title="Send contract for e-signature"
                        >
                          <FileSignature className="h-3.5 w-3.5" />
                        </button>
                      )}
                      {(p.status === 'viewed' || p.status === 'sent') && (
                        <button
                          onClick={() => openCounter(p.id, p.company_name)}
                          className="p-1.5 rounded-md hover:bg-amber-50 dark:hover:bg-amber-950/30 text-muted-foreground hover:text-amber-600 transition-colors"
                          aria-label="AI counter-proposal"
                          title="AI counter-proposal"
                        >
                          <TrendingUp className="h-3.5 w-3.5" />
                        </button>
                      )}
                      {p.status === 'accepted' && (
                        <button
                          onClick={() => { setRetainerModal({ id: p.id, companyName: p.company_name }); setRetainerAmount('') }}
                          className="p-1.5 rounded-md hover:bg-purple-50 dark:hover:bg-purple-950/30 text-muted-foreground hover:text-purple-600 transition-colors"
                          aria-label="Set up monthly retainer"
                          title="Set up monthly retainer"
                        >
                          <RefreshCw className="h-3.5 w-3.5" />
                        </button>
                      )}
                      {p.status === 'accepted' && p.deposit_amount_cents != null && (
                        <button
                          onClick={() => handleFinalPayment(p.id)}
                          disabled={finalLoading === p.id}
                          className="p-1.5 rounded-md hover:bg-green-50 dark:hover:bg-green-950/30 text-muted-foreground hover:text-green-600 transition-colors disabled:opacity-50"
                          title={`Request final payment — $${(p.deposit_amount_cents / 100).toLocaleString()}`}
                        >
                          <DollarSign className="h-3.5 w-3.5" />
                        </button>
                      )}
                      <button
                        onClick={() => openVersions(p.id, p.company_name)}
                        className="p-1.5 rounded-md hover:bg-secondary text-muted-foreground hover:text-foreground transition-colors"
                        aria-label="Version history"
                        title="Version history"
                      >
                        <History className="h-3.5 w-3.5" />
                      </button>
                      <button
                        onClick={() => handleDelete(p.id)}
                        className="p-1.5 rounded-md hover:bg-destructive/10 text-muted-foreground hover:text-destructive transition-colors"
                        aria-label="Delete"
                        title="Delete"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>
      {smsModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-background/80 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl bg-card border border-border shadow-2xl">
            <div className="flex items-center justify-between px-6 py-4 border-b border-border/50">
              <div>
                <h2 className="text-base font-semibold">Send Proposal via SMS</h2>
                <p className="text-xs text-muted-foreground mt-0.5">{smsModal.companyName}</p>
              </div>
              <button onClick={() => setSmsModal(null)} className="text-muted-foreground hover:text-foreground p-1 rounded-lg hover:bg-secondary/50">
                <XCircle className="h-4 w-4" />
              </button>
            </div>
            <div className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-medium mb-1.5">Phone Number</label>
                <input
                  type="tel"
                  value={smsPhone}
                  onChange={(e) => setSmsPhone(e.target.value)}
                  placeholder="+1 (603) 555-1234"
                  className="w-full px-3 py-2 rounded-lg border border-border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-primary/20"
                />
                <p className="text-xs text-muted-foreground mt-1">Include country code (e.g., +1 for US)</p>
              </div>
              <div>
                <label className="block text-sm font-medium mb-1.5">Custom Message (Optional)</label>
                <textarea
                  value={smsMessage}
                  onChange={(e) => setSmsMessage(e.target.value)}
                  placeholder={`Hi ${smsModal.contactName}, I've prepared a proposal for you...`}
                  rows={3}
                  className="w-full px-3 py-2 rounded-lg border border-border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 resize-none"
                />
                <p className="text-xs text-muted-foreground mt-1">Leave blank for default message</p>
              </div>
            </div>
            <div className="flex gap-3 px-6 pb-6">
              <button
                type="button"
                onClick={() => {
                  const trackingUrl = `${window.location.origin}/api/proposals/view/${smsModal.id}`
                  const body = buildProposalSmsBody({
                    contactName: smsModal.contactName,
                    companyName: smsModal.companyName,
                    trackingUrl,
                    customMessage: smsMessage,
                  })
                  const href = buildImessageHref(smsPhone, body)
                  if (!href) {
                    toast.error('Please enter a valid phone number (7–15 digits)')
                    return
                  }
                  window.location.href = href
                  toast.success('Opened Messages')
                  setSmsModal(null)
                }}
                disabled={!smsPhone}
                className="flex-1 px-4 py-2 rounded-lg bg-sky-600 text-white text-sm font-medium hover:bg-sky-500 transition-colors disabled:opacity-50"
              >
                Open in Messages
              </button>
              <button
                onClick={handleSmsSubmit}
                disabled={smsLoading || !smsPhone}
                className="px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 transition-colors disabled:opacity-50"
                title="Send via Postmark SMS (requires Postmark SMS activation)"
              >
                {smsLoading ? 'Sending...' : 'Postmark SMS'}
              </button>
              <button onClick={() => setSmsModal(null)} className="px-4 py-2 rounded-lg border border-border text-sm transition-colors">Cancel</button>
            </div>
          </div>
        </div>
      )}
      {retainerModal && (
        <RetainerModal
          modal={retainerModal}
          amount={retainerAmount}
          setAmount={setRetainerAmount}
          onSubmit={handleRetainerSubmit}
          loading={retainerLoading}
          onClose={() => setRetainerModal(null)}
        />
      )}
      {versionsModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-background/80 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl bg-card border border-border shadow-2xl">
            <div className="flex items-center justify-between px-6 py-4 border-b border-border/50">
              <div>
                <h2 className="text-base font-semibold">Version History</h2>
                <p className="text-xs text-muted-foreground mt-0.5">{versionsModal.companyName}</p>
              </div>
              <button onClick={() => setVersionsModal(null)} className="text-muted-foreground hover:text-foreground p-1 rounded-lg hover:bg-secondary/50">
                <XCircle className="h-4 w-4" />
              </button>
            </div>
            <div className="p-4 max-h-80 overflow-y-auto">
              {loadingVersions ? (
                <p className="text-sm text-muted-foreground text-center py-6">Loading...</p>
              ) : versions.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-6">No saved versions yet. Versions are created automatically when you edit a proposal.</p>
              ) : (
                <div className="space-y-2">
                  {versions.map(v => (
                    <div key={v.id} className="flex items-center justify-between p-3 rounded-lg border border-border hover:bg-secondary/30 transition-colors">
                      <div>
                        <p className="text-sm font-medium">Version {v.version_number}</p>
                        <p className="text-xs text-muted-foreground">{new Date(v.saved_at).toLocaleString()}</p>
                      </div>
                      <button
                        onClick={() => restoreVersion(v.id)}
                        className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-border hover:bg-secondary/50 transition-colors"
                      >
                        <RotateCcw className="h-3 w-3" />
                        Restore
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
      {counterModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-background/80 backdrop-blur-sm">
          <div className="w-full max-w-2xl rounded-2xl bg-card border border-border shadow-2xl max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between px-6 py-4 border-b border-border/50 shrink-0">
              <div>
                <h2 className="text-base font-semibold">AI Counter-Proposal</h2>
                <p className="text-xs text-muted-foreground mt-0.5">{counterModal.companyName}</p>
              </div>
              <button onClick={() => { setCounterModal(null); setCounterResult(null) }} className="text-muted-foreground hover:text-foreground p-1 rounded-lg hover:bg-secondary/50">
                <XCircle className="h-4 w-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-6 space-y-5">
              {counterLoading && (
                <div className="text-center py-8 text-muted-foreground">
                  <RefreshCw className="h-6 w-6 animate-spin mx-auto mb-3" />
                  <p className="text-sm">Analyzing prospect signals...</p>
                </div>
              )}
              {counterResult && !counterLoading && (
                <>
                  {(counterResult as any).error ? (
                    <p className="text-sm text-red-500">{(counterResult as any).error}</p>
                  ) : (
                    <>
                      <div className="p-4 rounded-lg bg-amber-500/10 border border-amber-500/20">
                        <p className="text-xs font-semibold text-amber-600 uppercase tracking-wider mb-1">Diagnosis</p>
                        <p className="text-sm">{(counterResult as any).diagnosis}</p>
                      </div>
                      <div className="p-4 rounded-lg bg-secondary/50 border border-border/50">
                        <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1">Recommended Approach</p>
                        <p className="text-sm font-medium capitalize">{((counterResult as any).recommended_approach || '').replace(/_/g, ' ')}</p>
                        <p className="text-xs text-muted-foreground mt-1">{(counterResult as any).approach_rationale}</p>
                      </div>
                      {(counterResult as any).entry_offer && (
                        <div className="p-4 rounded-lg bg-secondary/50 border border-border/50">
                          <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">Entry Offer</p>
                          <p className="text-sm font-semibold">{(counterResult as any).entry_offer.name} — ${(counterResult as any).entry_offer.price?.toLocaleString()}</p>
                          <p className="text-xs text-muted-foreground mt-1">{(counterResult as any).entry_offer.what_it_includes}</p>
                        </div>
                      )}
                      <div>
                        <div className="flex items-center justify-between mb-2">
                          <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Email Draft</p>
                          <button
                            onClick={() => navigator.clipboard.writeText((counterResult as any).email_draft || '')}
                            className="flex items-center gap-1 text-xs text-primary hover:underline"
                          >
                            <Copy className="h-3 w-3" /> Copy
                          </button>
                        </div>
                        <div className="p-4 rounded-lg bg-secondary/50 border border-border/50">
                          <p className="text-xs font-semibold text-muted-foreground mb-1">Subject: {(counterResult as any).subject_line}</p>
                          <pre className="text-sm whitespace-pre-wrap font-sans leading-relaxed">{(counterResult as any).email_draft}</pre>
                        </div>
                      </div>
                    </>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}
      {showGenerateModal && (
        <GenerateProposalStandaloneModal
          prefill={prefillData}
          onClose={() => { setShowGenerateModal(false); setPrefillData(null) }}
          onGenerated={() => {
            setShowGenerateModal(false)
            fetchProposals()
          }}
          contacts={contacts}
        />
      )}
    </div>
  )
}

// ─── Generate Proposal Standalone Modal ──────────────────────────────────────
function GenerateProposalStandaloneModal({ onClose, onGenerated, contacts, prefill }: {
  onClose: () => void
  onGenerated: () => void
  contacts: any[]
  prefill?: {companyName: string; contactName: string; contactEmail: string; companyUrl: string; brief: string} | null
}) {
  const [mode, setMode] = useState<'manual' | 'contact'>('manual')
  const [selectedContactId, setSelectedContactId] = useState('')
  const [searchQuery, setSearchQuery] = useState('')
  const [form, setForm] = useState({
    companyName: prefill?.companyName || '',
    contactName: prefill?.contactName || '',
    contactEmail: prefill?.contactEmail || '',
    companyUrl: prefill?.companyUrl || '',
    brief: prefill?.brief || '',
    discountTier: 'none' as 'none' | 'friends' | 'family',
    pricingNotes: '',
  })
  const [generating, setGenerating] = useState(false)
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')

  const filteredContacts = contacts.filter(c =>
    c.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    c.email?.toLowerCase().includes(searchQuery.toLowerCase()) ||
    c.company?.toLowerCase().includes(searchQuery.toLowerCase())
  )

  const handleContactSelect = (contactId: string) => {
    const contact = contacts.find(c => c.id === contactId)
    if (contact) {
      setSelectedContactId(contactId)
      setForm({
        companyName: contact.company || contact.name,
        contactName: contact.name,
        contactEmail: contact.email || '',
        companyUrl: contact.website || (contact.metadata?.website as string) || '',
        brief: '',
        discountTier: 'none',
        pricingNotes: '',
      })
    }
  }

  const handleGenerate = async () => {
    if (!form.companyName || !form.contactName) {
      setError('Company name and contact name are required')
      return
    }

    setGenerating(true)
    setError('')
    setStatus('Analyzing website...')

    try {
      setStatus('Generating proposal with AI...')
      const res = await fetch('/api/proposals/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contactId: selectedContactId || null,
          companyName: form.companyName,
          contactName: form.contactName,
          contactEmail: form.contactEmail || null,
          companyUrl: form.companyUrl || null,
          brief: form.brief,
          discountTier: form.discountTier,
          pricingNotes: form.pricingNotes || null,
        }),
      })

      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Generation failed')

      // Open the proposal in a new tab
      window.open(`/proposals/${data.proposal.id}`, '_blank')
      onGenerated()
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Something went wrong')
      setStatus('')
    } finally {
      setGenerating(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-background/80 backdrop-blur-sm animate-fade-in">
      <div className="w-full max-w-2xl rounded-2xl bg-card border border-border shadow-2xl max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between px-6 py-4 border-b border-border/50 shrink-0">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base font-semibold">Generate Proposal</h2>
              <AiModeBadge mode="draft" />
            </div>
            <p className="text-[11px] text-muted-foreground mt-1">Creates an editable proposal draft (and may advance a linked deal). Email/SMS send is a separate Act.</p>
            <p className="text-xs text-muted-foreground mt-0.5">Create a new AI-powered proposal</p>
          </div>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground p-1 rounded-lg hover:bg-secondary/50 transition-colors">
            <XCircle className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {/* Mode Toggle */}
          <div className="flex gap-2 p-1 bg-secondary/30 rounded-lg">
            <button
              onClick={() => setMode('manual')}
              className={`flex-1 px-4 py-2 rounded-md text-sm font-medium transition-colors ${
                mode === 'manual' ? 'bg-background shadow-sm text-foreground' : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              Manual Entry
            </button>
            <button
              onClick={() => setMode('contact')}
              className={`flex-1 px-4 py-2 rounded-md text-sm font-medium transition-colors ${
                mode === 'contact' ? 'bg-background shadow-sm text-foreground' : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              From Contact
            </button>
          </div>

          {/* Contact Search (if mode is 'contact') */}
          {mode === 'contact' && (
            <div>
              <label className="block text-sm font-medium mb-2">Select Contact</label>
              <div className="relative mb-3">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search contacts..."
                  className="w-full pl-10 pr-3 py-2 text-sm rounded-lg border border-border bg-background focus:outline-none focus:ring-2 focus:ring-primary/20"
                />
              </div>
              <div className="max-h-48 overflow-y-auto space-y-1 border border-border rounded-lg p-2 bg-secondary/20">
                {filteredContacts.length === 0 ? (
                  <p className="text-sm text-muted-foreground text-center py-4">No contacts found</p>
                ) : (
                  filteredContacts.map(contact => (
                    <button
                      key={contact.id}
                      onClick={() => handleContactSelect(contact.id)}
                      className={`w-full text-left px-3 py-2 rounded-md text-sm transition-colors ${
                        selectedContactId === contact.id
                          ? 'bg-primary/10 text-foreground ring-1 ring-primary/20'
                          : 'hover:bg-secondary/50 text-foreground'
                      }`}
                    >
                      <div className="font-medium">{contact.name}</div>
                      <div className="text-xs text-muted-foreground">
                        {contact.company && `${contact.company} • `}{contact.email}
                      </div>
                    </button>
                  ))
                )}
              </div>
            </div>
          )}

          {/* Form Fields */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium mb-1.5">Company Name *</label>
              <input
                type="text"
                value={form.companyName}
                onChange={(e) => setForm(f => ({ ...f, companyName: e.target.value }))}
                placeholder="Acme Corp"
                className="w-full px-3 py-2 text-sm rounded-lg border border-border bg-background focus:outline-none focus:ring-2 focus:ring-primary/20"
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1.5">Contact Name *</label>
              <input
                type="text"
                value={form.contactName}
                onChange={(e) => setForm(f => ({ ...f, contactName: e.target.value }))}
                placeholder="John Doe"
                className="w-full px-3 py-2 text-sm rounded-lg border border-border bg-background focus:outline-none focus:ring-2 focus:ring-primary/20"
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1.5">Contact Email</label>
              <input
                type="email"
                value={form.contactEmail}
                onChange={(e) => setForm(f => ({ ...f, contactEmail: e.target.value }))}
                placeholder="john@acme.com"
                className="w-full px-3 py-2 text-sm rounded-lg border border-border bg-background focus:outline-none focus:ring-2 focus:ring-primary/20"
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1.5">Company Website</label>
              <input
                type="url"
                value={form.companyUrl}
                onChange={(e) => setForm(f => ({ ...f, companyUrl: e.target.value }))}
                placeholder="https://acme.com"
                className="w-full px-3 py-2 text-sm rounded-lg border border-border bg-background focus:outline-none focus:ring-2 focus:ring-primary/20"
              />
            </div>
            <div className="col-span-2">
              <label className="block text-sm font-medium mb-1.5">Brief / What They Need</label>
              <textarea
                value={form.brief}
                onChange={(e) => setForm(f => ({ ...f, brief: e.target.value }))}
                placeholder="Describe what the client needs: website rebuild, CRM setup, AI integration, etc."
                rows={4}
                className="w-full px-3 py-2 text-sm rounded-lg border border-border bg-background focus:outline-none focus:ring-2 focus:ring-primary/20 resize-none"
              />
            </div>
            <div className="col-span-2">
              <label className="block text-sm font-medium mb-1.5">Discount Tier</label>
              <select
                value={form.discountTier}
                onChange={(e) => setForm(f => ({ ...f, discountTier: e.target.value as 'none' | 'friends' | 'family' }))}
                className="w-full px-3 py-2 text-sm rounded-lg border border-border bg-background focus:outline-none focus:ring-2 focus:ring-primary/20"
              >
                <option value="none">No discount (standard pricing)</option>
                <option value="friends">Friends (20% off)</option>
                <option value="family">Family (35% off)</option>
              </select>
              <p className="text-xs text-muted-foreground mt-1">
                {form.discountTier === 'friends' && 'For professional contacts and acquaintances'}
                {form.discountTier === 'family' && 'For immediate family members'}
                {form.discountTier === 'none' && 'Standard rates apply'}
              </p>
            </div>
            <div className="col-span-2">
              <label className="block text-sm font-medium mb-1.5">Pricing Notes <span className="text-muted-foreground font-normal">(internal, not shown to client)</span></label>
              <textarea
                value={form.pricingNotes}
                onChange={(e) => setForm(f => ({ ...f, pricingNotes: e.target.value }))}
                placeholder="e.g. 'This is a custom app build, not a website. Minimum $15k. They mentioned a $25k budget.' or 'Price aggressively, we want this deal.'"
                rows={2}
                className="w-full px-3 py-2 text-sm rounded-lg border border-border bg-background focus:outline-none focus:ring-2 focus:ring-primary/20 resize-none"
              />
            </div>
          </div>

          {/* Status/Error Messages */}
          {status && (
            <div className="p-3 rounded-lg bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800">
              <p className="text-sm text-blue-700 dark:text-blue-300">{status}</p>
            </div>
          )}
          {error && (
            <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-800">
              <p className="text-sm text-red-700 dark:text-red-300">{error}</p>
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 px-6 py-4 border-t border-border/50 shrink-0">
          <button onClick={onClose} className="px-4 py-2 text-sm rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary/50 transition-colors">
            Cancel
          </button>
          <button
            onClick={handleGenerate}
            disabled={generating || !form.companyName || !form.contactName}
            className="px-4 py-2 text-sm font-medium rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 transition-all shadow-sm disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {generating ? 'Generating...' : 'Generate Proposal'}
          </button>
        </div>
      </div>
    </div>
  )
}

function RetainerModal({ modal, amount, setAmount, onSubmit, loading, onClose }: {
  modal: { id: string; companyName: string }
  amount: string
  setAmount: (v: string) => void
  onSubmit: () => void
  loading: boolean
  onClose: () => void
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="relative bg-white dark:bg-gray-950 rounded-xl border border-border w-full max-w-sm p-6">
        <h3 className="font-semibold text-sm mb-1">Set Up Monthly Retainer</h3>
        <p className="text-xs text-muted-foreground mb-4">{modal.companyName} — client enters card details to start billing.</p>
        <label className="block text-xs font-semibold text-muted-foreground mb-1.5">Monthly Amount (USD)</label>
        <div className="flex items-center gap-2 mb-4">
          <span className="text-muted-foreground text-sm">$</span>
          <input
            type="number"
            value={amount}
            onChange={e => setAmount(e.target.value)}
            placeholder="2500"
            autoFocus
            className="flex-1 text-sm rounded-lg border border-border bg-background px-3 py-2 focus:outline-none focus:ring-2 focus:ring-primary"
          />
          <span className="text-muted-foreground text-xs">/mo</span>
        </div>
        <div className="flex gap-2">
          <button onClick={onSubmit} disabled={loading} className="flex-1 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-semibold disabled:opacity-50 transition-colors">
            {loading ? 'Redirecting...' : 'Send to Client'}
          </button>
          <button onClick={onClose} className="px-4 py-2 rounded-lg border border-border text-sm transition-colors">Cancel</button>
        </div>
      </div>
    </div>
  )
}

function formatRelative(date: Date): string {
  const now = new Date()
  const diff = now.getTime() - date.getTime()
  const mins = Math.floor(diff / 60000)
  if (mins < 60) return `${mins}m ago`
  const hours = Math.floor(mins / 60)
  if (hours < 24) return `${hours}h ago`
  const days = Math.floor(hours / 24)
  if (days < 7) return `${days}d ago`
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric" })
}
