"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { useCRM, type Contact, type GravitasScore } from "@/lib/crm-context"
import { activityLogBody } from "@/lib/activity-request"
import { extractDomain } from "@/lib/utils"
import { CompanyLogo } from "@/components/company-logo"
import {
  User, Phone, Mail, Tag, X, Calendar, Shield, Building2, Briefcase,
  Trash2, Pencil, MessageSquare, MessageCircle, GitBranch, PhoneCall, Copy, Zap, Check, Link, AlertCircle,
  FileText, CheckSquare, Clock,
} from "lucide-react"
import { AiModeBadge } from "@/components/ai-mode-badge"
import { ImessageModal } from "@/components/imessage-modal"
import { ActivityIcon } from "./activity-icon"
import { CommBadge } from "./comm-badge"
import { DocumentsSection } from "./documents-section"
import { PaymentHistory } from "./payment-history"
import { FinancialSummaryCard } from "./financial-summary-card"

const GRAVITAS_BADGE: Record<GravitasScore, string> = {
  opportunity: "bg-emerald-500/15 text-emerald-400 ring-1 ring-emerald-500/30",
  reputation:  "bg-blue-500/15 text-blue-400 ring-1 ring-blue-500/30",
  risk:        "bg-red-500/15 text-red-400 ring-1 ring-red-500/30",
  noise:       "bg-secondary text-muted-foreground ring-1 ring-border",
}

