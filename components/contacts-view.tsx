"use client"

import { useState, useRef, useEffect } from "react"
import { useCRM, type Contact, type Activity, type GravitasScore } from "@/lib/crm-context"
import { extractDomain } from "@/lib/utils"
import { CompanyLogo } from "@/components/company-logo"
import {
  Search, Plus, User, Phone, Mail, Tag, ChevronRight, X, Calendar, Shield,
  Trash2, Pencil, Check, Download, GitBranch, MessageSquare, AlertCircle, Upload, PhoneCall, Copy,
  Zap, Settings, FileText, Link,
} from "lucide-react"
import { toast } from "sonner"
import { type DocumentInsight } from "@/lib/document-extractor"

interface ContactDocument {
  id: string
  file_name: string
  file_type: string | null
  file_size_bytes: number | null
  uploaded_at: string
}

interface ContactFinancialSummary {
  total_contract_value_cents: number
  total_collected_cents: number
  balance_owed_cents: number
  active_retainer: boolean
  retainer_amount_cents: number | null
  proposal_count: number
  accepted_count: number
  invoice_total_cents: number
  invoice_paid_cents: number
}

// ── Activity type icons ────────────────────────────────────────
type ActivityIconType = 'call' | 'email' | 'meeting' | 'note' | 'gravitas' | 'system'

const ACTIVITY_ICONS: Record<ActivityIconType, React.ElementType> = {
  call:     Phone,
  email:    Mail,
  meeting:  Calendar,
  note:     FileText,
  gravitas: Zap,
  system:   Settings,
}

function ActivityIcon({ type }: { type: string }) {
  const Icon = ACTIVITY_ICONS[type as ActivityIconType] ?? FileText
  return <Icon className="h-3.5 w-3.5 shrink-0" />
}

// ── Comm status badge (read-only for contacts) ─────────────────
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

