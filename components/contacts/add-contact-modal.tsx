"use client"

import { useId, useState } from "react"
import { useCRM, type Contact } from "@/lib/crm-context"
import { X, ChevronDown } from "lucide-react"

const INPUT_CLS =
  "w-full px-3 py-2 text-sm rounded-lg bg-secondary/50 border border-border text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary transition-all"

function Field({ label, hint, className, children }: {
  label: string
  hint?: string
  className?: string
  children: (id: string) => React.ReactNode
}) {
  const id = useId()
  return (
    <div className={className}>
      <label htmlFor={id} className="block text-xs font-medium text-muted-foreground mb-1.5">
        {label}
        {hint && <span className="font-normal"> {hint}</span>}
      </label>
      {children(id)}
    </div>
  )
}

export function AddContactModal({ onClose, onCreate }: {
  onClose: () => void
  onCreate: (contact: Contact) => void
}) {
  const { createContact } = useCRM()
  const [saving, setSaving] = useState(false)
  const [showMore, setShowMore] = useState(false)
  const [form, setForm] = useState({
    name: "", email: "", phone: "", company: "", title: "",
    workspace: "Real Estate" as Contact["workspace"],
    contactType: "lead" as Contact["contactType"],
    status: "active" as Contact["status"],
    source: "manual" as Contact["source"],
    nextAction: "", nextActionDate: "", tags: "", notes: "",
  })
  const [error, setError] = useState<string | null>(null)

  const canSubmit = !!form.name.trim() && !!form.email.trim() && !saving

  const submit = async () => {
    if (!canSubmit) return
    setSaving(true)
    setError(null)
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
      notes: form.notes.trim(),
    })
    setSaving(false)
    if (result) { onCreate(result); onClose() }
    else setError("Failed to save contact. Check required fields and try again.")
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-background/80 backdrop-blur-sm animate-fade-in">
      <form
        onSubmit={e => { e.preventDefault(); submit() }}
        className="w-full max-w-md rounded-2xl bg-card border border-border shadow-2xl max-h-[90vh] flex flex-col"
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-border/50 shrink-0">
          <h2 className="text-base font-semibold text-foreground">Add Contact</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="text-muted-foreground hover:text-foreground p-1 rounded-lg hover:bg-secondary/50 transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="p-6 space-y-4 overflow-y-auto">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="Name *" className="sm:col-span-2">
              {id => (
                <input
                  id={id}
                  autoFocus
                  autoComplete="off"
                  value={form.name}
                  onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                  placeholder="Full name"
                  className={INPUT_CLS}
                />
              )}
            </Field>
            <Field label="Email *" className="sm:col-span-2">
              {id => (
                <input
                  id={id}
                  type="email"
                  inputMode="email"
                  autoComplete="off"
                  value={form.email}
                  onChange={e => setForm(f => ({ ...f, email: e.target.value }))}
                  placeholder="email@example.com"
                  className={INPUT_CLS}
                />
              )}
            </Field>
            <Field label="Phone">
              {id => (
                <input
                  id={id}
                  type="tel"
                  inputMode="tel"
                  autoComplete="off"
                  value={form.phone}
                  onChange={e => setForm(f => ({ ...f, phone: e.target.value }))}
                  placeholder="555-555-5555"
                  className={INPUT_CLS}
                />
              )}
            </Field>
            <Field label="Company">
              {id => (
                <input
                  id={id}
                  autoComplete="off"
                  value={form.company}
                  onChange={e => setForm(f => ({ ...f, company: e.target.value }))}
                  placeholder="Company name"
                  className={INPUT_CLS}
                />
              )}
            </Field>
          </div>

          <button
            type="button"
            onClick={() => setShowMore(v => !v)}
            aria-expanded={showMore}
            className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
          >
            <ChevronDown className={`h-3.5 w-3.5 transition-transform ${showMore ? "rotate-180" : ""}`} />
            {showMore ? "Fewer details" : "More details"}
          </button>

          {showMore && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label="Title" className="sm:col-span-2">
                {id => (
                  <input
                    id={id}
                    autoComplete="off"
                    value={form.title}
                    onChange={e => setForm(f => ({ ...f, title: e.target.value }))}
                    placeholder="Job title"
                    className={INPUT_CLS}
                  />
                )}
              </Field>
              <Field label="Workspace">
                {id => (
                  <select
                    id={id}
                    value={form.workspace}
                    onChange={e => setForm(f => ({ ...f, workspace: e.target.value as Contact["workspace"] }))}
                    className={INPUT_CLS}
                  >
                    <option value="Real Estate">Real Estate</option>
                    <option value="Consulting">Consulting</option>
                    <option value="Product">Product</option>
                    <option value="GravitasIndex">GravitasIndex</option>
                  </select>
                )}
              </Field>
              <Field label="Type">
                {id => (
                  <select
                    id={id}
                    value={form.contactType}
                    onChange={e => setForm(f => ({ ...f, contactType: e.target.value as Contact["contactType"] }))}
                    className={INPUT_CLS}
                  >
                    <option value="lead">Lead</option>
                    <option value="client">Client</option>
                    <option value="partner">Partner</option>
                    <option value="vendor">Vendor</option>
                    <option value="other">Other</option>
                  </select>
                )}
              </Field>
              <Field label="Status">
                {id => (
                  <select
                    id={id}
                    value={form.status}
                    onChange={e => setForm(f => ({ ...f, status: e.target.value as Contact["status"] }))}
                    className={INPUT_CLS}
                  >
                    <option value="active">Active</option>
                    <option value="inactive">Inactive</option>
                    <option value="closed">Closed</option>
                  </select>
                )}
              </Field>
              <Field label="Source">
                {id => (
                  <select
                    id={id}
                    value={form.source}
                    onChange={e => setForm(f => ({ ...f, source: e.target.value as Contact["source"] }))}
                    className={INPUT_CLS}
                  >
                    <option value="manual">Manual</option>
                    <option value="website">Website</option>
                    <option value="valuation">Valuation</option>
                    <option value="fin_ai">Fin AI</option>
                    <option value="referral">Referral</option>
                    <option value="other">Other</option>
                  </select>
                )}
              </Field>
              <Field label="Next Action Date">
                {id => (
                  <input
                    id={id}
                    type="date"
                    value={form.nextActionDate}
                    onChange={e => setForm(f => ({ ...f, nextActionDate: e.target.value }))}
                    className={INPUT_CLS}
                  />
                )}
              </Field>
              <Field label="Next Action" className="sm:col-span-2">
                {id => (
                  <input
                    id={id}
                    value={form.nextAction}
                    onChange={e => setForm(f => ({ ...f, nextAction: e.target.value }))}
                    placeholder="e.g. Schedule showing"
                    className={INPUT_CLS}
                  />
                )}
              </Field>
              <Field label="Tags" hint="(comma-separated)" className="sm:col-span-2">
                {id => (
                  <input
                    id={id}
                    value={form.tags}
                    onChange={e => setForm(f => ({ ...f, tags: e.target.value }))}
                    placeholder="investor, warm, referral"
                    className={INPUT_CLS}
                  />
                )}
              </Field>
              <Field label="Notes" className="sm:col-span-2">
                {id => (
                  <textarea
                    id={id}
                    value={form.notes}
                    onChange={e => setForm(f => ({ ...f, notes: e.target.value }))}
                    placeholder="Scoring breakdown, gap notes, context…"
                    rows={4}
                    className={`${INPUT_CLS} resize-y min-h-[96px]`}
                  />
                )}
              </Field>
            </div>
          )}
          {error && (
            <p className="text-sm text-red-400 bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2">{error}</p>
          )}
        </div>
        <div className="flex items-center justify-end gap-2 px-6 py-4 border-t border-border/50 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary/50 transition-colors"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={!canSubmit}
            className="px-4 py-2 text-sm font-medium rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 transition-all shadow-sm disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {saving ? "Saving..." : "Add Contact"}
          </button>
        </div>
      </form>
    </div>
  )
}
