"use client"

import { useState } from "react"
import { useCRM, type PipelineItem, type Workspace } from "@/lib/crm-context"
import { Kanban, Calendar, DollarSign, Plus, X, ChevronDown, Star, Building2, FileText } from "lucide-react"

const STAGE_LABELS: Record<string, string> = {
  lead:         "Lead",
  qualified:    "Qualified",
  proposal:     "Proposal",
  negotiation:  "Negotiation",
  closed:       "Closed",
}

const STAGE_COLORS: Record<string, string> = {
  lead:        "bg-blue-500/15 text-blue-400 ring-1 ring-blue-500/30",
  qualified:   "bg-violet-500/15 text-violet-400 ring-1 ring-violet-500/30",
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

function GenerateProposalModal({ item, onClose }: { item: PipelineItem; onClose: () => void }) {
  const { contacts, movePipelineItem, logActivity } = useCRM()
  const contact = contacts.find(c => c.id === item.contactId)
  const [companyUrl, setCompanyUrl] = useState(contact?.metadata?.website as string || '')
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
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-background/80 backdrop-blur-sm animate-fade-in" onClick={onClose}>
      <div className="w-full max-w-lg rounded-2xl bg-card border border-border shadow-2xl" onClick={e => e.stopPropagation()}>
        <div className="p-5 border-b border-border/50">
          <div className="flex items-center gap-2 mb-1">
            <FileText className="h-4 w-4 text-primary" />
            <h3 className="text-sm font-semibold">Generate Proposal</h3>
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
              className="px-4 py-2 text-sm rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 transition-all shadow-lg shadow-primary/20 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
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

function PipelineCard({ item }: { item: PipelineItem }) {
  const { movePipelineItem, removePipelineItem } = useCRM()
  const [showMove, setShowMove] = useState(false)
  const [removing, setRemoving] = useState(false)
  const [showProposalModal, setShowProposalModal] = useState(false)

  const stages = Object.keys(STAGE_LABELS)

  const handleMove = async (stage: string) => {
    setShowMove(false)
    await movePipelineItem(item.id, stage)
  }

  const handleRemove = async () => {
    setRemoving(true)
    await removePipelineItem(item.id)
  }

  return (
    <div className="group relative p-4 rounded-xl bg-card/50 backdrop-blur-sm border border-border/50 hover:border-primary/30 hover:bg-card/70 transition-all hover:shadow-lg hover:shadow-primary/5">
      <div className="flex items-start justify-between mb-3">
        <div className="flex-1 min-w-0 pr-2">
          <p className="text-sm font-semibold text-foreground">{item.contactName}</p>
          {item.dealName && (
            <p className="text-xs text-muted-foreground truncate">{item.dealName}</p>
          )}
        </div>
        <div className="flex items-center gap-1 shrink-0">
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
                <div className="absolute right-0 top-full mt-1 w-44 rounded-xl border border-border bg-popover/95 backdrop-blur-sm shadow-2xl z-50 overflow-hidden">
                  <div className="p-1">
                    {stages.filter(s => s !== item.stage).map(s => (
                      <button
                        key={s}
                        onClick={() => handleMove(s)}
                        className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm text-muted-foreground hover:bg-secondary/50 hover:text-foreground transition-colors"
                      >
                        <span className={`w-2 h-2 rounded-full ${
                          s === "lead"        ? "bg-blue-400" :
                          s === "qualified"   ? "bg-violet-400" :
                          s === "proposal"    ? "bg-amber-400" :
                          s === "negotiation" ? "bg-orange-400" :
                          s === "closed"      ? "bg-emerald-400" : "bg-muted-foreground"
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
            onClick={() => setShowProposalModal(true)}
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

        {item.nextAction && (
          <p className="text-xs text-muted-foreground leading-relaxed line-clamp-2 bg-secondary/50 rounded-lg px-2.5 py-2 border border-border/50">
            {item.nextAction}
          </p>
        )}

        {item.gravitasScore && (
          <div className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-md text-[10px] font-semibold uppercase tracking-wider ${GRAVITAS_BADGE[item.gravitasScore]}`}>
            <Star className="h-3 w-3" />
            {item.gravitasScore}
          </div>
        )}
      </div>

      {showProposalModal && (
        <GenerateProposalModal item={item} onClose={() => setShowProposalModal(false)} />
      )}
    </div>
  )
}

function PipelineBoard({ pipeline, workspace }: {
  pipeline: PipelineItem[]
  workspace: Workspace
}) {
  const { setActivePage } = useCRM()
  const stages = Object.keys(STAGE_LABELS)
  const workspacePipeline = pipeline.filter(p => p.workspace === workspace)

  if (workspacePipeline.length === 0) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center gap-4 p-8 animate-fade-in">
        <div className="relative">
          <div className="w-20 h-20 rounded-2xl bg-secondary/50 border border-border/50 flex items-center justify-center backdrop-blur-sm">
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
            Open a contact and click "Add to Pipeline" to track them here.
          </p>
        </div>
        <button
          onClick={() => setActivePage("contacts")}
          className="mt-2 px-5 py-2.5 text-sm font-medium rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 transition-all shadow-lg shadow-primary/20 flex items-center gap-2"
        >
          Go to Contacts
        </button>
      </div>
    )
  }

  return (
    <div className="flex-1 overflow-x-auto overflow-y-hidden">
      <div className="flex gap-4 p-6 min-w-max h-full">
        {stages.map(stage => {
          const stageItems = workspacePipeline.filter(p => p.stage === stage)
          return (
            <div key={stage} className="w-72 shrink-0 flex flex-col">
              <div className="flex items-center justify-between mb-4 px-1">
                <span className={`px-3 py-1.5 rounded-lg text-[10px] font-semibold uppercase tracking-wider ${STAGE_COLORS[stage] ?? 'bg-secondary text-muted-foreground'}`}>
                  {STAGE_LABELS[stage]}
                </span>
                <span className="px-2 py-1 rounded-md text-xs font-semibold bg-secondary/80 text-muted-foreground ring-1 ring-border">
                  {stageItems.length}
                </span>
              </div>

              <div className="flex-1 space-y-3 overflow-y-auto pr-1">
                {stageItems.map(item => (
                  <PipelineCard key={item.id} item={item} />
                ))}

                {stageItems.length === 0 && (
                  <div className="p-8 rounded-xl border-2 border-dashed border-border/50 text-center bg-secondary/20">
                    <p className="text-xs text-muted-foreground">Empty</p>
                  </div>
                )}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

export function PipelineView() {
  const { pipeline } = useCRM()
  const [activeWorkspace, setActiveWorkspace] = useState<Workspace>('Real Estate')

  const workspaces: Workspace[] = ['Real Estate', 'Consulting', 'Product', 'GravitasIndex']

  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      <div className="px-6 py-3 border-b border-border/50 bg-card/30 flex items-center gap-2">
        {workspaces.map(workspace => {
          const count = pipeline.filter(p => p.workspace === workspace).length
          return (
            <button
              key={workspace}
              onClick={() => setActiveWorkspace(workspace)}
              className={`px-4 py-2 text-[10px] font-semibold uppercase tracking-wider rounded-lg transition-all ${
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
      </div>

      <PipelineBoard pipeline={pipeline} workspace={activeWorkspace} />
    </div>
  )
}