export function ContactDetail({ contact, onClose, onDelete, onLogActivity, onEdited }: {
  contact: Contact
  onClose: () => void
  onDelete: (id: string) => void
  onLogActivity: (contact: Contact) => void
  onEdited?: (id: string) => void
}) {
  const router = useRouter()
  const { updateContact, addToPipeline, pipeline, tasks } = useCRM()
  const [proposalCount, setProposalCount] = useState<number | null>(null)
  const [imessageOpen, setImessageOpen] = useState(false)
  const [activityFilter, setActivityFilter] = useState<'all' | 'call' | 'email' | 'sms' | 'note'>('all')
  const [confirming, setConfirming] = useState(false)
  const [editing, setEditing] = useState<string | null>(null)
  const [editValues, setEditValues] = useState({
    name: contact.name,
    email: contact.email,
    phone: contact.phone,
    company: contact.company,
    title: contact.title,
    status: contact.status,
    nextAction: contact.nextAction,
    nextActionDate: contact.nextActionDate,
    tags: contact.tags.join(", "),
  })
  const [addingToPipeline, setAddingToPipeline] = useState(false)
  const [pushingToSDR, setPushingToSDR] = useState(false)
  const [portalCopied, setPortalCopied] = useState(false)
  const [generatingPortal, setGeneratingPortal] = useState(false)
  const [callBrief, setCallBrief] = useState<Record<string, unknown> | null>(null)
  const [callBriefLoading, setCallBriefLoading] = useState(false)
  const [showCallBrief, setShowCallBrief] = useState(false)
  const [copiedBrief, setCopiedBrief] = useState(false)

  const pushToSDR = async () => {
    if (pushingToSDR) return
    setPushingToSDR(true)
    try {
      const res = await fetch('/api/contacts/push-to-sdr', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contactId: contact.id }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || data.success === false) {
        alert(data.message || data.error || 'Failed to push to SDR pipeline')
        return
      }
      alert(data.message || 'Pushed to SDR pipeline')
    } catch {
      alert('Failed to push to SDR pipeline')
    } finally {
      setPushingToSDR(false)
    }
  }

  const generateCallBrief = async () => {
    setShowCallBrief(true)
    if (callBrief) return
    setCallBriefLoading(true)
    try {
      const res = await fetch('/api/contacts/call-brief', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contactId: contact.id }),
      })
      const data = await res.json()
      setCallBrief(data.brief || null)
    } catch {
      setCallBrief({ error: 'Failed to generate brief.' })
    } finally {
      setCallBriefLoading(false)
    }
  }

  const copyBrief = () => {
    if (!callBrief) return
    const text = [
      `CALL BRIEF — ${contact.name} (${contact.company || ''})`,
      '',
      `WHO THEY ARE:\n${callBrief.who_they_are}`,
      '',
      `WHERE WE STAND:\n${callBrief.where_we_stand}`,
      '',
      `WHAT THEY CARE ABOUT:\n${(callBrief.what_they_care_about as string[])?.map(t => `• ${t}`).join('\n')}`,
      '',
      `TALKING POINTS:\n${(callBrief.talking_points as string[])?.map(t => `• ${t}`).join('\n')}`,
      '',
      `GOAL: ${callBrief.goal_for_this_call}`,
      '',
      `NEXT ACTION: ${callBrief.next_action_after_call}`,
    ].join('\n')
    navigator.clipboard.writeText(text)
    setCopiedBrief(true)
    setTimeout(() => setCopiedBrief(false), 2000)
  }

  const generatePortalLink = async () => {
    setGeneratingPortal(true)
    try {
      const res = await fetch('/api/portal/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contactId: contact.id, label: contact.name }),
      })
      const data = await res.json()
      if (data.url) {
        const full = `${window.location.origin}${data.url}`
        await navigator.clipboard.writeText(full)
        setPortalCopied(true)
        setTimeout(() => setPortalCopied(false), 2500)
      }
    } catch {
      alert('Failed to generate portal link')
    } finally {
      setGeneratingPortal(false)
    }
  }

  const [scratchpad, setScratchpad] = useState(contact.notes || '')
  const [scratchpadSaving, setScratchpadSaving] = useState(false)
  const [scratchpadError, setScratchpadError] = useState<string | null>(null)
  const [saveError, setSaveError] = useState<string | null>(null)

  const saveScratchpad = async () => {
    if (scratchpad === (contact.notes || '') && !scratchpadError) return
    setScratchpadSaving(true)
    setScratchpadError(null)
    const saved = await updateContact(contact.id, { notes: scratchpad })
    if (!saved) {
      setScratchpadError('Note did not save.')
      setScratchpadSaving(false)
      return
    }
    onEdited?.(contact.id)
    const res = await fetch('/api/activities', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(activityLogBody({
        contactId: contact.id,
        type: 'note',
        description: scratchpad,
        workspace: contact.workspace,
      })),
    })
    if (!res.ok) {
      setScratchpadError('The note was saved, but it was not added to the activity timeline.')
    }
    setScratchpadSaving(false)
  }

  const deal = pipeline.find(p => p.contactId === contact.id) || null
  const inPipeline = !!deal
  const openTasks = tasks.filter(t =>
    !t.completed && (
      t.linkedContactId === contact.id ||
      (!!deal && t.pipelineItemId === deal.id)
    )
  )
  const today = new Date().toISOString().split("T")[0]
  const isOverdue = contact.nextActionDate && contact.nextActionDate < today

  useEffect(() => {
    let cancelled = false
    fetch(`/api/proposals?contact_id=${encodeURIComponent(contact.id)}`)
      .then(r => (r.ok ? r.json() : null))
      .then(data => {
        if (cancelled || !data) return
        const list = Array.isArray(data) ? data : (data.proposals || data.items || [])
        setProposalCount(Array.isArray(list) ? list.length : 0)
      })
      .catch(() => { if (!cancelled) setProposalCount(null) })
    return () => { cancelled = true }
  }, [contact.id])

  const save = async (field: string) => {
    const updates: Parameters<typeof updateContact>[1] = {}
    if (field === "name" && editValues.name.trim()) updates.name = editValues.name.trim()
    if (field === "email" && editValues.email.trim()) updates.email = editValues.email.trim()
    if (field === "phone") updates.phone = editValues.phone.trim()
    if (field === "company") updates.company = editValues.company.trim()
    if (field === "title") updates.title = editValues.title.trim()
    if (field === "status") updates.status = editValues.status
    if (field === "nextAction") updates.nextAction = editValues.nextAction.trim()
    if (field === "nextActionDate") updates.nextActionDate = editValues.nextActionDate
    if (field === "tags") updates.tags = editValues.tags.split(",").map(t => t.trim()).filter(Boolean)
    if (Object.keys(updates).length > 0) {
      const saved = await updateContact(contact.id, updates)
      if (!saved) {
        setEditValues({
          name: contact.name,
          email: contact.email,
          phone: contact.phone,
          company: contact.company,
          title: contact.title,
          status: contact.status,
          nextAction: contact.nextAction,
          nextActionDate: contact.nextActionDate,
          tags: contact.tags.join(", "),
        })
        setSaveError('Could not save that change. The previous value is still stored.')
        setEditing(null)
        return
      }
      onEdited?.(contact.id)
    }
    setSaveError(null)
    setEditing(null)
  }

  const handleAddToPipeline = async () => {
    if (inPipeline || addingToPipeline) return
    setAddingToPipeline(true)
    await addToPipeline(contact.id, contact.workspace)
    setAddingToPipeline(false)
  }

  const EditableField = ({ field, label, icon: Icon, type = "text", children }: {
    field: string; label: string; icon: React.ElementType; type?: string; children: React.ReactNode
  }) => (
    <div
      className="flex items-center gap-3 text-sm p-3 rounded-lg bg-secondary/50 border border-border/50 group cursor-pointer hover:border-primary/30 hover:bg-secondary/70 transition-all"
      onClick={() => !editing && setEditing(field)}
    >
      <Icon className="h-4 w-4 text-primary shrink-0" />
      <div className="flex-1 min-w-0">
        {editing === field ? (
          type === "select" ? (
            <select
              autoFocus
              value={(editValues as Record<string, string>)[field]}
              onChange={e => setEditValues(v => ({ ...v, [field]: e.target.value }))}
              onBlur={() => save(field)}
              className="w-full bg-transparent text-foreground focus:outline-none text-sm"
            >
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
              <option value="closed">Closed</option>
            </select>
          ) : (
            <input
              autoFocus
              type={type}
              value={(editValues as Record<string, string>)[field]}
              onChange={e => setEditValues(v => ({ ...v, [field]: e.target.value }))}
              onKeyDown={e => { if (e.key === "Enter") save(field); if (e.key === "Escape") setEditing(null) }}
              onBlur={() => save(field)}
              className="w-full bg-transparent text-foreground focus:outline-none text-sm placeholder:text-muted-foreground"
              placeholder={label}
            />
          )
        ) : (
          children
        )}
      </div>
      {editing !== field && (
        <Pencil className="h-3 w-3 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
      )}
    </div>
  )

  return (
    <div className="w-full max-w-[560px] md:w-[560px] border-l border-border bg-card flex flex-col shrink-0 animate-slide-in">
      {/* Contact 360 header */}
      <div className="px-5 py-4 border-b border-border space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <CompanyLogo
              domain={extractDomain(
                typeof contact.metadata?.website === "string" && contact.metadata.website
                  ? contact.metadata.website
                  : contact.email
              )}
              fallback={contact.company || contact.name}
              size={36}
            />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 min-w-0">
                <h3 className="text-base font-semibold text-foreground truncate">{contact.name}</h3>
                {isOverdue && (
                  <span title="Next action overdue">
                    <AlertCircle className="h-4 w-4 text-red-400 shrink-0" />
                  </span>
                )}
              </div>
              <p className="text-xs text-muted-foreground mt-0.5 truncate">
                {[contact.title, contact.company].filter(Boolean).join(" · ") || "No company"}
              </p>
              <div className="flex items-center gap-1.5 mt-2 flex-wrap">
                <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-semibold uppercase tracking-wider bg-secondary text-muted-foreground ring-1 ring-border">
                  {contact.workspace}
                </span>
                <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-semibold uppercase tracking-wider bg-primary/10 text-primary ring-1 ring-primary/25">
                  {contact.contactType}
                </span>
                <span className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-semibold uppercase tracking-wider ${
                  contact.status === "active" ? "bg-emerald-500/15 text-emerald-400 ring-1 ring-emerald-500/30" :
                  "bg-secondary text-muted-foreground ring-1 ring-border"
                }`}>
                  {contact.status}
                </span>
                {deal && (
                  <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-semibold uppercase tracking-wider bg-amber-500/15 text-amber-500 ring-1 ring-amber-500/30">
                    {deal.stage}
                    {deal.dealValue != null ? ` · $${deal.dealValue.toLocaleString()}` : ""}
                  </span>
                )}
                <CommBadge status={contact.metadata?.communication_status != null ? String(contact.metadata.communication_status) : null} />
              </div>
            </div>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            {confirming ? (
              <>
                <span className="text-xs text-muted-foreground mr-1">Delete?</span>
                <button onClick={() => { onDelete(contact.id); onClose() }} className="text-xs px-2 py-1 rounded-md bg-red-500/15 text-red-400 ring-1 ring-red-500/30 hover:bg-red-500/25 transition-colors">Yes</button>
                <button onClick={() => setConfirming(false)} className="text-xs px-2 py-1 rounded-md bg-secondary text-muted-foreground hover:text-foreground transition-colors">No</button>
              </>
            ) : (
              <button onClick={() => setConfirming(true)} className="text-muted-foreground hover:text-red-400 transition-colors p-1.5 rounded-md hover:bg-red-500/10" title="Delete contact">
                <Trash2 className="h-4 w-4" />
              </button>
            )}
            <button onClick={onClose} className="text-muted-foreground hover:text-foreground transition-colors p-1.5 rounded-md hover:bg-secondary/50">
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Next action + last touch — always visible in 360 */}
        <div className={`rounded-md border px-3 py-2.5 ${isOverdue ? "bg-red-500/5 border-red-500/25" : "bg-secondary/40 border-border"}`}>
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Next action</p>
              <p className="text-sm text-foreground mt-0.5 truncate">{contact.nextAction || "None set"}</p>
              <p className={`text-[11px] mt-0.5 tabular-nums ${isOverdue ? "text-red-400 font-medium" : "text-muted-foreground"}`}>
                {contact.nextActionDate ? `Due ${contact.nextActionDate}` : "No due date"}
              </p>
            </div>
            <div className="text-right shrink-0">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground flex items-center justify-end gap-1">
                <Clock className="h-3 w-3" /> Last touch
              </p>
              <p className="text-[11px] text-muted-foreground mt-0.5 tabular-nums">
                {contact.lastActivityAt || "—"}
              </p>
            </div>
          </div>
        </div>

        {/* Linked work — progressive chips, not a tab explosion */}
        <div className="flex flex-wrap gap-1.5">
          {deal && (
            <button
              type="button"
              onClick={() => router.push(`/pipeline?id=${encodeURIComponent(deal.id)}`)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-[11px] font-medium border border-border bg-secondary/50 text-foreground hover:bg-secondary"
            >
              <GitBranch className="h-3 w-3 text-primary" />
              Deal · {deal.stage}
            </button>
          )}
          <button
            type="button"
            onClick={() => router.push(`/tasks`)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-[11px] font-medium border border-border bg-secondary/50 text-foreground hover:bg-secondary"
          >
            <CheckSquare className="h-3 w-3 text-primary" />
            Tasks{openTasks.length ? ` · ${openTasks.length}` : ""}
          </button>
          <button
            type="button"
            onClick={() => router.push(`/proposals?contact_id=${encodeURIComponent(contact.id)}`)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-[11px] font-medium border border-border bg-secondary/50 text-foreground hover:bg-secondary"
          >
            <FileText className="h-3 w-3 text-primary" />
            Proposals{proposalCount != null ? ` · ${proposalCount}` : ""}
          </button>
        </div>
      </div>

      {/* One-tap quick actions — preserve Call / iMessage / Email / Log */}
      <div className="grid grid-cols-4 gap-2 px-5 pt-3">
        <a
          href={contact.phone ? `tel:${contact.phone.replace(/[^\d+]/g, "")}` : undefined}
          aria-disabled={!contact.phone}
          onClick={e => { if (!contact.phone) e.preventDefault() }}
          className={`flex items-center justify-center gap-1.5 py-2.5 text-xs font-semibold rounded-md transition-colors border ${
            contact.phone
              ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/20 hover:bg-emerald-500/20"
              : "bg-secondary/40 text-muted-foreground/50 border-border/40 pointer-events-none"
          }`}
          title={contact.phone ? `Call ${contact.phone}` : "No phone on file"}
        >
          <Phone className="h-3.5 w-3.5" />
          Call
        </a>
        <button
          type="button"
          onClick={() => setImessageOpen(true)}
          className="flex items-center justify-center gap-1.5 py-2.5 text-xs font-semibold rounded-md transition-colors border bg-sky-500/10 text-sky-400 border-sky-500/20 hover:bg-sky-500/20"
          title={contact.phone ? `iMessage ${contact.phone}` : "Send iMessage / SMS"}
        >
          <MessageCircle className="h-3.5 w-3.5" />
          iMessage
        </button>
        <a
          href={contact.email ? `mailto:${contact.email}` : undefined}
          aria-disabled={!contact.email}
          onClick={e => { if (!contact.email) e.preventDefault() }}
          className={`flex items-center justify-center gap-1.5 py-2.5 text-xs font-semibold rounded-md transition-colors border ${
            contact.email
              ? "bg-primary/10 text-primary border-primary/20 hover:bg-primary/20"
              : "bg-secondary/40 text-muted-foreground/50 border-border/40 pointer-events-none"
          }`}
          title={contact.email ? `Email ${contact.email}` : "No email on file"}
        >
          <Mail className="h-3.5 w-3.5" />
          Email
        </a>
        <button
          type="button"
          onClick={() => onLogActivity(contact)}
          className="flex items-center justify-center gap-1.5 py-2.5 text-xs font-semibold rounded-md bg-primary/10 text-primary hover:bg-primary/20 transition-colors border border-primary/20"
          title="Log activity"
        >
          <MessageSquare className="h-3.5 w-3.5" />
          Log
        </button>
      </div>

      {/* Secondary actions */}
      <div className="flex items-center gap-2 px-5 py-3 border-b border-border">
        <button
          onClick={handleAddToPipeline}
          disabled={inPipeline || addingToPipeline}
          className="flex-1 flex items-center justify-center gap-1.5 py-2 text-xs font-medium rounded-md bg-secondary/80 text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors border border-border disabled:opacity-40 disabled:cursor-not-allowed"
          title={inPipeline ? "Already in pipeline" : "Add to pipeline"}
        >
          <GitBranch className="h-3.5 w-3.5" />
          {inPipeline ? "In Pipeline" : addingToPipeline ? "Adding…" : "Pipeline"}
        </button>
        <button
          onClick={generateCallBrief}
          className="flex-1 flex items-center justify-center gap-1.5 py-2 text-xs font-medium rounded-md bg-secondary/80 text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors border border-border"
          title="Prep call brief"
        >
          <PhoneCall className="h-3.5 w-3.5" />
          Prep Call
        </button>
        {contact.workspace === 'Consulting' && contact.contactType === 'lead' && (
          <button
            onClick={pushToSDR}
            disabled={pushingToSDR}
            className="flex-1 flex items-center justify-center gap-1.5 py-2 text-xs font-medium rounded-md bg-secondary/80 text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors border border-border disabled:opacity-40"
            title="Push to SDR qualification pipeline"
          >
            <Zap className="h-3.5 w-3.5" />
            {pushingToSDR ? 'Pushing…' : 'SDR'}
          </button>
        )}
        <button
          onClick={generatePortalLink}
          disabled={generatingPortal}
          className="flex-1 flex items-center justify-center gap-1.5 py-2 text-xs font-medium rounded-md bg-secondary/80 text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors border border-border disabled:opacity-40"
          title={portalCopied ? "Copied!" : "Generate client portal link"}
        >
          {portalCopied ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Link className="h-3.5 w-3.5" />}
          {portalCopied ? 'Copied!' : generatingPortal ? 'Generating…' : 'Portal'}
        </button>
      </div>

      {/* Call brief modal */}
      {showCallBrief && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-background/80 backdrop-blur-sm">
          <div className="w-full max-w-xl rounded-2xl bg-card border border-border shadow-2xl max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between px-6 py-4 border-b border-border/50 shrink-0">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-base font-semibold">Call Brief</h2>
                  <AiModeBadge mode="act" />
                </div>
                <p className="text-xs text-muted-foreground mt-0.5">{contact.name} · {contact.company} — generates a brief and logs it as a note on this contact.</p>
                <p className="text-[11px] text-muted-foreground mt-0.5">This also updates the contact's last-activity date.</p>
              </div>
              <div className="flex items-center gap-2">
                {callBrief && !callBriefLoading && !(callBrief as any).error && (
                  <button onClick={copyBrief} className="flex items-center gap-1.5 text-xs text-primary hover:underline">
                    {copiedBrief ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    {copiedBrief ? 'Copied' : 'Copy'}
                  </button>
                )}
                <button onClick={() => setShowCallBrief(false)} className="text-muted-foreground hover:text-foreground p-1 rounded-lg hover:bg-secondary/50">
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-y-auto p-6 space-y-4">
              {callBriefLoading && (
                <div className="text-center py-8 text-muted-foreground">
                  <PhoneCall className="h-6 w-6 animate-pulse mx-auto mb-3" />
                  <p className="text-sm">Analyzing contact history...</p>
                </div>
              )}
              {callBrief && !callBriefLoading && (
                (callBrief as any).error ? (
                  <p className="text-sm text-red-500">{(callBrief as any).error}</p>
                ) : (
                  <div className="space-y-4 text-sm">
                    {[
                      { label: 'Who They Are', key: 'who_they_are', type: 'text' },
                      { label: 'Where We Stand', key: 'where_we_stand', type: 'text' },
                      { label: 'What They Care About', key: 'what_they_care_about', type: 'list' },
                      { label: 'Talking Points', key: 'talking_points', type: 'list' },
                      { label: 'Likely Objections', key: 'likely_objections', type: 'list' },
                      { label: 'Goal For This Call', key: 'goal_for_this_call', type: 'highlight' },
                      { label: 'Next Action After Call', key: 'next_action_after_call', type: 'text' },
                    ].map(({ label, key, type }) => {
                      const val = (callBrief as any)[key]
                      if (!val) return null
                      return (
                        <div key={key} className={`p-3 rounded-lg ${type === 'highlight' ? 'bg-primary/10 border border-primary/20' : 'bg-secondary/50 border border-border/50'}`}>
                          <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground mb-1.5">{label}</p>
                          {Array.isArray(val) ? (
                            <ul className="space-y-1">
                              {val.map((item: string, i: number) => (
                                <li key={i} className="flex gap-2"><span className="text-muted-foreground shrink-0">•</span>{item}</li>
                              ))}
                            </ul>
                          ) : (
                            <p className={type === 'highlight' ? 'font-semibold text-primary' : ''}>{val}</p>
                          )}
                        </div>
                      )
                    })}
                  </div>
                )
              )}
            </div>
          </div>
        </div>
      )}

      <div className="flex-1 overflow-y-auto p-5 space-y-6">
        {saveError && <p className="text-xs text-red-400">{saveError}</p>}
        {/* Quick-capture scratchpad */}
        <section>
          <h4 className="text-xs font-semibold text-foreground uppercase tracking-wider flex items-center gap-2 mb-2">
            <MessageSquare className="h-3.5 w-3.5 text-primary" />
            Quick Note
            {scratchpadSaving && <span className="text-[10px] text-muted-foreground font-normal">saving...</span>}
          </h4>
          {scratchpadError && <p className="text-xs text-red-400 mb-2">{scratchpadError}</p>}
          <textarea
            value={scratchpad}
            onChange={e => setScratchpad(e.target.value)}
            onBlur={saveScratchpad}
            placeholder="Type a quick note... auto-saves on blur"
            rows={3}
            className="w-full px-3 py-2 text-sm rounded-lg bg-secondary/80 border border-border/50 text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary resize-none transition-all"
          />
        </section>

        {/* GravitasIndex */}
        {contact.gravitasScore && (
          <section className="p-4 rounded-xl border border-border/50 bg-secondary/30">
            <h4 className="text-xs font-semibold text-foreground uppercase tracking-wider flex items-center gap-2 mb-3">
              <Shield className="h-3.5 w-3.5 text-primary" />
              GravitasIndex
            </h4>
            <span className={`inline-flex items-center px-3 py-1.5 rounded-lg text-sm font-semibold capitalize ${GRAVITAS_BADGE[contact.gravitasScore]}`}>
              {contact.gravitasScore}
            </span>
            {contact.gravitasRationale && (
              <p className="mt-2 text-xs text-muted-foreground leading-relaxed">{contact.gravitasRationale}</p>
            )}
            {contact.gravitasScoredAt && (
              <p className="mt-1 text-[10px] text-muted-foreground/60">Scored {contact.gravitasScoredAt}</p>
            )}
          </section>
        )}

        {/* Editable Contact Info */}
        <section className="space-y-3">
          <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Contact Information <span className="normal-case font-normal text-muted-foreground/60">(click to edit)</span></h4>
          <div className="space-y-2">
            <EditableField field="name" label="Full name" icon={User}>
              <span className="text-foreground">{contact.name}</span>
            </EditableField>
            <EditableField field="email" label="Email" icon={Mail} type="email">
              <span className="text-foreground truncate">{contact.email}</span>
            </EditableField>
            <EditableField field="phone" label="Phone" icon={Phone}>
              <span className="text-foreground">{contact.phone || <span className="text-muted-foreground/50">—</span>}</span>
            </EditableField>
            <EditableField field="company" label="Company" icon={Building2}>
              <span className="text-foreground">{contact.company || <span className="text-muted-foreground/50">—</span>}</span>
            </EditableField>
            <EditableField field="title" label="Title" icon={Briefcase}>
              <span className="text-foreground">{contact.title || <span className="text-muted-foreground/50">—</span>}</span>
            </EditableField>
            <EditableField field="status" label="Status" icon={Shield} type="select">
              <span className={`capitalize font-medium ${
                contact.status === "active" ? "text-emerald-400" : "text-muted-foreground"
              }`}>{contact.status}</span>
            </EditableField>
            <EditableField field="tags" label="Tags (comma-separated)" icon={Tag}>
              <div className="flex gap-1 flex-wrap">
                {contact.tags.length > 0
                  ? contact.tags.map(t => (
                    <span key={t} className="px-2 py-0.5 rounded-md text-[10px] bg-background border border-border text-foreground/90">{t}</span>
                  ))
                  : <span className="text-muted-foreground/50 text-xs">—</span>
                }
              </div>
            </EditableField>
          </div>
        </section>

        {/* Source */}
        <section className="space-y-3">
          <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Source</h4>
          <div className="p-3 rounded-lg bg-secondary/50 border border-border/50">
            <p className="text-sm text-foreground/90">{contact.source || "—"}</p>
          </div>
        </section>

        {/* Next Action */}
        <section className="space-y-3">
          <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-2">
            Next Action
            {isOverdue && <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-red-500/15 text-red-400 ring-1 ring-red-500/30 font-semibold normal-case">Overdue</span>}
          </h4>
          <div className={`p-4 rounded-xl border space-y-3 ${isOverdue ? "bg-red-500/5 border-red-500/20" : "bg-primary/5 border-primary/20"}`}>
            <div
              className="text-sm font-medium text-foreground cursor-pointer hover:text-primary transition-colors"
              onClick={() => setEditing(editing === "nextAction" ? null : "nextAction")}
            >
              {editing === "nextAction" ? (
                <input
                  autoFocus
                  value={editValues.nextAction}
                  onChange={e => setEditValues(v => ({ ...v, nextAction: e.target.value }))}
                  onKeyDown={e => { if (e.key === "Enter") save("nextAction"); if (e.key === "Escape") setEditing(null) }}
                  onBlur={() => save("nextAction")}
                  className="w-full bg-transparent focus:outline-none text-sm"
                  placeholder="Next action..."
                />
              ) : (
                <span>{contact.nextAction || <span className="text-muted-foreground/50">—</span>}</span>
              )}
            </div>
            <div
              className="flex items-center gap-2 cursor-pointer"
              onClick={() => setEditing(editing === "nextActionDate" ? null : "nextActionDate")}
            >
              <Calendar className={`h-3.5 w-3.5 shrink-0 ${isOverdue ? "text-red-400" : "text-muted-foreground"}`} />
              {editing === "nextActionDate" ? (
                <input
                  autoFocus
                  type="date"
                  value={editValues.nextActionDate}
                  onChange={e => setEditValues(v => ({ ...v, nextActionDate: e.target.value }))}
                  onBlur={() => save("nextActionDate")}
                  className="bg-transparent text-xs focus:outline-none text-foreground"
                />
              ) : (
                <span className={`text-xs ${isOverdue ? "text-red-400 font-medium" : "text-muted-foreground"}`}>
                  {contact.nextActionDate || "No date set"}
                </span>
              )}
            </div>
          </div>
        </section>

        {/* Financial Summary — only renders if contact has proposals */}
        <FinancialSummaryCard contactId={contact.id} />

        {/* Payment History — only renders if Stripe payments exist */}
        <PaymentHistory contactId={contact.id} />

        {/* Documents */}
        <DocumentsSection contactId={contact.id} />

        {/* Activity Timeline */}
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Activity Timeline</h4>
            {contact.activities.length > 0 && (
              <div className="flex items-center gap-1 flex-wrap">
                {([
                  { key: 'all', label: 'All' },
                  { key: 'call', label: 'Calls' },
                  { key: 'email', label: 'Emails' },
                  { key: 'sms', label: 'SMS' },
                  { key: 'note', label: 'Notes' },
                ] as const).map(({ key, label }) => (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={activityFilter === key}
                    onClick={() => setActivityFilter(key)}
                    className={`px-2 py-0.5 rounded-md text-[11px] font-medium transition-colors ${
                      activityFilter === key
                        ? 'bg-primary text-primary-foreground'
                        : 'bg-secondary/60 text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}
          </div>
          {(() => {
            const filteredActivities = activityFilter === 'all'
              ? contact.activities
              : contact.activities.filter((a) => a.type === activityFilter)
            if (filteredActivities.length === 0) {
              return (
                <p className="text-xs text-muted-foreground/50 text-center py-4">
                  {contact.activities.length === 0 ? 'No activities yet' : `No ${activityFilter} activities`}
                </p>
              )
            }
            return (
              <div className="space-y-3">
                {filteredActivities.map((activity, idx) => (
                  <div key={activity.id} className="flex gap-3">
                    <div className="flex flex-col items-center">
                      <div className={`w-6 h-6 rounded-md flex items-center justify-center mt-0.5 shrink-0 ${
                        activity.type === 'gravitas' ? 'bg-primary/15 text-primary' :
                        activity.type === 'call'     ? 'bg-blue-500/15 text-blue-400' :
                        activity.type === 'email'    ? 'bg-violet-500/15 text-violet-400' :
                        activity.type === 'sms'      ? 'bg-sky-500/15 text-sky-400' :
                        activity.type === 'meeting'  ? 'bg-amber-500/15 text-amber-400' :
                        activity.type === 'system'   ? 'bg-secondary text-muted-foreground' :
                        'bg-secondary text-muted-foreground'
                      }`}>
                        <ActivityIcon type={activity.type} />
                      </div>
                      {idx < filteredActivities.length - 1 && <div className="w-px flex-1 bg-border mt-1" />}
                    </div>
                  <div className="pb-3 flex-1">
                    <div className="flex items-center gap-2 mb-1 flex-wrap">
                      <span className={`text-[10px] px-2 py-1 rounded-md font-semibold uppercase tracking-wider ${
                        activity.type === "gravitas" ? "bg-primary/15 text-primary ring-1 ring-primary/30" :
                        activity.type === "email"    ? "bg-violet-500/15 text-violet-400 ring-1 ring-violet-500/20" :
                        "bg-secondary text-muted-foreground"
                      }`}>
                        {activity.type}
                      </span>
                      {/* Email direction badge */}
                      {activity.type === "email" && (() => {
                        const desc = activity.description ?? ""
                        const isInbound  = desc.startsWith("Inbound:")
                        const isOutbound = desc.startsWith("Outbound:")
                        if (!isInbound && !isOutbound) return null
                        return (
                          <span className={`text-[10px] px-1.5 py-0.5 rounded font-semibold uppercase tracking-wider ${
                            isInbound ? "bg-blue-500/15 text-blue-400" : "bg-violet-500/15 text-violet-400"
                          }`}>
                            {isInbound ? "In" : "Out"}
                          </span>
                        )
                      })()}
                      <span className="text-xs text-muted-foreground">{activity.date}</span>
                    </div>
                    {/* For email activities, render subject prominently */}
                    {activity.type === "email" ? (() => {
                      const desc = activity.description ?? ""
                      const subjectMatch = desc.match(/^(?:Inbound|Outbound):\s*(.+)$/)
                      const subject = subjectMatch ? subjectMatch[1] : desc
                      return <p className="text-sm text-foreground/90 font-medium truncate">{subject}</p>
                    })() : (
                      <p className="text-sm text-foreground/90">{activity.description}</p>
                    )}
                  </div>
                </div>
              ))}
            </div>
            )
          })()}
        </section>
      </div>

      <ImessageModal
        open={imessageOpen}
        onClose={() => setImessageOpen(false)}
        contactId={contact.id}
        contactName={contact.name}
        companyName={contact.company}
        initialPhone={contact.phone}
        workspace={contact.workspace}
        onLogged={() => onEdited?.(contact.id)}
      />
    </div>
  )
}