function CommBadge({ status }: { status: string | null | undefined }) {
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

// ── Saved Views ────────────────────────────────────────────────
interface SavedView {
  id: string
  name: string
  filters: {
    type?: string
    workspace?: string
    status?: string
  }
}

function SavedViewsRow({
  views,
  activeViewId,
  onSelect,
  onDelete,
  onSave,
  currentFilters,
}: {
  views: SavedView[]
  activeViewId: string | null
  onSelect: (v: SavedView) => void
  onDelete: (id: string) => void
  onSave: (name: string) => Promise<void>
  currentFilters: { type: string; workspace: string; status: string }
}) {
  const [showSavePopover, setShowSavePopover] = useState(false)
  const [viewName, setViewName] = useState('')
  const [saving, setSaving] = useState(false)

  const save = async () => {
    if (!viewName.trim()) return
    setSaving(true)
    await onSave(viewName.trim())
    setViewName('')
    setShowSavePopover(false)
    setSaving(false)
  }

  return (
    <div className="flex items-center gap-2 flex-wrap">
      {/* All Contacts — always the default */}
      <button
        onClick={() => onSelect({ id: '__all__', name: 'All Contacts', filters: {} })}
        className={`px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wider rounded-lg transition-all ${
          activeViewId === null || activeViewId === '__all__'
            ? 'bg-primary/10 text-primary ring-1 ring-primary/30'
            : 'bg-secondary/80 text-muted-foreground hover:text-foreground hover:bg-secondary border border-border/50'
        }`}
      >
        All Contacts
      </button>

      {views.slice(0, 5).map(v => (
        <div key={v.id} className="relative group flex items-center">
          <button
            onClick={() => onSelect(v)}
            className={`pl-3 pr-7 py-1.5 text-[10px] font-semibold uppercase tracking-wider rounded-lg transition-all ${
              activeViewId === v.id
                ? 'bg-primary/10 text-primary ring-1 ring-primary/30'
                : 'bg-secondary/80 text-muted-foreground hover:text-foreground hover:bg-secondary border border-border/50'
            }`}
          >
            {v.name}
          </button>
          <button
            onClick={e => { e.stopPropagation(); onDelete(v.id) }}
            className="absolute right-1.5 top-1/2 -translate-y-1/2 opacity-0 group-hover:opacity-100 transition-opacity p-0.5 rounded text-muted-foreground hover:text-red-400"
          >
            <X className="h-2.5 w-2.5" />
          </button>
        </div>
      ))}

      {/* Save current view button */}
      <div className="relative">
        <button
          onClick={() => setShowSavePopover(v => !v)}
          className="p-1.5 rounded-lg bg-secondary/80 border border-border/50 text-muted-foreground hover:text-foreground hover:bg-secondary transition-all"
          title="Save current view"
        >
          <Plus className="h-3.5 w-3.5" />
        </button>
        {showSavePopover && (
          <>
            <div className="fixed inset-0 z-40" onClick={() => setShowSavePopover(false)} />
            <div className="absolute left-0 top-full mt-1 w-52 rounded-xl border border-border bg-popover/95 backdrop-blur-sm shadow-xl z-50 p-3 space-y-2">
              <p className="text-xs font-semibold text-foreground">Save current filters</p>
              <p className="text-[10px] text-muted-foreground">
                Type: {currentFilters.type}, Status: {currentFilters.status}, Workspace: {currentFilters.workspace}
              </p>
              <input
                autoFocus
                value={viewName}
                onChange={e => setViewName(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && save()}
                placeholder="View name..."
                className="w-full px-2.5 py-1.5 text-xs rounded-lg bg-background border border-border text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary"
              />
              <button
                onClick={save}
                disabled={!viewName.trim() || saving}
                className="w-full px-3 py-1.5 text-xs font-medium rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
              >
                {saving ? 'Saving...' : 'Save View'}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}

const GRAVITAS_BADGE: Record<GravitasScore, string> = {
  opportunity: "bg-emerald-500/15 text-emerald-400 ring-1 ring-emerald-500/30",
  reputation:  "bg-blue-500/15 text-blue-400 ring-1 ring-blue-500/30",
  risk:        "bg-red-500/15 text-red-400 ring-1 ring-red-500/30",
  noise:       "bg-secondary text-muted-foreground ring-1 ring-border",
}

// ─── Add Contact Modal ────────────────────────────────────────────────────────
function AddContactModal({ onClose, onCreate }: {
  onClose: () => void
  onCreate: (contact: Contact) => void
}) {
  const { createContact } = useCRM()
  const [saving, setSaving] = useState(false)
  const [form, setForm] = useState({
    name: "", email: "", phone: "", company: "", title: "",
    workspace: "Real Estate" as Contact["workspace"],
    contactType: "lead" as Contact["contactType"],
    status: "active" as Contact["status"],
    source: "manual" as Contact["source"],
    nextAction: "", nextActionDate: "", tags: "",
  })

  const submit = async () => {
    if (!form.name.trim() || !form.email.trim()) return
    setSaving(true)
    const result = await createContact({
      name: form.name.trim(),
      email: form.email.trim(),
      phone: form.phone.trim(),
      company: form.company.trim(),
      title: form.title.trim(),
      workspace: form.workspace,
      contactType: form.contactType,
      status: form.status,
      source: form.source,
      nextAction: form.nextAction.trim(),
      nextActionDate: form.nextActionDate || "",
      tags: form.tags ? form.tags.split(",").map(t => t.trim()).filter(Boolean) : [],
    })
    setSaving(false)
    if (result) { onCreate(result); onClose() }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-background/80 backdrop-blur-sm animate-fade-in">
      <div className="w-full max-w-md rounded-2xl bg-card border border-border shadow-2xl max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between px-6 py-4 border-b border-border/50 shrink-0">
          <h2 className="text-base font-semibold text-foreground">Add Contact</h2>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground p-1 rounded-lg hover:bg-secondary/50 transition-colors">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="p-6 space-y-4 overflow-y-auto">
          <div className="grid grid-cols-2 gap-3">
            <div className="col-span-2">
              <label className="block text-xs font-medium text-muted-foreground mb-1.5">Name *</label>
              <input
                autoFocus
                value={form.name}
                onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                onKeyDown={e => e.key === "Enter" && submit()}
                placeholder="Full name"
                className="w-full px-3 py-2 text-sm rounded-lg bg-secondary/50 border border-border text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary transition-all"
              />
            </div>
            <div className="col-span-2">
              <label className="block text-xs font-medium text-muted-foreground mb-1.5">Email *</label>
              <input
                value={form.email}
                onChange={e => setForm(f => ({ ...f, email: e.target.value }))}
                placeholder="email@example.com"
                type="email"
                className="w-full px-3 py-2 text-sm rounded-lg bg-secondary/50 border border-border text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary transition-all"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1.5">Phone</label>
              <input
                value={form.phone}
                onChange={e => setForm(f => ({ ...f, phone: e.target.value }))}
                placeholder="555-555-5555"
                className="w-full px-3 py-2 text-sm rounded-lg bg-secondary/50 border border-border text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary transition-all"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1.5">Company</label>
              <input
                value={form.company}
                onChange={e => setForm(f => ({ ...f, company: e.target.value }))}
                placeholder="Company name"
                className="w-full px-3 py-2 text-sm rounded-lg bg-secondary/50 border border-border text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary transition-all"
              />
            </div>
            <div className="col-span-2">
              <label className="block text-xs font-medium text-muted-foreground mb-1.5">Title</label>
              <input
                value={form.title}
                onChange={e => setForm(f => ({ ...f, title: e.target.value }))}
                placeholder="Job title"
                className="w-full px-3 py-2 text-sm rounded-lg bg-secondary/50 border border-border text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary transition-all"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1.5">Workspace</label>
              <select
                value={form.workspace}
                onChange={e => setForm(f => ({ ...f, workspace: e.target.value as Contact["workspace"] }))}
                className="w-full px-3 py-2 text-sm rounded-lg bg-secondary/50 border border-border text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary transition-all"
              >
                <option value="Real Estate">Real Estate</option>
                <option value="Consulting">Consulting</option>
                <option value="Product">Product</option>
                <option value="GravitasIndex">GravitasIndex</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1.5">Type</label>
              <select
                value={form.contactType}
                onChange={e => setForm(f => ({ ...f, contactType: e.target.value as Contact["contactType"] }))}
                className="w-full px-3 py-2 text-sm rounded-lg bg-secondary/50 border border-border text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary transition-all"
              >
                <option value="lead">Lead</option>
                <option value="client">Client</option>
                <option value="partner">Partner</option>
                <option value="vendor">Vendor</option>
                <option value="other">Other</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1.5">Status</label>
              <select
                value={form.status}
                onChange={e => setForm(f => ({ ...f, status: e.target.value as Contact["status"] }))}
                className="w-full px-3 py-2 text-sm rounded-lg bg-secondary/50 border border-border text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary transition-all"
              >
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
                <option value="closed">Closed</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1.5">Source</label>
              <select
                value={form.source}
                onChange={e => setForm(f => ({ ...f, source: e.target.value as Contact["source"] }))}
                className="w-full px-3 py-2 text-sm rounded-lg bg-secondary/50 border border-border text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary transition-all"
              >
                <option value="manual">Manual</option>
                <option value="website">Website</option>
                <option value="valuation">Valuation</option>
                <option value="fin_ai">Fin AI</option>
                <option value="referral">Referral</option>
                <option value="other">Other</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1.5">Next Action Date</label>
              <input
                value={form.nextActionDate}
                onChange={e => setForm(f => ({ ...f, nextActionDate: e.target.value }))}
                type="date"
                className="w-full px-3 py-2 text-sm rounded-lg bg-secondary/50 border border-border text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary transition-all"
              />
            </div>
            <div className="col-span-2">
              <label className="block text-xs font-medium text-muted-foreground mb-1.5">Next Action</label>
              <input
                value={form.nextAction}
                onChange={e => setForm(f => ({ ...f, nextAction: e.target.value }))}
                placeholder="e.g. Schedule showing"
                className="w-full px-3 py-2 text-sm rounded-lg bg-secondary/50 border border-border text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary transition-all"
              />
            </div>
            <div className="col-span-2">
              <label className="block text-xs font-medium text-muted-foreground mb-1.5">Tags <span className="font-normal">(comma-separated)</span></label>
              <input
                value={form.tags}
                onChange={e => setForm(f => ({ ...f, tags: e.target.value }))}
                placeholder="investor, warm, referral"
                className="w-full px-3 py-2 text-sm rounded-lg bg-secondary/50 border border-border text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary transition-all"
              />
            </div>
          </div>
        </div>
        <div className="flex items-center justify-end gap-2 px-6 py-4 border-t border-border/50 shrink-0">
          <button onClick={onClose} className="px-4 py-2 text-sm rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary/50 transition-colors">
            Cancel
          </button>
          <button
            onClick={submit}
            disabled={!form.name.trim() || !form.email.trim() || saving}
            className="px-4 py-2 text-sm font-medium rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 transition-all shadow-sm disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {saving ? "Saving..." : "Add Contact"}
          </button>
        </div>
      </div>
    </div>
  )
}

// ─── Log Activity Modal ───────────────────────────────────────────────────────
function LogActivityModal({ contact, onClose }: { contact: Contact; onClose: () => void }) {
  const { logActivity } = useCRM()
  const [type, setType] = useState<Activity["type"]>("call")
  const [description, setDescription] = useState("")
  const [saving, setSaving] = useState(false)

  const submit = async () => {
    if (!description.trim()) return
    setSaving(true)
    await logActivity(contact.id, type, description.trim())
    setSaving(false)
    onClose()
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-background/80 backdrop-blur-sm animate-fade-in">
      <div className="w-full max-w-sm rounded-2xl bg-card border border-border shadow-2xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-border/50">
          <h2 className="text-base font-semibold text-foreground">Log Activity</h2>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground p-1 rounded-lg hover:bg-secondary/50 transition-colors">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="p-6 space-y-4">
          <p className="text-sm text-muted-foreground">Contact: <span className="text-foreground font-medium">{contact.name}</span></p>
          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1.5">Type</label>
            <div className="flex gap-2 flex-wrap">
              {(["call", "email", "meeting", "note", "gravitas"] as Activity["type"][]).map(t => (
                <button
                  key={t}
                  onClick={() => setType(t)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium capitalize transition-all ${
                    type === t
                      ? "bg-primary/15 text-primary ring-1 ring-primary/40"
                      : "bg-secondary/50 text-muted-foreground hover:text-foreground hover:bg-secondary"
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1.5">Notes</label>
            <textarea
              autoFocus
              value={description}
              onChange={e => setDescription(e.target.value)}
              placeholder="What happened?"
              rows={3}
              className="w-full px-3 py-2 text-sm rounded-lg bg-secondary/50 border border-border text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary transition-all resize-none"
            />
          </div>
        </div>
        <div className="flex items-center justify-end gap-2 px-6 py-4 border-t border-border/50">
          <button onClick={onClose} className="px-4 py-2 text-sm rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary/50 transition-colors">
            Cancel
          </button>
          <button
            onClick={submit}
            disabled={!description.trim() || saving}
            className="px-4 py-2 text-sm font-medium rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 transition-all shadow-sm disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {saving ? "Saving..." : "Log Activity"}
          </button>
        </div>
      </div>
    </div>
  )
}

// ─── Document Insight Modal ───────────────────────────────────────────────────
function DocumentInsightModal({
  contactId,
  docId,
  insight,
  onClose,
  onApplied,
}: {
  contactId: string
  docId: string
  insight: DocumentInsight
  onClose: () => void
  onApplied: () => void
}) {
  const [approvedContactFields, setApprovedContactFields] = useState(insight.contact_fields.length > 0)
  const [approvedTasks, setApprovedTasks] = useState<number[]>(insight.tasks.map((_, i) => i))
  const [approvedActivities, setApprovedActivities] = useState<number[]>(insight.activities.map((_, i) => i))
  const [approvedContracts, setApprovedContracts] = useState<number[]>(insight.contracts.map((_, i) => i))
  const [approvedPipeline, setApprovedPipeline] = useState(!!insight.pipeline)
  const [applying, setApplying] = useState(false)

  const hasAnything = insight.contact_fields.length > 0 || insight.tasks.length > 0 ||
    insight.activities.length > 0 || insight.contracts.length > 0 || insight.pipeline !== null

  async function handleApply() {
    setApplying(true)
    try {
      const res = await fetch(`/api/contacts/${contactId}/documents/${docId}/apply`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          insight,
          approved: {
            contact_fields: approvedContactFields,
            tasks: approvedTasks,
            activities: approvedActivities,
            contracts: approvedContracts,
            pipeline: approvedPipeline,
          },
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        toast.error(data.error || 'Failed to apply changes')
        return
      }
      const { applied } = data
      const parts = [
        applied.contact_fields > 0 && `${applied.contact_fields} field${applied.contact_fields > 1 ? 's' : ''} updated`,
        applied.tasks > 0 && `${applied.tasks} task${applied.tasks > 1 ? 's' : ''} created`,
        applied.activities > 0 && `${applied.activities} activit${applied.activities > 1 ? 'ies' : 'y'} logged`,
        applied.contracts > 0 && `${applied.contracts} contract${applied.contracts > 1 ? 's' : ''} created`,
        applied.pipeline && 'pipeline updated',
      ].filter(Boolean).join(', ')
      toast.success(`Applied: ${parts || 'nothing selected'}`)
      onApplied()
      onClose()
    } catch {
      toast.error('Failed to apply changes')
    } finally {
      setApplying(false)
    }
  }

  function toggleTask(idx: number) {
    setApprovedTasks(prev => prev.includes(idx) ? prev.filter(i => i !== idx) : [...prev, idx])
  }
  function toggleActivity(idx: number) {
    setApprovedActivities(prev => prev.includes(idx) ? prev.filter(i => i !== idx) : [...prev, idx])
  }
  function toggleContract(idx: number) {
    setApprovedContracts(prev => prev.includes(idx) ? prev.filter(i => i !== idx) : [...prev, idx])
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-background/80 backdrop-blur-sm">
      <div className="w-full max-w-lg rounded-2xl bg-card border border-border shadow-2xl max-h-[85vh] flex flex-col">

        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-border/50 shrink-0">
          <div>
            <h2 className="text-sm font-semibold">AI Document Analysis</h2>
            <p className="text-xs text-muted-foreground mt-0.5">{insight.document_type} — {insight.summary}</p>
          </div>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground p-1 rounded-lg hover:bg-secondary/50 transition-colors">
            <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {!hasAnything && (
            <p className="text-sm text-muted-foreground text-center py-4">No CRM data could be extracted from this document.</p>
          )}

          {/* Contact Fields */}
          {insight.contact_fields.length > 0 && (
            <section>
              <label className="flex items-center gap-2 text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2 cursor-pointer">
                <input type="checkbox" checked={approvedContactFields} onChange={e => setApprovedContactFields(e.target.checked)} className="rounded" />
                Contact Updates ({insight.contact_fields.length})
              </label>
              <div className="space-y-1.5">
                {insight.contact_fields.map((f, i) => (
                  <div key={i} className="flex items-start gap-2 p-2.5 rounded-lg bg-secondary/40 text-xs">
                    <span className="font-medium text-foreground capitalize w-20 shrink-0">{f.field}</span>
                    <span className="text-muted-foreground line-through truncate">{f.current ?? '—'}</span>
                    <svg className="h-3 w-3 text-muted-foreground shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" /></svg>
                    <span className="text-emerald-500 font-medium truncate">{f.proposed}</span>
                    <span className={`ml-auto shrink-0 px-1.5 py-0.5 rounded text-[9px] font-semibold ${f.confidence === 'high' ? 'bg-emerald-500/10 text-emerald-500' : f.confidence === 'medium' ? 'bg-amber-500/10 text-amber-500' : 'bg-gray-500/10 text-gray-500'}`}>{f.confidence}</span>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Pipeline */}
          {insight.pipeline && (
            <section>
              <label className="flex items-center gap-2 text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2 cursor-pointer">
                <input type="checkbox" checked={approvedPipeline} onChange={e => setApprovedPipeline(e.target.checked)} className="rounded" />
                Pipeline
              </label>
              <div className="p-2.5 rounded-lg bg-secondary/40 text-xs space-y-1">
                <div className="flex gap-2"><span className="text-muted-foreground w-20">Stage</span><span className="capitalize font-medium">{insight.pipeline.stage}</span></div>
                <div className="flex gap-2"><span className="text-muted-foreground w-20">Deal</span><span className="font-medium">{insight.pipeline.deal_name}</span></div>
                <div className="flex gap-2"><span className="text-muted-foreground w-20">Value</span><span className="font-medium">${insight.pipeline.deal_value.toLocaleString()}</span></div>
                <div className="flex gap-2"><span className="text-muted-foreground w-20">Next</span><span>{insight.pipeline.next_action}</span></div>
              </div>
            </section>
          )}

          {/* Tasks */}
          {insight.tasks.length > 0 && (
            <section>
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">Tasks ({insight.tasks.length})</p>
              <div className="space-y-1.5">
                {insight.tasks.map((t, i) => (
                  <label key={i} className="flex items-start gap-2 p-2.5 rounded-lg bg-secondary/40 text-xs cursor-pointer hover:bg-secondary/60 transition-colors">
                    <input type="checkbox" checked={approvedTasks.includes(i)} onChange={() => toggleTask(i)} className="rounded mt-0.5 shrink-0" />
                    <div className="flex-1 min-w-0">
                      <p className="font-medium text-foreground">{t.description}</p>
                      <p className="text-muted-foreground">Due in {t.due_days}d · <span className={t.priority === 'high' ? 'text-red-400' : t.priority === 'medium' ? 'text-amber-400' : 'text-gray-400'}>{t.priority}</span></p>
                    </div>
                  </label>
                ))}
              </div>
            </section>
          )}

          {/* Activities */}
          {insight.activities.length > 0 && (
            <section>
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">Activities ({insight.activities.length})</p>
              <div className="space-y-1.5">
                {insight.activities.map((a, i) => (
                  <label key={i} className="flex items-start gap-2 p-2.5 rounded-lg bg-secondary/40 text-xs cursor-pointer hover:bg-secondary/60 transition-colors">
                    <input type="checkbox" checked={approvedActivities.includes(i)} onChange={() => toggleActivity(i)} className="rounded mt-0.5 shrink-0" />
                    <div className="flex-1 min-w-0">
                      <span className="font-medium capitalize mr-1">{a.type}:</span>
                      <span className="text-muted-foreground">{a.description}</span>
                    </div>
                  </label>
                ))}
              </div>
            </section>
          )}

          {/* Contracts */}
          {insight.contracts.length > 0 && (
            <section>
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">Contracts ({insight.contracts.length})</p>
              <div className="space-y-1.5">
                {insight.contracts.map((c, i) => (
                  <label key={i} className="flex items-start gap-2 p-2.5 rounded-lg bg-secondary/40 text-xs cursor-pointer hover:bg-secondary/60 transition-colors">
                    <input type="checkbox" checked={approvedContracts.includes(i)} onChange={() => toggleContract(i)} className="rounded mt-0.5 shrink-0" />
                    <div className="flex-1 min-w-0">
                      <p className="font-medium text-foreground">{c.title}</p>
                      <p className="text-muted-foreground">${(c.value_cents / 100).toLocaleString()} · {c.notes}</p>
                    </div>
                  </label>
                ))}
              </div>
            </section>
          )}
        </div>

        {/* Footer */}
        <div className="flex gap-2 px-5 py-4 border-t border-border/50 shrink-0">
          <button
            onClick={handleApply}
            disabled={applying || !hasAnything}
            className="flex-1 py-2 rounded-lg bg-violet-600 hover:bg-violet-700 text-white text-sm font-medium transition-colors disabled:opacity-50"
          >
            {applying ? 'Applying...' : 'Apply to CRM'}
          </button>
          <button onClick={onClose} className="px-4 py-2 rounded-lg border border-border text-sm transition-colors hover:bg-secondary/50">
            Cancel
          </button>
        </div>
      </div>
    </div>
  )
}

// ─── Documents Section ────────────────────────────────────────────────────────
function DocumentsSection({ contactId }: { contactId: string }) {
  const [docs, setDocs] = useState<ContactDocument[]>([])
  const [loading, setLoading] = useState(true)
  const [uploading, setUploading] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null)
  const [open, setOpen] = useState(true)
  const [analyzing, setAnalyzing] = useState<string | null>(null)
  const [insight, setInsight] = useState<{ docId: string; data: DocumentInsight } | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    fetch(`/api/contacts/${contactId}/documents`)
      .then(r => r.json())
      .then(d => { setDocs(d.documents ?? []); setLoading(false) })
      .catch(() => setLoading(false))
  }, [contactId])

  async function handleUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return

    if (file.size > 10 * 1024 * 1024) {
      toast.error('File exceeds 10MB limit')
      return
    }

    setUploading(true)
    try {
      const content_base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => {
          const result = reader.result as string
          resolve(result.split(',')[1]) // strip data URL prefix
        }
        reader.onerror = reject
        reader.readAsDataURL(file)
      })

      const res = await fetch(`/api/contacts/${contactId}/documents`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          file_name: file.name,
          file_type: file.type || null,
          file_size_bytes: file.size,
          content_base64,
        }),
      })

      const data = await res.json()
      if (!res.ok) {
        toast.error(data.error || 'Upload failed')
        return
      }

      setDocs(prev => [data.document, ...prev])
      toast.success(`${file.name} uploaded`)
    } catch {
      toast.error('Upload failed. Please try again.')
    } finally {
      setUploading(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  async function handleDelete(docId: string) {
    if (confirmDelete !== docId) {
      setConfirmDelete(docId)
      return
    }
    setConfirmDelete(null)
    const res = await fetch(`/api/contacts/${contactId}/documents?doc_id=${docId}`, { method: 'DELETE' })
    if (res.ok) {
      setDocs(prev => prev.filter(d => d.id !== docId))
      toast.success('Document deleted')
    } else {
      toast.error('Failed to delete document')
    }
  }

  async function handleAnalyze(docId: string, fileName: string) {
    if (!fileName.toLowerCase().endsWith('.pdf')) {
      toast.error('Only PDF documents can be analyzed')
      return
    }
    setAnalyzing(docId)
    try {
      const res = await fetch(`/api/contacts/${contactId}/documents/${docId}/analyze`, { method: 'POST' })
      const data = await res.json()
      if (!res.ok) {
        toast.error(data.error || 'Analysis failed')
        return
      }
      setInsight({ docId, data: data.insight })
    } catch {
      toast.error('Analysis failed. Please try again.')
    } finally {
      setAnalyzing(null)
    }
  }

  function fmtSize(bytes: number | null): string {
    if (!bytes) return ''
    if (bytes < 1024) return `${bytes} B`
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
  }

  return (
    <div className="border-t border-border/50">
      <button
        onClick={() => setOpen(o => !o)}
        className="w-full flex items-center justify-between px-4 py-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground hover:text-foreground transition-colors"
      >
        <span>Documents {docs.length > 0 && `(${docs.length})`}</span>
        <svg className={`h-3.5 w-3.5 transition-transform ${open ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      {open && (
        <div className="px-4 pb-4 space-y-2">
          <input
            ref={fileRef}
            type="file"
            className="hidden"
            onChange={handleUpload}
            disabled={uploading}
          />
          <button
            onClick={() => fileRef.current?.click()}
            disabled={uploading}
            className="w-full flex items-center justify-center gap-2 py-2 rounded-lg border border-dashed border-border hover:border-primary/50 hover:bg-primary/5 text-xs text-muted-foreground hover:text-foreground transition-colors disabled:opacity-50"
          >
            <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
            </svg>
            {uploading ? 'Uploading...' : 'Upload file'}
          </button>

          {loading && (
            <p className="text-xs text-muted-foreground text-center py-2">Loading...</p>
          )}

          {!loading && docs.length === 0 && (
            <p className="text-xs text-muted-foreground text-center py-2">No documents yet</p>
          )}

          {docs.map(doc => (
            <div key={doc.id} className="flex items-center gap-2 p-2 rounded-lg bg-secondary/30 hover:bg-secondary/50 transition-colors group">
              <svg className="h-4 w-4 text-muted-foreground shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
              </svg>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-medium truncate">{doc.file_name}</p>
                <p className="text-[10px] text-muted-foreground">
                  {fmtSize(doc.file_size_bytes)}{doc.file_size_bytes ? ' · ' : ''}{new Date(doc.uploaded_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                </p>
              </div>
              <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                <a
                  href={`/api/contacts/${contactId}/documents/${doc.id}/download`}
                  download={doc.file_name}
                  className="p-1 rounded text-muted-foreground hover:text-foreground transition-colors"
                  title="Download"
                >
                  <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                  </svg>
                </a>
                {doc.file_name.toLowerCase().endsWith('.pdf') && (
                  <button
                    onClick={() => handleAnalyze(doc.id, doc.file_name)}
                    disabled={analyzing === doc.id}
                    className="p-1 rounded text-muted-foreground hover:text-violet-500 transition-colors"
                    title="Analyze with AI"
                  >
                    {analyzing === doc.id
                      ? <div className="h-3.5 w-3.5 rounded-full border-2 border-violet-500 border-t-transparent animate-spin" />
                      : <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.347.347a3.5 3.5 0 01-4.95 0l-.347-.347z" /></svg>
                    }
                  </button>
                )}
                {confirmDelete === doc.id ? (
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => handleDelete(doc.id)}
                      className="px-1.5 py-0.5 text-[10px] font-semibold rounded bg-destructive text-destructive-foreground"
                    >
                      Delete
                    </button>
                    <button
                      onClick={() => setConfirmDelete(null)}
                      className="px-1.5 py-0.5 text-[10px] rounded border border-border text-muted-foreground"
                    >
                      ×
                    </button>
                  </div>
                ) : (
                  <button
                    onClick={() => handleDelete(doc.id)}
                    className="p-1 rounded text-muted-foreground hover:text-destructive transition-colors"
                    title="Delete"
                  >
                    <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                    </svg>
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
      {insight && (
        <DocumentInsightModal
          contactId={contactId}
          docId={insight.docId}
          insight={insight.data}
          onClose={() => setInsight(null)}
          onApplied={() => {
            setInsight(null)
          }}
        />
      )}
    </div>
  )
}

// ─── Payment History ──────────────────────────────────────────────────────────
interface PaymentData {
  payments: Array<{
    id: string
    stripe_id: string
    type: string
    status: string
    amount_cents: number
    currency: string
    description: string | null
    stripe_created_at: string
  }>
  subscriptions: Array<{
    id: string
    stripe_id: string
    status: string
    amount_cents: number
    currency: string
    interval: string
    current_period_start: string
    current_period_end: string
  }>
}

function PaymentHistory({ contactId }: { contactId: string }) {
  const [data, setData] = useState<PaymentData | null>(null)
  const [open, setOpen] = useState(true)

  useEffect(() => {
    fetch(`/api/contacts/${contactId}/payments`)
      .then(r => r.json())
      .then(setData)
      .catch(() => {})
  }, [contactId])

  if (!data || (data.payments.length === 0 && data.subscriptions.length === 0)) return null

  function fmt(cents: number): string {
    const sign = cents < 0 ? '-' : ''
    const abs = Math.abs(cents)
    return `${sign}$${(abs / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
  }

  return (
    <div className="border-t border-border/50">
      <button
        onClick={() => setOpen(o => !o)}
        className="w-full flex items-center justify-between px-4 py-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground hover:text-foreground transition-colors"
      >
        <span>Stripe Payments</span>
        <svg className={`h-3.5 w-3.5 transition-transform ${open ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      {open && (
        <div className="px-4 pb-4 space-y-3">
          {/* Active subscriptions */}
          {data.subscriptions.filter(s => s.status === 'active').length > 0 && (
            <div className="space-y-2">
              <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">Active Subscriptions</p>
              {data.subscriptions
                .filter(s => s.status === 'active')
                .map(sub => (
                  <div key={sub.id} className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800">
                    <div className="flex items-center justify-between">
                      <span className="text-xs px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 font-semibold uppercase tracking-wider">
                        Active
                      </span>
                      <span className="text-sm font-bold text-emerald-700 dark:text-emerald-300">
                        {fmt(sub.amount_cents)}/{sub.interval}
                      </span>
                    </div>
                    <p className="text-[10px] text-muted-foreground mt-1">
                      Period: {new Date(sub.current_period_start).toLocaleDateString()} – {new Date(sub.current_period_end).toLocaleDateString()}
                    </p>
                  </div>
                ))}
            </div>
          )}

          {/* Payment history */}
          {data.payments.length > 0 && (
            <div className="space-y-2">
              <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">Payment History</p>
              {data.payments.map(payment => (
                <div key={payment.id} className="p-3 rounded-lg bg-secondary/40 border border-border/50 flex items-center justify-between">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <span className={`text-[10px] px-2 py-0.5 rounded-md font-semibold uppercase tracking-wider ${
                        payment.type === 'charge'
                          ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                          : 'bg-red-500/15 text-red-600 dark:text-red-400'
                      }`}>
                        {payment.type}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {new Date(payment.stripe_created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                      </span>
                    </div>
                    {payment.description && (
                      <p className="text-xs text-foreground/80 truncate">{payment.description}</p>
                    )}
                  </div>
                  <div className="text-right ml-3 shrink-0">
                    <p className={`text-sm font-bold ${
                      payment.type === 'charge' ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'
                    }`}>
                      {fmt(payment.amount_cents)}
                    </p>
                    <p className="text-[10px] text-muted-foreground uppercase">{payment.status}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

// ─── Financial Summary Card ───────────────────────────────────────────────────
function FinancialSummaryCard({ contactId }: { contactId: string }) {
  const [data, setData] = useState<ContactFinancialSummary | null>(null)
  const [open, setOpen] = useState(true)

  useEffect(() => {
    fetch(`/api/contacts/${contactId}/financial-summary`)
      .then(r => r.json())
      .then(setData)
      .catch(() => {})
  }, [contactId])

  if (!data || data.proposal_count === 0) return null

  function fmt(cents: number): string {
    return `$${(cents / 100).toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`
  }

  return (
    <div className="border-t border-border/50">
      <button
        onClick={() => setOpen(o => !o)}
        className="w-full flex items-center justify-between px-4 py-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground hover:text-foreground transition-colors"
      >
        <span>Financials</span>
        <svg className={`h-3.5 w-3.5 transition-transform ${open ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      {open && (
        <div className="px-4 pb-4 space-y-2">
          <div className="grid grid-cols-2 gap-2">
            <div className="p-3 rounded-lg bg-secondary/40">
              <p className="text-[10px] text-muted-foreground mb-0.5">Contract Value</p>
              <p className="text-sm font-semibold">{fmt(data.total_contract_value_cents)}</p>
            </div>
            <div className="p-3 rounded-lg bg-secondary/40">
              <p className="text-[10px] text-muted-foreground mb-0.5">Collected</p>
              <p className="text-sm font-semibold text-emerald-600 dark:text-emerald-400">{fmt(data.total_collected_cents)}</p>
            </div>
            {data.balance_owed_cents > 0 && (
              <div className="p-3 rounded-lg bg-secondary/40">
                <p className="text-[10px] text-muted-foreground mb-0.5">Balance Owed</p>
                <p className="text-sm font-semibold text-amber-600 dark:text-amber-400">{fmt(data.balance_owed_cents)}</p>
              </div>
            )}
            {data.active_retainer && data.retainer_amount_cents && (
              <div className="p-3 rounded-lg bg-purple-50 dark:bg-purple-950/30 border border-purple-200 dark:border-purple-800">
                <p className="text-[10px] text-purple-600 dark:text-purple-400 mb-0.5">Retainer / mo</p>
                <p className="text-sm font-semibold text-purple-700 dark:text-purple-300">{fmt(data.retainer_amount_cents)}</p>
              </div>
            )}
          </div>
          <p className="text-[10px] text-muted-foreground px-1">
            {data.accepted_count} of {data.proposal_count} proposal{data.proposal_count !== 1 ? 's' : ''} accepted
            {data.invoice_total_cents > 0 && ` · ${fmt(data.invoice_paid_cents)} of ${fmt(data.invoice_total_cents)} invoiced`}
          </p>
        </div>
      )}
    </div>
  )
}

// ─── Contact Detail Panel ─────────────────────────────────────────────────────
function ContactDetail({ contact, onClose, onDelete, onLogActivity }: {
  contact: Contact
  onClose: () => void
  onDelete: (id: string) => void
  onLogActivity: (contact: Contact) => void
}) {
  const { updateContact, addToPipeline, pipeline } = useCRM()
  const [confirming, setConfirming] = useState(false)
  const [editing, setEditing] = useState<string | null>(null)
  const [editValues, setEditValues] = useState({
    name: contact.name,
    email: contact.email,
    phone: contact.phone,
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
      const data = await res.json()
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

  const saveScratchpad = async () => {
    if (scratchpad === (contact.notes || '')) return
    setScratchpadSaving(true)
    await updateContact(contact.id, { notes: scratchpad })
    await fetch('/api/activities', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ contactId: contact.id, type: 'note', description: scratchpad, date: new Date().toISOString().split('T')[0] }),
    })
    setScratchpadSaving(false)
  }

  const inPipeline = pipeline.some(p => p.contactId === contact.id)
  const today = new Date().toISOString().split("T")[0]
  const isOverdue = contact.nextActionDate && contact.nextActionDate < today

  const save = async (field: string) => {
    const updates: Parameters<typeof updateContact>[1] = {}
    if (field === "name" && editValues.name.trim()) updates.name = editValues.name.trim()
    if (field === "email" && editValues.email.trim()) updates.email = editValues.email.trim()
    if (field === "phone") updates.phone = editValues.phone.trim()
    if (field === "status") updates.status = editValues.status
    if (field === "nextAction") updates.nextAction = editValues.nextAction.trim()
    if (field === "nextActionDate") updates.nextActionDate = editValues.nextActionDate
    if (field === "tags") updates.tags = editValues.tags.split(",").map(t => t.trim()).filter(Boolean)
    if (Object.keys(updates).length > 0) await updateContact(contact.id, updates)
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
    <div className="w-[560px] border-l border-border bg-card/30 backdrop-blur-sm flex flex-col shrink-0 animate-slide-in">
      <div className="flex items-center justify-between px-5 py-4 border-b border-border/50">
        <div className="flex items-start gap-3">
          <CompanyLogo
            domain={extractDomain(
              typeof contact.metadata?.website === "string" && contact.metadata.website
                ? contact.metadata.website
                : contact.email
            )}
            fallback={contact.company || contact.name}
            size={32}
          />
          <div>
          <div className="flex items-center gap-1.5">
            <h3 className="text-base font-semibold text-foreground">{contact.name}</h3>
            {isOverdue && (
              <span title="Next action overdue">
                <AlertCircle className="h-4 w-4 text-red-400" />
              </span>
            )}
          </div>
          <div className="flex items-center gap-2 mt-1 flex-wrap">
            <span className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-semibold uppercase tracking-wider ${
              contact.status === "active" ? "bg-emerald-500/15 text-emerald-400 ring-1 ring-emerald-500/30" :
              contact.status === "inactive" ? "bg-secondary text-muted-foreground ring-1 ring-border" :
              "bg-secondary text-muted-foreground ring-1 ring-border"
            }`}>
              {contact.status}
            </span>
            <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-semibold uppercase tracking-wider bg-primary/10 text-primary ring-1 ring-primary/20">
              {contact.contactType}
            </span>
            <CommBadge status={contact.metadata?.communication_status != null ? String(contact.metadata.communication_status) : null} />
          </div>
          </div>
        </div>
        <div className="flex items-center gap-1">
          {confirming ? (
            <>
              <span className="text-xs text-muted-foreground mr-1">Delete?</span>
              <button onClick={() => { onDelete(contact.id); onClose() }} className="text-xs px-2 py-1 rounded-md bg-red-500/15 text-red-400 ring-1 ring-red-500/30 hover:bg-red-500/25 transition-colors">Yes</button>
              <button onClick={() => setConfirming(false)} className="text-xs px-2 py-1 rounded-md bg-secondary/80 text-muted-foreground hover:text-foreground transition-colors">No</button>
            </>
          ) : (
            <button onClick={() => setConfirming(true)} className="text-muted-foreground hover:text-red-400 transition-colors p-1.5 rounded-lg hover:bg-red-500/10" title="Delete contact">
              <Trash2 className="h-4 w-4" />
            </button>
          )}
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground transition-colors p-1.5 rounded-lg hover:bg-secondary/50">
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Action buttons */}
      <div className="flex items-center gap-2 px-5 py-3 border-b border-border/30">
        <button
          onClick={() => onLogActivity(contact)}
          className="flex-1 flex items-center justify-center gap-1.5 py-2 text-xs font-medium rounded-lg bg-secondary/80 text-muted-foreground hover:text-foreground hover:bg-secondary transition-all border border-border/50"
          title="Log activity"
        >
          <MessageSquare className="h-3.5 w-3.5" />
          Log
        </button>
        <button
          onClick={handleAddToPipeline}
          disabled={inPipeline || addingToPipeline}
          className="flex-1 flex items-center justify-center gap-1.5 py-2 text-xs font-medium rounded-lg bg-secondary/80 text-muted-foreground hover:text-foreground hover:bg-secondary transition-all border border-border/50 disabled:opacity-40 disabled:cursor-not-allowed"
          title={inPipeline ? "Already in pipeline" : "Add to pipeline"}
        >
          <GitBranch className="h-3.5 w-3.5" />
          {inPipeline ? "In Pipeline" : addingToPipeline ? "Adding…" : "Pipeline"}
        </button>
        <button
          onClick={generateCallBrief}
          className="flex-1 flex items-center justify-center gap-1.5 py-2 text-xs font-medium rounded-lg bg-primary/10 text-primary hover:bg-primary/20 transition-all border border-primary/20"
          title="Prep call brief"
        >
          <PhoneCall className="h-3.5 w-3.5" />
          Prep Call
        </button>
        {contact.workspace === 'Consulting' && contact.contactType === 'lead' && (
          <button
            onClick={pushToSDR}
            disabled={pushingToSDR}
            className="flex-1 flex items-center justify-center gap-1.5 py-2 text-xs font-medium rounded-lg bg-secondary/80 text-muted-foreground hover:text-foreground hover:bg-secondary transition-all border border-border/50 disabled:opacity-40"
            title="Push to SDR qualification pipeline"
          >
            <Zap className="h-3.5 w-3.5" />
            {pushingToSDR ? 'Pushing…' : 'SDR'}
          </button>
        )}
        <button
          onClick={generatePortalLink}
          disabled={generatingPortal}
          className="flex-1 flex items-center justify-center gap-1.5 py-2 text-xs font-medium rounded-lg bg-secondary/80 text-muted-foreground hover:text-foreground hover:bg-secondary transition-all border border-border/50 disabled:opacity-40"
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
                <h2 className="text-base font-semibold">Call Brief</h2>
                <p className="text-xs text-muted-foreground mt-0.5">{contact.name} · {contact.company}</p>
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
        {/* Quick-capture scratchpad */}
        <section>
          <h4 className="text-xs font-semibold text-foreground uppercase tracking-wider flex items-center gap-2 mb-2">
            <MessageSquare className="h-3.5 w-3.5 text-primary" />
            Quick Note
            {scratchpadSaving && <span className="text-[10px] text-muted-foreground font-normal">saving...</span>}
          </h4>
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
          <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Activity Timeline</h4>
          {contact.activities.length === 0 ? (
            <p className="text-xs text-muted-foreground/50 text-center py-4">No activities yet</p>
          ) : (
            <div className="space-y-3">
              {contact.activities.map((activity, idx) => (
                <div key={activity.id} className="flex gap-3">
                  <div className="flex flex-col items-center">
                    <div className={`w-6 h-6 rounded-md flex items-center justify-center mt-0.5 shrink-0 ${
                      activity.type === 'gravitas' ? 'bg-primary/15 text-primary' :
                      activity.type === 'call'     ? 'bg-blue-500/15 text-blue-400' :
                      activity.type === 'email'    ? 'bg-violet-500/15 text-violet-400' :
                      activity.type === 'meeting'  ? 'bg-amber-500/15 text-amber-400' :
                      activity.type === 'system'   ? 'bg-secondary text-muted-foreground' :
                      'bg-secondary text-muted-foreground'
                    }`}>
                      <ActivityIcon type={activity.type} />
                    </div>
                    {idx < contact.activities.length - 1 && <div className="w-px flex-1 bg-border mt-1" />}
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
          )}
        </section>
      </div>
    </div>
  )
}

// ─── CSV Import Modal ─────────────────────────────────────────────────────────
function ImportCSVModal({ onClose, onImported }: { onClose: () => void; onImported: () => void }) {
  const [step, setStep] = useState<'upload' | 'preview' | 'done'>('upload')
  const [rows, setRows] = useState<Record<string, string>[]>([])
  const [result, setResult] = useState<{ imported: number; skipped: number } | null>(null)
  const [loading, setLoading] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  function parseCSV(text: string): Record<string, string>[] {
    const lines = text.trim().split('\n')
    if (lines.length < 2) return []
    const headers = lines[0].split(',').map(h => h.replace(/^"|"$/g, '').trim().toLowerCase().replace(/ /g, '_'))
    return lines.slice(1).map(line => {
      const vals = line.match(/(".*?"|[^,]+|(?<=,)(?=,)|^(?=,)|(?<=,)$)/g) || []
      const obj: Record<string, string> = {}
      headers.forEach((h, i) => { obj[h] = (vals[i] || '').replace(/^"|"$/g, '').trim() })
      return obj
    }).filter(r => r.name || r.email)
  }

  function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = ev => {
      const parsed = parseCSV(ev.target?.result as string)
      setRows(parsed)
      setStep('preview')
    }
    reader.readAsText(file)
  }

  async function doImport() {
    setLoading(true)
    try {
      const res = await fetch('/api/contacts/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rows }),
      })
      const data = await res.json()
      setResult(data)
      setStep('done')
      onImported()
    } catch {
      alert('Import failed. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-background/80 backdrop-blur-sm">
      <div className="w-full max-w-2xl rounded-2xl bg-card border border-border shadow-2xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-border/50">
          <h2 className="text-base font-semibold">Import Contacts</h2>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground p-1 rounded-lg hover:bg-secondary/50">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="p-6">
          {step === 'upload' && (
            <div className="space-y-4">
              <p className="text-sm text-muted-foreground">
                Upload a CSV with columns: <span className="font-mono text-xs">name, email, phone, company, title, workspace, contact_type, source, tags, notes</span>
              </p>
              <div
                className="border-2 border-dashed border-border rounded-xl p-12 text-center cursor-pointer hover:border-primary/50 transition-colors"
                onClick={() => fileRef.current?.click()}
              >
                <Upload className="h-8 w-8 text-muted-foreground mx-auto mb-3" />
                <p className="text-sm font-medium">Click to upload CSV</p>
                <p className="text-xs text-muted-foreground mt-1">Max 500 rows</p>
                <input ref={fileRef} type="file" accept=".csv" className="hidden" onChange={handleFile} />
              </div>
              <p className="text-xs text-muted-foreground">
                Tags should be semicolon-separated. Workspace must be one of: Real Estate, Consulting, Product, GravitasIndex. Unknown values default to Consulting/lead/import.
              </p>
            </div>
          )}

          {step === 'preview' && (
            <div className="space-y-4">
              <p className="text-sm text-muted-foreground">{rows.length} rows detected. Preview (first 5):</p>
              <div className="overflow-x-auto rounded-lg border border-border">
                <table className="w-full text-xs">
                  <thead className="bg-secondary/50">
                    <tr>
                      {['name','email','company','workspace','contact_type'].map(h => (
                        <th key={h} className="px-3 py-2 text-left font-semibold text-muted-foreground uppercase tracking-wider">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {rows.slice(0,5).map((row, i) => (
                      <tr key={i}>
                        {['name','email','company','workspace','contact_type'].map(h => (
                          <td key={h} className="px-3 py-2 truncate max-w-[120px]">{row[h] || '-'}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="flex gap-3 justify-end">
                <button onClick={() => setStep('upload')} className="px-4 py-2 text-sm rounded-lg border border-border hover:bg-secondary/50">Back</button>
                <button
                  onClick={doImport}
                  disabled={loading}
                  className="px-4 py-2 text-sm font-medium rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
                >
                  {loading ? 'Importing...' : `Import ${rows.length} rows`}
                </button>
              </div>
            </div>
          )}

          {step === 'done' && result && (
            <div className="text-center py-6 space-y-3">
              <div className="text-3xl font-bold text-foreground">{result.imported}</div>
              <p className="text-sm text-muted-foreground">contacts imported</p>
              {result.skipped > 0 && <p className="text-xs text-muted-foreground">{result.skipped} skipped (missing name/email or duplicate)</p>}
              <button onClick={onClose} className="mt-4 px-5 py-2 text-sm font-medium rounded-lg bg-primary text-primary-foreground hover:bg-primary/90">Done</button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

// ─── CSV Export ───────────────────────────────────────────────────────────────
function exportCSV(contacts: Contact[]) {
  const headers = ["Name", "Email", "Phone", "Type", "Status", "Source", "Tags", "Next Action", "Next Action Date", "Last Activity", "GravitasIndex"]
  const rows = contacts.map(c => [
    c.name, c.email, c.phone, c.contactType, c.status, c.source,
    c.tags.join("; "), c.nextAction, c.nextActionDate, c.lastActivityAt, c.gravitasScore || "",
  ])
  const csv = [headers, ...rows].map(r => r.map(v => `"${(v || "").replace(/"/g, '""')}"`).join(",")).join("\n")
  const blob = new Blob([csv], { type: "text/csv" })
  const url = URL.createObjectURL(blob)
  const a = document.createElement("a")
  a.href = url; a.download = "contacts.csv"; a.click()
  URL.revokeObjectURL(url)
}

// ─── Main ContactsView ────────────────────────────────────────────────────────
export function ContactsView() {
  const { contacts, deleteContact, hasMore, loadMore } = useCRM()
  const [search, setSearch] = useState("")
  const [statusFilter, setStatusFilter] = useState<string>("all")
  const [typeFilter, setTypeFilter] = useState<string>("all")
  const [workspaceFilter, setWorkspaceFilter] = useState<string>("all")
  const [selectedContact, setSelectedContact] = useState<Contact | null>(null)
  const [showAddModal, setShowAddModal] = useState(false)
  const [showImportModal, setShowImportModal] = useState(false)
  const [logActivityContact, setLogActivityContact] = useState<Contact | null>(null)
  const searchTimeout = useRef<ReturnType<typeof setTimeout> | null>(null)
  const today = new Date().toISOString().split("T")[0]

  // Saved Views
  const [savedViews, setSavedViews] = useState<SavedView[]>([])
  const [activeViewId, setActiveViewId] = useState<string | null>(null)

  useEffect(() => {
    fetch('/api/saved-views?entity_type=contacts')
      .then(r => r.json())
      .then(data => setSavedViews(data.views || []))
      .catch(() => {})
  }, [])

  const handleSelectView = (v: SavedView) => {
    if (v.id === '__all__') {
      setActiveViewId(null)
      setTypeFilter('all')
      setStatusFilter('all')
      setWorkspaceFilter('all')
      return
    }
    setActiveViewId(v.id)
    if (v.filters.type) setTypeFilter(v.filters.type)
    if (v.filters.status) setStatusFilter(v.filters.status)
    if (v.filters.workspace) setWorkspaceFilter(v.filters.workspace)
  }

  const handleSaveView = async (name: string) => {
    try {
      const res = await fetch('/api/saved-views', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          entity_type: 'contacts',
          filters: { type: typeFilter, workspace: workspaceFilter, status: statusFilter },
          columns: [],
          sort_by: 'created_at',
          sort_dir: 'desc',
        }),
      })
      const data = await res.json()
      if (data.view) setSavedViews(prev => [...prev, data.view as SavedView])
    } catch {
      // ignore
    }
  }

  const handleDeleteView = async (id: string) => {
    setSavedViews(prev => prev.filter(v => v.id !== id))
    if (activeViewId === id) setActiveViewId(null)
    try {
      await fetch(`/api/saved-views?id=${id}`, { method: 'DELETE' })
    } catch {
      // ignore
    }
  }

  const filtered = contacts.filter(c => {
    const q = search.toLowerCase()
    const matchesSearch = !q || c.name.toLowerCase().includes(q) || c.email.toLowerCase().includes(q)
    const matchesStatus = statusFilter === "all" || c.status === statusFilter
    const matchesType = typeFilter === "all" || c.contactType === typeFilter
    const matchesWorkspace = workspaceFilter === "all" || c.workspace === workspaceFilter
    return matchesSearch && matchesStatus && matchesType && matchesWorkspace
  })
  const overdueCount = contacts.filter(c => c.nextActionDate && c.nextActionDate < today).length

  // Keep selectedContact in sync when contacts update
  const displayedContact = selectedContact
    ? contacts.find(c => c.id === selectedContact.id) ?? selectedContact
    : null

  if (contacts.length === 0 && !showAddModal) {
    return (
      <>
        <div className="flex-1 flex flex-col items-center justify-center gap-4 p-8 animate-fade-in">
          <div className="relative">
            <div className="w-20 h-20 rounded-2xl bg-secondary/50 border border-border/50 flex items-center justify-center backdrop-blur-sm">
              <User className="h-10 w-10 text-muted-foreground" />
            </div>
            <div className="absolute -top-1 -right-1 w-7 h-7 rounded-lg bg-primary/10 border border-primary/30 flex items-center justify-center">
              <Plus className="h-4 w-4 text-primary" />
            </div>
          </div>
          <div className="text-center space-y-2 max-w-sm">
            <h3 className="text-lg font-semibold text-foreground">No contacts yet</h3>
            <p className="text-sm text-muted-foreground leading-relaxed">
              Start building your network by adding your first contact.
            </p>
          </div>
          <button
            onClick={() => setShowAddModal(true)}
            className="mt-2 px-5 py-2.5 text-sm font-medium rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 transition-all shadow-lg shadow-primary/20 flex items-center gap-2"
          >
            <Plus className="h-4 w-4" />
            Add First Contact
          </button>
        </div>
        {showAddModal && <AddContactModal onClose={() => setShowAddModal(false)} onCreate={c => setSelectedContact(c)} />}
      </>
    )
  }

  return (
    <>
      {showAddModal && (
        <AddContactModal
          onClose={() => setShowAddModal(false)}
          onCreate={c => setSelectedContact(c)}
        />
      )}
      {showImportModal && (
        <ImportCSVModal
          onClose={() => setShowImportModal(false)}
          onImported={() => { setShowImportModal(false); window.location.reload() }}
        />
      )}
      {logActivityContact && (
        <LogActivityModal
          contact={logActivityContact}
          onClose={() => setLogActivityContact(null)}
        />
      )}

      <div className="flex-1 flex overflow-hidden">
        <div className="flex-1 flex flex-col min-w-0">
          {/* Workspace Tabs */}
          <div className="px-6 py-3 border-b border-border/50 bg-card/30 flex items-center gap-2">
            {["all", "Real Estate", "Consulting", "Product", "GravitasIndex"].map(workspace => {
              const count = workspace === "all"
                ? contacts.length
                : contacts.filter(c => c.workspace === workspace).length
              return (
                <button
                  key={workspace}
                  onClick={() => setWorkspaceFilter(workspace)}
                  className={`px-4 py-2 text-[10px] font-semibold uppercase tracking-wider rounded-lg transition-all ${
                    workspaceFilter === workspace
                      ? "bg-primary/10 text-primary ring-1 ring-primary/30"
                      : "text-muted-foreground hover:text-foreground hover:bg-secondary/50"
                  }`}
                >
                  {workspace === "all" ? "All Workspaces" : workspace}
                  <span className="ml-2 px-1.5 py-0.5 rounded-md text-[9px] font-bold bg-current/5 ring-1 ring-current/20">{count}</span>
                </button>
              )
            })}
          </div>

          {/* Saved Views */}
          <div className="px-6 py-2.5 border-b border-border/30 bg-card/20">
            <SavedViewsRow
              views={savedViews}
              activeViewId={activeViewId}
              onSelect={handleSelectView}
              onDelete={handleDeleteView}
              onSave={handleSaveView}
              currentFilters={{ type: typeFilter, workspace: workspaceFilter, status: statusFilter }}
            />
          </div>

          {/* Toolbar */}
          <div className="px-6 py-3 border-b border-border/50 bg-card/30 space-y-2.5">
            <div className="flex items-center gap-2">
              {/* Search */}
              <div className="flex-1 relative min-w-0">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <input
                  type="text"
                  placeholder="Search contacts..."
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                  className="w-full pl-9 pr-4 py-2 text-sm rounded-lg bg-secondary/80 border border-border/50 text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary transition-all"
                />
              </div>
              {/* Status filter */}
              <select
                value={statusFilter}
                onChange={e => setStatusFilter(e.target.value)}
                className="shrink-0 px-3 py-2 text-sm rounded-lg bg-secondary/80 border border-border/50 text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary transition-all"
              >
                <option value="all">All Status</option>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
                <option value="closed">Closed</option>
              </select>
              {/* Type filter */}
              <select
                value={typeFilter}
                onChange={e => setTypeFilter(e.target.value)}
                className="shrink-0 px-3 py-2 text-sm rounded-lg bg-secondary/80 border border-border/50 text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary transition-all"
              >
                <option value="all">All Types</option>
                <option value="lead">Lead</option>
                <option value="client">Client</option>
                <option value="partner">Partner</option>
                <option value="vendor">Vendor</option>
                <option value="other">Other</option>
              </select>
              {/* CSV import */}
              <button
                onClick={() => setShowImportModal(true)}
                className="shrink-0 p-2 rounded-lg bg-secondary/80 border border-border/50 text-muted-foreground hover:text-foreground hover:bg-secondary transition-all"
                title="Import CSV"
              >
                <Upload className="h-4 w-4" />
              </button>
              {/* CSV export */}
              <button
                onClick={() => exportCSV(filtered)}
                className="shrink-0 p-2 rounded-lg bg-secondary/80 border border-border/50 text-muted-foreground hover:text-foreground hover:bg-secondary transition-all"
                title="Export CSV"
              >
                <Download className="h-4 w-4" />
              </button>
              {/* Add contact */}
              <button
                onClick={() => setShowAddModal(true)}
                className="shrink-0 px-3.5 py-2 text-sm font-medium rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 transition-all shadow-md shadow-primary/20 flex items-center gap-1.5"
              >
                <Plus className="h-4 w-4" />
                Add
              </button>
            </div>
            {overdueCount > 0 && (
              <div
                className="flex items-center gap-2 text-xs text-red-400 bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2 cursor-pointer hover:bg-red-500/15 transition-colors"
                onClick={() => { setStatusFilter("all"); setSearch("") }}
              >
                <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                <span><span className="font-semibold">{overdueCount}</span> contact{overdueCount !== 1 ? "s" : ""} with overdue next actions</span>
              </div>
            )}
          </div>

          {/* Table */}
          <div className="flex-1 overflow-y-auto">
            <table className="w-full">
              <thead className="sticky top-0 bg-card/50 backdrop-blur-sm z-10">
                <tr className="border-b border-border/50">
                  <th className="text-left text-[10px] font-semibold text-muted-foreground uppercase tracking-wider px-6 py-4">Name</th>
                  <th className="text-left text-[10px] font-semibold text-muted-foreground uppercase tracking-wider px-6 py-4">Workspace</th>
                  <th className="text-left text-[10px] font-semibold text-muted-foreground uppercase tracking-wider px-6 py-4">Type / Status</th>
                  <th className="text-left text-[10px] font-semibold text-muted-foreground uppercase tracking-wider px-6 py-4">Tags</th>
                  <th className="text-left text-[10px] font-semibold text-muted-foreground uppercase tracking-wider px-6 py-4">Next Action</th>
                  <th className="text-left text-[10px] font-semibold text-muted-foreground uppercase tracking-wider px-6 py-4">Gravitas</th>
                  <th className="w-10" />
                </tr>
              </thead>
              <tbody>
                {filtered.map(contact => {
                  const overdue = contact.nextActionDate && contact.nextActionDate < today
                  return (
                    <tr
                      key={contact.id}
                      onClick={() => setSelectedContact(contact)}
                      className={`border-b border-border/30 cursor-pointer transition-all duration-150 hover:bg-secondary/30 ${
                        displayedContact?.id === contact.id ? "bg-primary/5 ring-1 ring-inset ring-primary/20" : ""
                      } ${overdue ? "bg-red-500/5" : ""}`}
                    >
                      <td className="px-6 py-4">
                        <div>
                          <div className="flex items-center gap-2">
                            <CompanyLogo
                              domain={extractDomain(
                                typeof contact.metadata?.website === "string" && contact.metadata.website
                                  ? contact.metadata.website
                                  : contact.email
                              )}
                              fallback={contact.company || contact.name}
                              size={20}
                            />
                            <div className="flex items-center gap-1.5">
                              <span className="text-sm font-medium text-foreground">{contact.name}</span>
                              {overdue && <AlertCircle className="h-3.5 w-3.5 text-red-400 shrink-0" />}
                            </div>
                          </div>
                          <div className="text-xs text-muted-foreground mt-0.5">{contact.email}</div>
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <span className="text-xs text-muted-foreground">{contact.workspace}</span>
                      </td>
                      <td className="px-6 py-4">
                        <div className="space-y-1">
                          <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-semibold uppercase tracking-wider bg-primary/10 text-primary ring-1 ring-primary/20">
                            {contact.contactType}
                          </span>
                          <br />
                          <span className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-semibold uppercase tracking-wider ${
                            contact.status === "active" ? "bg-emerald-500/15 text-emerald-400 ring-1 ring-emerald-500/30" :
                            "bg-secondary text-muted-foreground ring-1 ring-border"
                          }`}>
                            {contact.status}
                          </span>
                          {contact.metadata?.communication_status != null && (
                            <>
                              <br />
                              <CommBadge status={String(contact.metadata.communication_status)} />
                            </>
                          )}
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex gap-1.5 flex-wrap">
                          {contact.tags.slice(0, 2).map(tag => (
                            <span key={tag} className="px-2 py-1 rounded-md text-[10px] bg-secondary/80 border border-border/50 text-foreground/90">{tag}</span>
                          ))}
                          {contact.tags.length > 2 && <span className="text-[10px] text-muted-foreground font-medium">+{contact.tags.length - 2}</span>}
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <div>
                          <div className={`text-xs font-medium ${overdue ? "text-red-400" : "text-foreground/80"} truncate max-w-[160px]`}>
                            {contact.nextAction || "—"}
                          </div>
                          {contact.nextActionDate && (
                            <div className={`text-[10px] mt-0.5 ${overdue ? "text-red-400" : "text-muted-foreground"}`}>
                              {contact.nextActionDate}
                            </div>
                          )}
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        {contact.gravitasScore ? (
                          <span className={`inline-flex items-center px-2.5 py-1 rounded-md text-[10px] font-semibold uppercase tracking-wider ${GRAVITAS_BADGE[contact.gravitasScore]}`}>
                            {contact.gravitasScore}
                          </span>
                        ) : (
                          <span className="text-xs text-muted-foreground/40">—</span>
                        )}
                      </td>
                      <td className="px-6 py-4">
                        <ChevronRight className="h-4 w-4 text-muted-foreground" />
                      </td>
                    </tr>
                  )
                })}
                {filtered.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-6 py-12 text-center text-sm text-muted-foreground">
                      No contacts match your filters
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
            {hasMore && (
              <div className="flex justify-center py-4 border-t border-border/30">
                <button
                  onClick={loadMore}
                  className="px-4 py-2 text-xs font-medium rounded-lg bg-secondary/80 border border-border/50 text-muted-foreground hover:text-foreground hover:bg-secondary transition-all"
                >
                  Load more contacts
                </button>
              </div>
            )}
          </div>
        </div>

        {displayedContact && (
          <ContactDetail
            contact={displayedContact}
            onClose={() => setSelectedContact(null)}
            onDelete={deleteContact}
            onLogActivity={c => setLogActivityContact(c)}
          />
        )}
      </div>
    </>
  )
}
