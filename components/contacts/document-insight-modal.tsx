"use client"

import { useState } from "react"
import { type DocumentInsight } from "@/lib/document-extractor"
import { toast } from "sonner"

export function DocumentInsightModal({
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
