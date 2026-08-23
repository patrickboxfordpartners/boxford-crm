"use client"

import { useState } from "react"
import { useSearchParams } from "next/navigation"
import { toast } from "sonner"

interface PricingTier {
  name: string
  price: string
  timeline: string
  description: string
  deliverables: string[]
  highlighted?: boolean
}

interface ProposalData {
  companyName: string
  contactName: string
  contactEmail: string
  date: string
  coverTitle?: string
  coverSubtitle?: string
  coverStats?: { label: string; value: string }[]
  executiveTitle?: string
  executiveSummary: string
  currentState: {
    overview: string
    strengths: string[]
    issues: string[]
  }
  siteAudit?: {
    pages: {
      title: string
      findings: { observation: string; impact: string }[]
    }[]
  } | null
  platformAnalysis?: {
    title: string
    body: string
    recommendation?: string
  } | null
  proposedSolution: {
    overview: string
    phases: {
      name: string
      description: string
      deliverables: string[]
      timeline: string
    }[]
  }
  pricing: PricingTier[]
  whyBoxford: string[]
  nextSteps: string[]
}

function PricingCard({ tier, proposalId, tierIndex }: { tier: PricingTier; proposalId: string; tierIndex: number }) {
  const [loading, setLoading] = useState(false)

  async function handleDeposit() {
    setLoading(true)
    try {
      const res = await fetch('/api/proposals/deposit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ proposalId, tierIndex }),
      })
      const data = await res.json()
      if (data.url) {
        window.location.href = data.url
      } else {
        toast.error(data.error || 'Failed to create checkout')
        setLoading(false)
      }
    } catch {
      toast.error('Network error. Please try again.')
      setLoading(false)
    }
  }

  return (
    <div className={`relative p-[18px] rounded-xl flex flex-col ${
      tier.highlighted
        ? 'bg-emerald-600 border-2 border-emerald-700'
        : 'bg-white border border-gray-200'
    }`}>
      {tier.highlighted && (
        <div className="absolute -top-[9px] left-1/2 -translate-x-1/2 px-2.5 py-0.5 bg-white rounded-full text-[9px] font-bold text-emerald-700 whitespace-nowrap">
          RECOMMENDED
        </div>
      )}
      <h4 className={`text-[13px] font-bold mb-1 ${tier.highlighted ? 'text-white' : 'text-gray-900'}`}>{tier.name}</h4>
      <p className={`text-[20px] font-extrabold mb-0.5 ${tier.highlighted ? 'text-white' : 'text-emerald-600'}`}>{tier.price}</p>
      <p className={`text-[11px] mb-2 ${tier.highlighted ? 'text-emerald-100' : 'text-gray-400'}`}>{tier.timeline}</p>
      <p className={`text-[11px] leading-relaxed mb-3 ${tier.highlighted ? 'text-emerald-50' : 'text-gray-500'}`}>{tier.description}</p>
      <ul className="space-y-1 mb-4">
        {tier.deliverables.map((d, i) => (
          <li key={i} className="flex items-start gap-1.5 text-[11px]">
            <span className={`flex-shrink-0 mt-px ${tier.highlighted ? 'text-emerald-200' : 'text-emerald-600'}`}>&#10003;</span>
            <span className={tier.highlighted ? 'text-white' : 'text-gray-700'}>{d}</span>
          </li>
        ))}
      </ul>
      <button
        onClick={handleDeposit}
        disabled={loading}
        className={`no-print mt-auto w-full py-2 rounded-lg text-[12px] font-semibold transition-colors disabled:opacity-50 ${
          tier.highlighted
            ? 'bg-white text-emerald-700 hover:bg-emerald-50'
            : 'bg-emerald-600 text-white hover:bg-emerald-700'
        }`}
      >
        {loading ? 'Redirecting...' : 'Put Down 50% Deposit'}
      </button>
    </div>
  )
}

function parsePriceCents(priceStr: string | null | undefined): number {
  if (!priceStr) return 0
  const m = priceStr.match(/\$([0-9,]+)/)
  if (!m) return 0
  return parseInt(m[1].replace(/,/g, ''), 10) * 100
}

export function ProposalDocument({ proposal, analysis, status, proposalId, contactEmail, depositAmountCents, selectedTierName, selectedTierPrice, isOwner }: {
  proposal: ProposalData
  analysis: Record<string, unknown> | null
  status: string
  proposalId: string
  contactEmail?: string | null
  depositAmountCents?: number | null
  selectedTierName?: string | null
  selectedTierPrice?: string | null
  isOwner: boolean
}) {
  const searchParams = useSearchParams()
  const depositStatus = searchParams.get('deposit')
  const scores = (analysis as { scores?: { overall?: number; seo?: number; performance?: number; mobile?: number; security?: number; content?: number } })?.scores
  const lighthouseScores = (analysis as { lighthouseScores?: { performance?: number; accessibility?: number; seo?: number; bestPractices?: number } })?.lighthouseScores
  const [emailSending, setEmailSending] = useState(false)
  const [contractSending, setContractSending] = useState(false)
  const [finalLoading, setFinalLoading] = useState(false)
  const [showEdit, setShowEdit] = useState(false)
  const [editSaving, setEditSaving] = useState(false)
  const [editSummary, setEditSummary] = useState(proposal.executiveSummary)
  const [editPricing, setEditPricing] = useState(
    proposal.pricing.map(t => ({ name: t.name, price: t.price, description: t.description, highlighted: !!t.highlighted }))
  )
  const [editPhases, setEditPhases] = useState((proposal.proposedSolution?.phases ?? []).map(p => ({
    name: p.name,
    description: p.description,
    timeline: p.timeline,
    deliverables: p.deliverables.join('\n'),
  })))
  const [editWhyBoxford, setEditWhyBoxford] = useState((proposal.whyBoxford ?? []).join('\n'))
  const [editNextSteps, setEditNextSteps] = useState((proposal.nextSteps ?? []).join('\n'))
  const [showRetainer, setShowRetainer] = useState(false)
  const [retainerAmount, setRetainerAmount] = useState('')
  const [retainerLoading, setRetainerLoading] = useState(false)
  const finalStatus = searchParams.get('final')
  const retainerStatus = searchParams.get('retainer')

  const totalCents = parsePriceCents(selectedTierPrice)
  const balanceCents = Math.max(0, totalCents - (depositAmountCents ?? 0))

  async function handleSaveEdit() {
    setEditSaving(true)
    try {
      const updatedProposalData = {
        ...proposal,
        executiveSummary: editSummary,
        proposedSolution: {
          ...proposal.proposedSolution,
          phases: editPhases.map((p, idx) => ({
            ...proposal.proposedSolution.phases[idx] ?? {},
            name: p.name,
            description: p.description,
            timeline: p.timeline,
            deliverables: p.deliverables.split('\n').map(d => d.trim()).filter(Boolean),
          })),
        },
        pricing: proposal.pricing.map((t, i) => ({
          ...t,
          name: editPricing[i]?.name ?? t.name,
          price: editPricing[i]?.price ?? t.price,
          description: editPricing[i]?.description ?? t.description,
          highlighted: editPricing[i]?.highlighted ?? t.highlighted,
        })),
        whyBoxford: editWhyBoxford.split('\n').map(s => s.trim()).filter(Boolean),
        nextSteps: editNextSteps.split('\n').map(s => s.trim()).filter(Boolean),
      }
      await fetch(`/api/proposals?id=${proposalId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ proposal_data: updatedProposalData }),
      })
      setShowEdit(false)
      window.location.reload()
    } catch {
      toast.error('Failed to save. Please try again.')
    } finally {
      setEditSaving(false)
    }
  }

  async function handleRetainer() {
    if (!retainerAmount || isNaN(parseFloat(retainerAmount))) {
      toast.error('Enter a valid monthly amount.')
      return
    }
    setRetainerLoading(true)
    try {
      const res = await fetch('/api/proposals/retainer', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ proposalId, monthlyAmount: retainerAmount }),
      })
      const data = await res.json()
      if (data.url) {
        window.location.href = data.url
      } else {
        toast.error(data.error || 'Failed to create retainer')
        setRetainerLoading(false)
      }
    } catch {
      toast.error('Network error. Please try again.')
      setRetainerLoading(false)
    }
  }

  async function handleFinalPayment() {
    setFinalLoading(true)
    try {
      const res = await fetch('/api/proposals/final-payment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ proposalId }),
      })
      const data = await res.json()
      if (data.url) {
        window.location.href = data.url
      } else {
        toast.error(data.error || 'Failed to create final payment checkout')
        setFinalLoading(false)
      }
    } catch {
      toast.error('Network error. Please try again.')
      setFinalLoading(false)
    }
  }

  async function handleEmailClient() {
    if (!contactEmail) {
      toast.error('No email address on file for this contact.')
      return
    }
    if (!confirm(`Send proposal link to ${contactEmail}?`)) return
    setEmailSending(true)
    try {
      const res = await fetch('/api/proposals/email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ proposalId }),
      })
      const data = await res.json()
      if (data.success) {
        toast.success(`Sent to ${contactEmail}`)
        window.location.reload()
      } else {
        toast.error(data.error || 'Failed to send email')
      }
    } catch {
      toast.error('Network error. Please try again.')
    } finally {
      setEmailSending(false)
    }
  }

  async function handleSendContract() {
    if (!confirm('Send contract for e-signature?')) return
    setContractSending(true)
    try {
      const res = await fetch(`/api/proposals/${proposalId}/contract`, {
        method: 'POST',
      })
      const data = await res.json()
      if (data.success) {
        toast.success('Contract sent for e-signature.')
        window.location.reload()
      } else {
        toast.error(data.error || 'Failed to send contract')
      }
    } catch {
      toast.error('Network error. Please try again.')
    } finally {
      setContractSending(false)
    }
  }

  return (
    <div className="light min-h-screen bg-[#1a1a2e] text-gray-900" style={{ colorScheme: 'light' }}>
      {/* Action bar (no-print, owner only) */}
      {isOwner && (
        <div className="no-print sticky top-0 z-50 bg-white/90 backdrop-blur-sm border-b border-gray-200 px-6 py-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <a href="/" className="text-sm text-gray-500 hover:text-gray-900 transition-colors">
              &larr; Back to CRM
            </a>
            <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${
              status === 'draft' ? 'bg-gray-100 text-gray-600' :
              status === 'sent' ? 'bg-blue-100 text-blue-700' :
              status === 'accepted' ? 'bg-green-100 text-green-700' :
              status === 'declined' ? 'bg-red-100 text-red-700' :
              'bg-gray-100 text-gray-600'
            }`}>
              {status}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowEdit(true)}
              className="px-3 py-1.5 text-sm rounded-lg border border-gray-200 hover:bg-gray-50 transition-colors"
            >
              Edit
            </button>
            <button
              onClick={() => {
                navigator.clipboard.writeText(window.location.href)
                toast.success('Link copied!')
              }}
              className="px-3 py-1.5 text-sm rounded-lg border border-gray-200 hover:bg-gray-50 transition-colors"
            >
              Copy Link
            </button>
            <button
              onClick={handleEmailClient}
              disabled={emailSending || !contactEmail}
              className="px-3 py-1.5 text-sm rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 transition-colors disabled:opacity-50"
              title={contactEmail ? `Send to ${contactEmail}` : 'No email on file'}
            >
              {emailSending ? 'Sending...' : 'Email to Client'}
            </button>
            {status === 'accepted' && (
              <button
                onClick={handleSendContract}
                disabled={contractSending || !contactEmail}
                className="px-3 py-1.5 text-sm rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 transition-colors disabled:opacity-50"
                title={contactEmail ? 'Send contract for e-signature' : 'No email on file'}
              >
                {contractSending ? 'Sending...' : 'Send Contract'}
              </button>
            )}
            {status === 'accepted' && depositAmountCents != null && (
              <button
                onClick={handleFinalPayment}
                disabled={finalLoading}
                className="px-3 py-1.5 text-sm rounded-lg bg-green-600 text-white hover:bg-green-700 transition-colors disabled:opacity-50"
                title={`Request final payment — $${(balanceCents / 100).toLocaleString()} remaining${selectedTierName ? ` for ${selectedTierName}` : ''}`}
              >
                {finalLoading ? 'Redirecting...' : `Request Final Payment ($${(balanceCents / 100).toLocaleString()})`}
              </button>
            )}
            {status === 'accepted' && (
              <button
                onClick={() => setShowRetainer(true)}
                className="px-3 py-1.5 text-sm rounded-lg border border-gray-200 hover:bg-gray-50 transition-colors"
              >
                Set Up Retainer
              </button>
            )}
            <button
              onClick={async () => {
                await fetch(`/api/proposals?id=${proposalId}`, {
                  method: 'PATCH',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ status: 'sent' }),
                })
                window.location.reload()
              }}
              className="px-3 py-1.5 text-sm rounded-lg border border-gray-200 hover:bg-gray-50 transition-colors"
            >
              Mark as Sent
            </button>
            <button
              onClick={async () => {
                const res = await fetch(`/api/proposals/${proposalId}/pdf`)
                if (!res.ok) { toast.error('PDF generation failed'); return }
                const blob = await res.blob()
                const url = URL.createObjectURL(blob)
                const a = document.createElement('a')
                a.href = url
                a.download = `Boxford-Proposal-${proposal.companyName.replace(/[^a-zA-Z0-9]/g, '-')}.pdf`
                a.click()
                URL.revokeObjectURL(url)
              }}
              className="px-3 py-1.5 text-sm rounded-lg bg-gray-900 text-white hover:bg-gray-800 transition-colors"
            >
              Download PDF
            </button>
            <button
              onClick={() => window.print()}
              className="px-3 py-1.5 text-sm rounded-lg border border-gray-200 hover:bg-gray-50 transition-colors"
            >
              Print
            </button>
          </div>
        </div>
      )}

      {/* Deposit status banner */}
      {depositStatus === 'success' && (
        <div className="no-print bg-green-50  border-b border-green-200  px-6 py-5 text-center">
          <p className="text-sm font-semibold text-green-700  mb-3">Deposit received — thank you! Book your kickoff call to get started immediately.</p>
          <a
            href="https://cal.com/boxfordpartners"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 rounded-full bg-green-600 px-5 py-2 text-sm font-semibold text-white hover:bg-green-700 transition-colors"
          >
            Book Kickoff Call →
          </a>
        </div>
      )}
      {depositStatus === 'cancelled' && (
        <div className="no-print bg-amber-50  border-b border-amber-200  px-6 py-4 text-center">
          <p className="text-sm text-amber-700 ">Deposit checkout was cancelled. You can try again anytime from the pricing section below.</p>
        </div>
      )}
      {finalStatus === 'success' && (
        <div className="no-print bg-green-50  border-b border-green-200  px-6 py-4 text-center">
          <p className="text-sm font-semibold text-green-700 ">Final payment received — thank you! The engagement is fully paid. We&apos;ll be in touch shortly to wrap up.</p>
        </div>
      )}
      {finalStatus === 'cancelled' && (
        <div className="no-print bg-amber-50  border-b border-amber-200  px-6 py-4 text-center">
          <p className="text-sm text-amber-700 ">Final payment checkout was cancelled. Use the button above when you&apos;re ready.</p>
        </div>
      )}
      {retainerStatus === 'success' && (
        <div className="no-print bg-green-50  border-b border-green-200  px-6 py-4 text-center">
          <p className="text-sm font-semibold text-green-700 ">Retainer activated — monthly billing is live.</p>
        </div>
      )}

      {/* Proposal content — document-style layout matching PDF formality */}
      <div className="proposal-document">

        {/* ═══ COVER PAGE ═══ */}
        <div className="proposal-page proposal-cover">
          <div>
            <img src="/logo-light.svg" alt="Boxford Partners" className="h-8 mb-20" onError={(e) => { (e.target as HTMLImageElement).src = '/logo-dark.svg' }} />
            <p className="proposal-label">Website Proposal</p>
            <h1 className="proposal-cover-title">
              {proposal.coverTitle || `A Digital Presence Built for ${proposal.companyName}`}
            </h1>
            <p className="proposal-cover-subtitle">
              {proposal.coverSubtitle || proposal.executiveSummary?.split('.').slice(0, 2).join('.') + '.'}
            </p>
            <div className="proposal-cover-rule" />

            {/* Cover Stats — max 4 */}
            {(proposal.coverStats && proposal.coverStats.length > 0) || (scores?.overall != null) ? (
              <div className="proposal-stats-row">
                {proposal.coverStats?.slice(0, 4).map((stat, i) => (
                  <div key={i} className="proposal-stat-cell">
                    <div className="proposal-stat-value">{stat.value}</div>
                    <div className="proposal-stat-label">{stat.label}</div>
                  </div>
                ))}
                {!proposal.coverStats?.length && scores?.overall != null && (
                  <>
                    <div className="proposal-stat-cell">
                      <div className="proposal-stat-value">{scores.overall}/100</div>
                      <div className="proposal-stat-label">Site Health</div>
                    </div>
                    {lighthouseScores?.performance != null && (
                      <div className="proposal-stat-cell">
                        <div className="proposal-stat-value">{lighthouseScores.performance}</div>
                        <div className="proposal-stat-label">Performance</div>
                      </div>
                    )}
                    {lighthouseScores?.seo != null && (
                      <div className="proposal-stat-cell">
                        <div className="proposal-stat-value">{lighthouseScores.seo}</div>
                        <div className="proposal-stat-label">SEO Score</div>
                      </div>
                    )}
                  </>
                )}
              </div>
            ) : null}
          </div>

          {/* Cover meta */}
          <div className="proposal-cover-meta">
            <div>
              <p className="proposal-meta-label">Prepared For</p>
              <p className="proposal-meta-value">{proposal.companyName}</p>
            </div>
            <div>
              <p className="proposal-meta-label">Prepared By</p>
              <p className="proposal-meta-value">Boxford Partners</p>
            </div>
            <div>
              <p className="proposal-meta-label">Date</p>
              <p className="proposal-meta-value">{proposal.date} &middot; Valid 30 Days</p>
            </div>
          </div>
        </div>

        {/* ═══ EXECUTIVE SUMMARY ═══ */}
        <div className="proposal-page proposal-interior">
          <div className="proposal-page-header">
            <span>Boxford Partners</span>
            <span>Website Proposal &mdash; {proposal.companyName}</span>
          </div>
          <p className="proposal-label">Executive Summary</p>
          <h2 className="proposal-heading">
            {proposal.executiveTitle || 'The Gap Between Your Work and Your Website'}
          </h2>
          <div className="proposal-summary-block">
            <div className="proposal-body whitespace-pre-line">
              {proposal.executiveSummary}
            </div>
          </div>

          {proposal.currentState?.issues?.length > 0 && (
            <>
              <p className="proposal-label mt-10">Current State &mdash; Site Audit</p>
              <h2 className="proposal-heading">What We Found</h2>
              <div className="space-y-3 mt-4">
                {proposal.currentState.issues.slice(0, 6).map((issue, i) => (
                  <div key={i} className="proposal-finding-item">
                    <span className="proposal-finding-bullet" />
                    <p className="text-[13px] text-gray-700 leading-relaxed">{issue}</p>
                  </div>
                ))}
              </div>
            </>
          )}
          <div className="proposal-page-footer">
            <span>Boxford Partners</span>
            <span>{proposal.companyName} &middot; Confidential</span>
          </div>
        </div>

        {/* ═══ SITE AUDIT ═══ */}
        {proposal.siteAudit && proposal.siteAudit.pages && proposal.siteAudit.pages.length > 0 && (
          <>
            {proposal.siteAudit.pages.map((page, pi) => (
              <div key={pi} className="proposal-page proposal-interior">
                <div className="proposal-page-header">
                  <span>Boxford Partners</span>
                  <span>Website Proposal &mdash; {proposal.companyName}</span>
                </div>
                <p className="proposal-label">Site Audit</p>
                <h2 className="proposal-heading">{page.title}</h2>
                <div className="space-y-4 mt-5">
                  {page.findings.map((f, fi) => (
                    <div key={fi} className="proposal-finding-item">
                      <span className="proposal-finding-bullet" />
                      <div>
                        <p className="text-[13px] font-semibold text-gray-900 mb-0.5">{f.observation}</p>
                        <p className="text-[12px] text-gray-500 leading-relaxed">{f.impact}</p>
                      </div>
                    </div>
                  ))}
                </div>
                <div className="proposal-page-footer">
                  <span>Boxford Partners</span>
                  <span>{proposal.companyName} &middot; Confidential</span>
                </div>
              </div>
            ))}
          </>
        )}

        {/* ═══ PLATFORM ANALYSIS ═══ */}
        {proposal.platformAnalysis && (
          <div className="proposal-page proposal-interior">
            <div className="proposal-page-header">
              <span>Boxford Partners</span>
              <span>Website Proposal &mdash; {proposal.companyName}</span>
            </div>
            <p className="proposal-label">Platform Analysis</p>
            <h2 className="proposal-heading">
              {proposal.platformAnalysis.title || 'Why the Current Platform Is the Root Problem'}
            </h2>
            <div className="proposal-body whitespace-pre-line mb-6">
              {proposal.platformAnalysis.body}
            </div>
            {proposal.platformAnalysis.recommendation && (
              <div className="proposal-callout">
                <p className="text-[13px] text-gray-800 leading-relaxed">
                  <span className="font-bold">The math is simple.</span> {proposal.platformAnalysis.recommendation}
                </p>
              </div>
            )}
            <div className="proposal-page-footer">
              <span>Boxford Partners</span>
              <span>{proposal.companyName} &middot; Confidential</span>
            </div>
          </div>
        )}

        {/* ═══ PROPOSED SOLUTION ═══ */}
        <div className="proposal-page proposal-interior">
          <div className="proposal-page-header">
            <span>Boxford Partners</span>
            <span>Website Proposal &mdash; {proposal.companyName}</span>
          </div>
          <p className="proposal-label">Proposed Solution</p>
          <h2 className="proposal-heading">What We Will Build</h2>
          <p className="proposal-body mb-6">
            {proposal.proposedSolution.overview}
          </p>
          <p className="proposal-label">Scope of Work</p>
          <h2 className="proposal-heading">{proposal.proposedSolution.phases.length} Phases to Launch</h2>
          <div className="space-y-6 mt-4">
            {proposal.proposedSolution.phases.map((phase, i) => (
              <div key={i} className="proposal-phase-block">
                <div className="proposal-phase-header">
                  <span><span className="proposal-phase-number">Phase {String(i + 1).padStart(2, '0')}</span>{' '}<span className="font-bold text-gray-900">{phase.name}</span></span>
                  {phase.timeline && <span className="text-[12px] text-gray-400">{phase.timeline}</span>}
                </div>
                <div className="proposal-phase-body">
                  <div className="proposal-phase-desc">
                    <p className="text-[13px] text-gray-600 leading-relaxed">{phase.description}</p>
                  </div>
                  <div className="proposal-phase-deliverables">
                    <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-2">Deliverables</p>
                    {phase.deliverables.map((d, j) => (
                      <p key={j} className="text-[12px] text-gray-600 flex items-start gap-2 mb-1.5">
                        <span className="text-gray-400 flex-shrink-0">&mdash;</span>
                        {d}
                      </p>
                    ))}
                  </div>
                </div>
              </div>
            ))}
          </div>
          <div className="proposal-page-footer">
            <span>Boxford Partners</span>
            <span>{proposal.companyName} &middot; Confidential</span>
          </div>
        </div>

        {/* ═══ PRICING ═══ */}
        <div className="proposal-page proposal-interior">
          <div className="proposal-page-header">
            <span>Boxford Partners</span>
            <span>Website Proposal &mdash; {proposal.companyName}</span>
          </div>
          <p className="proposal-label">Investment</p>
          <h2 className="proposal-heading">Pricing</h2>
          <p className="proposal-body mb-6">Fixed-fee engagement. No hourly billing, no scope creep on defined deliverables.</p>

          {/* Pricing table */}
          <div className="proposal-pricing-table">
            <div className="proposal-pricing-header">
              <span className="flex-1">Deliverable</span>
              <span className="w-28 text-center">Timing</span>
              <span className="w-24 text-right">Fee</span>
            </div>
            {proposal.pricing.map((tier, i) => (
              <div key={i} className="proposal-pricing-row">
                <div className="flex-1">
                  <p className="text-[13px] font-semibold text-gray-900">{tier.name}</p>
                  <p className="text-[11px] text-gray-500 mt-0.5">{tier.description}</p>
                </div>
                <span className="w-28 text-center text-[12px] text-gray-500">{tier.timeline}</span>
                <span className="w-24 text-right text-[13px] font-semibold text-gray-900">{tier.price}</span>
              </div>
            ))}
            {/* Total row */}
            <div className="proposal-pricing-total">
              <span className="flex-1 text-[14px] font-bold text-gray-900">Total &mdash; Recommended Engagement</span>
              <span className="text-[18px] font-bold text-gray-900">
                {proposal.pricing.find(t => t.highlighted)?.price || proposal.pricing[1]?.price || proposal.pricing[0]?.price}
              </span>
            </div>
          </div>

          {proposal.whyBoxford?.length > 0 && (
            <div className="mt-10 grid grid-cols-2 gap-8">
              <div>
                <h3 className="text-[13px] font-bold text-gray-900 mb-3">Why Boxford Partners</h3>
                {proposal.whyBoxford.map((reason, i) => (
                  <p key={i} className="text-[12px] text-gray-600 leading-relaxed flex items-start gap-2 mb-2">
                    <span className="text-gray-400 flex-shrink-0">&mdash;</span>
                    {reason}
                  </p>
                ))}
              </div>
            </div>
          )}
          <div className="proposal-page-footer">
            <span>Boxford Partners</span>
            <span>{proposal.companyName} &middot; Confidential</span>
          </div>
        </div>

        {/* ═══ NEXT STEPS ═══ */}
        <div className="proposal-page proposal-interior">
          <div className="proposal-page-header">
            <span>Boxford Partners</span>
            <span>Website Proposal &mdash; {proposal.companyName}</span>
          </div>
          <p className="proposal-label">Next Steps</p>
          <h2 className="proposal-heading">How We Get Started</h2>
          <div className="proposal-steps-grid">
            {proposal.nextSteps.slice(0, 3).map((step, i) => (
              <div key={i} className="proposal-step-cell">
                <p className="proposal-step-number">{String(i + 1).padStart(2, '0')}</p>
                <p className="text-[13px] text-gray-600 leading-relaxed">{step}</p>
              </div>
            ))}
          </div>

          {/* Final footer */}
          <div className="mt-12 pt-6 border-t border-gray-200 text-center">
            <img src="/logo-dark.svg" alt="Boxford Partners" className="h-7 mx-auto mb-2" />
            <p className="text-[11px] text-gray-400">hello@boxfordpartners.com &middot; boxfordpartners.com</p>
            <p className="text-[10px] text-gray-300 mt-3">
              This proposal is confidential and intended solely for {proposal.companyName}. Valid for 30 days from {proposal.date}.
            </p>
          </div>
        </div>
      </div>

      {/* Edit panel */}
      {isOwner && showEdit && (
        <div className="no-print fixed inset-0 z-50 flex">
          <div className="flex-1 bg-black/40" onClick={() => setShowEdit(false)} />
          <div className="w-full max-w-lg bg-white dark:bg-gray-950 border-l border-gray-200 dark:border-gray-800 flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-gray-200 dark:border-gray-800 flex items-center justify-between">
              <h3 className="font-semibold text-sm">Edit Proposal</h3>
              <button onClick={() => setShowEdit(false)} className="text-gray-400 hover:text-gray-900 dark:hover:text-white text-xl leading-none">&times;</button>
            </div>
            <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
              <div>
                <label className="block text-xs font-semibold text-gray-600 dark:text-gray-400 mb-1.5">Executive Summary</label>
                <textarea
                  value={editSummary}
                  onChange={e => setEditSummary(e.target.value)}
                  rows={8}
                  className="w-full text-sm rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 px-3 py-2 resize-y focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-600 dark:text-gray-400 mb-3">Pricing Tiers</label>
                <div className="space-y-4">
                  {editPricing.map((tier, i) => (
                    <div key={i} className="p-4 rounded-lg border border-gray-200 dark:border-gray-700 space-y-3">
                      <div className="flex items-center gap-2">
                        <input
                          value={tier.name}
                          onChange={e => setEditPricing(prev => prev.map((t, idx) => idx === i ? { ...t, name: e.target.value } : t))}
                          className="flex-1 text-sm font-semibold rounded-md border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 px-2 py-1.5 focus:outline-none focus:ring-2 focus:ring-blue-500"
                          placeholder="Tier name"
                        />
                        <label className="flex items-center gap-1.5 text-xs text-gray-500 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={tier.highlighted}
                            onChange={e => setEditPricing(prev => prev.map((t, idx) => idx === i ? { ...t, highlighted: e.target.checked } : t))}
                            className="rounded"
                          />
                          Recommended
                        </label>
                      </div>
                      <input
                        value={tier.price}
                        onChange={e => setEditPricing(prev => prev.map((t, idx) => idx === i ? { ...t, price: e.target.value } : t))}
                        className="w-full text-sm rounded-md border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 px-2 py-1.5 focus:outline-none focus:ring-2 focus:ring-blue-500"
                        placeholder="Price (e.g. $8,500)"
                      />
                      <textarea
                        value={tier.description}
                        onChange={e => setEditPricing(prev => prev.map((t, idx) => idx === i ? { ...t, description: e.target.value } : t))}
                        rows={2}
                        className="w-full text-sm rounded-md border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 px-2 py-1.5 resize-none focus:outline-none focus:ring-2 focus:ring-blue-500"
                        placeholder="Tier description"
                      />
                    </div>
                  ))}
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-600 dark:text-gray-400 mb-3">Phases</label>
                <div className="space-y-4">
                  {editPhases.map((phase, i) => (
                    <div key={i} className="p-4 rounded-lg border border-gray-200 dark:border-gray-700 space-y-3">
                      <p className="text-xs font-semibold text-gray-500">Phase {i + 1}</p>
                      <input
                        value={phase.name}
                        onChange={e => setEditPhases(prev => prev.map((p, idx) => idx === i ? { ...p, name: e.target.value } : p))}
                        className="w-full text-sm font-semibold rounded-md border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 px-2 py-1.5 focus:outline-none focus:ring-2 focus:ring-blue-500"
                        placeholder="Phase name"
                      />
                      <input
                        value={phase.timeline}
                        onChange={e => setEditPhases(prev => prev.map((p, idx) => idx === i ? { ...p, timeline: e.target.value } : p))}
                        className="w-full text-sm rounded-md border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 px-2 py-1.5 focus:outline-none focus:ring-2 focus:ring-blue-500"
                        placeholder="Timeline (e.g. 2 weeks)"
                      />
                      <textarea
                        value={phase.description}
                        onChange={e => setEditPhases(prev => prev.map((p, idx) => idx === i ? { ...p, description: e.target.value } : p))}
                        rows={3}
                        className="w-full text-sm rounded-md border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 px-2 py-1.5 resize-none focus:outline-none focus:ring-2 focus:ring-blue-500"
                        placeholder="Phase description"
                      />
                      <textarea
                        value={phase.deliverables}
                        onChange={e => setEditPhases(prev => prev.map((p, idx) => idx === i ? { ...p, deliverables: e.target.value } : p))}
                        rows={3}
                        className="w-full text-sm rounded-md border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 px-2 py-1.5 resize-none focus:outline-none focus:ring-2 focus:ring-blue-500"
                        placeholder={"Deliverables (one per line)"}
                      />
                    </div>
                  ))}
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-600 dark:text-gray-400 mb-1.5">Why Boxford Partners <span className="font-normal">(one reason per line)</span></label>
                <textarea
                  value={editWhyBoxford}
                  onChange={e => setEditWhyBoxford(e.target.value)}
                  rows={5}
                  className="w-full text-sm rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 px-3 py-2 resize-y focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-600 dark:text-gray-400 mb-1.5">Next Steps <span className="font-normal">(one step per line)</span></label>
                <textarea
                  value={editNextSteps}
                  onChange={e => setEditNextSteps(e.target.value)}
                  rows={4}
                  className="w-full text-sm rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 px-3 py-2 resize-y focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>
            <div className="px-6 py-4 border-t border-gray-200 dark:border-gray-800 flex gap-2">
              <button
                onClick={handleSaveEdit}
                disabled={editSaving}
                className="flex-1 py-2 rounded-lg bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 disabled:opacity-50 transition-colors"
              >
                {editSaving ? 'Saving...' : 'Save Changes'}
              </button>
              <button
                onClick={() => setShowEdit(false)}
                className="px-4 py-2 rounded-lg border border-gray-200 dark:border-gray-700 text-sm hover:bg-gray-50 dark:hover:bg-gray-900 transition-colors"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Retainer modal */}
      {isOwner && showRetainer && (
        <div className="no-print fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/40" onClick={() => setShowRetainer(false)} />
          <div className="relative bg-white dark:bg-gray-950 rounded-xl border border-gray-200 dark:border-gray-800 w-full max-w-sm p-6">
            <h3 className="font-semibold text-sm mb-1">Set Up Monthly Retainer</h3>
            <p className="text-xs text-gray-500 mb-4">Creates a Stripe subscription — client enters card details and billing starts immediately.</p>
            <label className="block text-xs font-semibold text-gray-600 dark:text-gray-400 mb-1.5">Monthly Amount (USD)</label>
            <div className="flex items-center gap-2 mb-4">
              <span className="text-gray-500 text-sm">$</span>
              <input
                type="number"
                value={retainerAmount}
                onChange={e => setRetainerAmount(e.target.value)}
                placeholder="2,500"
                className="flex-1 text-sm rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <span className="text-gray-400 text-xs">/mo</span>
            </div>
            <div className="flex gap-2">
              <button
                onClick={handleRetainer}
                disabled={retainerLoading}
                className="flex-1 py-2 rounded-lg bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 disabled:opacity-50 transition-colors"
              >
                {retainerLoading ? 'Redirecting...' : 'Send to Client'}
              </button>
              <button
                onClick={() => setShowRetainer(false)}
                className="px-4 py-2 rounded-lg border border-gray-200 dark:border-gray-700 text-sm hover:bg-gray-50 dark:hover:bg-gray-900 transition-colors"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      <style jsx global>{`
        .proposal-document {
          font-family: system-ui, -apple-system, 'Segoe UI', sans-serif;
          font-size: 14px;
          line-height: 1.6;
          color: #1f2937;
        }
        .proposal-page {
          position: relative;
          max-width: 8.5in;
          min-height: 11in;
          margin: 0 auto;
          padding: 60px 64px;
          box-sizing: border-box;
        }

        /* ── Cover page: dark background ── */
        .proposal-cover {
          background: #111827;
          color: #e5e7eb;
          display: flex;
          flex-direction: column;
          justify-content: space-between;
          min-height: 100vh;
        }
        .proposal-cover .proposal-label {
          color: #34d399;
        }
        .proposal-cover-title {
          font-family: Georgia, 'Times New Roman', serif;
          font-size: 42px;
          font-weight: 700;
          color: #ffffff;
          line-height: 1.15;
          letter-spacing: -0.02em;
          margin-bottom: 20px;
        }
        .proposal-cover-subtitle {
          font-size: 15px;
          color: #9ca3af;
          line-height: 1.7;
          max-width: 560px;
        }
        .proposal-cover-rule {
          width: 40px;
          height: 3px;
          background: #34d399;
          margin: 32px 0;
        }

        /* ── Cover stats row ── */
        .proposal-stats-row {
          display: grid;
          grid-template-columns: repeat(4, 1fr);
          border: 1px solid #374151;
          border-radius: 8px;
          overflow: hidden;
          margin-top: 20px;
        }
        .proposal-stat-cell {
          padding: 20px 20px;
          border-right: 1px solid #374151;
          overflow: hidden;
        }
        .proposal-stat-cell:last-child { border-right: none; }
        .proposal-stat-value {
          font-family: Georgia, 'Times New Roman', serif;
          font-size: 28px;
          font-weight: 700;
          color: #34d399;
          line-height: 1.2;
          white-space: nowrap;
        }
        .proposal-stat-label {
          font-size: 11px;
          color: #9ca3af;
          margin-top: 6px;
          line-height: 1.4;
        }

        /* ── Cover meta ── */
        .proposal-cover-meta {
          display: flex;
          gap: 60px;
          padding-top: 24px;
          border-top: 1px solid #374151;
          margin-top: auto;
        }
        .proposal-cover .proposal-meta-label {
          color: #6b7280;
        }
        .proposal-cover .proposal-meta-value {
          color: #34d399;
        }

        /* ── Interior pages: white background with clear delineation ── */
        .proposal-interior {
          background: #ffffff;
          margin-top: 24px;
          box-shadow: 0 1px 3px rgba(0,0,0,0.12);
        }

        /* ── Page header (interior) ── */
        .proposal-page-header {
          display: flex;
          justify-content: space-between;
          font-size: 11px;
          color: #9ca3af;
          padding-bottom: 12px;
          border-bottom: 1px solid #e5e7eb;
          margin-bottom: 32px;
        }

        /* ── Section label ── */
        .proposal-label {
          font-size: 10px;
          font-weight: 700;
          color: #059669;
          text-transform: uppercase;
          letter-spacing: 0.12em;
          margin-bottom: 8px;
        }

        /* ── Heading (serif) ── */
        .proposal-heading {
          font-family: Georgia, 'Times New Roman', serif;
          font-size: 28px;
          font-weight: 700;
          color: #111827;
          line-height: 1.2;
          margin-bottom: 16px;
        }

        /* ── Body text ── */
        .proposal-body {
          font-size: 14px;
          color: #374151;
          line-height: 1.7;
        }

        /* ── Executive summary block (gray bg) ── */
        .proposal-summary-block {
          background: #f9fafb;
          border-radius: 6px;
          padding: 24px 28px;
          margin-bottom: 8px;
        }

        /* ── Finding items (bullet list) ── */
        .proposal-finding-item {
          display: flex;
          align-items: flex-start;
          gap: 12px;
        }
        .proposal-finding-bullet {
          width: 8px;
          height: 8px;
          background: #111827;
          border-radius: 50%;
          flex-shrink: 0;
          margin-top: 6px;
        }

        /* ── Callout box (dark bg, left green border) ── */
        .proposal-callout {
          background: #f9fafb;
          border-left: 3px solid #059669;
          padding: 20px 24px;
          margin-top: 16px;
        }

        /* ── Phase blocks ── */
        .proposal-phase-block {
          border: 1px solid #e5e7eb;
          border-radius: 6px;
          overflow: hidden;
        }
        .proposal-phase-header {
          background: #f9fafb;
          padding: 12px 20px;
          display: flex;
          justify-content: space-between;
          align-items: center;
          border-bottom: 1px solid #e5e7eb;
          font-size: 13px;
        }
        .proposal-phase-number {
          font-size: 11px;
          font-weight: 700;
          color: #059669;
          text-transform: uppercase;
          letter-spacing: 0.05em;
          margin-right: 8px;
        }
        .proposal-phase-body {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 24px;
          padding: 20px;
        }
        .proposal-phase-desc {}
        .proposal-phase-deliverables {}

        /* ── Pricing table ── */
        .proposal-pricing-table {
          border: 1px solid #e5e7eb;
          border-radius: 6px;
          overflow: hidden;
        }
        .proposal-pricing-header {
          display: flex;
          align-items: center;
          padding: 10px 20px;
          background: #f9fafb;
          border-bottom: 1px solid #e5e7eb;
          font-size: 10px;
          font-weight: 700;
          color: #6b7280;
          text-transform: uppercase;
          letter-spacing: 0.08em;
        }
        .proposal-pricing-row {
          display: flex;
          align-items: center;
          padding: 16px 20px;
          border-bottom: 1px solid #f3f4f6;
        }
        .proposal-pricing-row:last-of-type { border-bottom: none; }
        .proposal-pricing-total {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 16px 20px;
          background: #059669;
          color: white;
        }
        .proposal-pricing-total span { color: white; }

        /* ── Next steps grid ── */
        .proposal-steps-grid {
          display: grid;
          grid-template-columns: repeat(3, 1fr);
          gap: 0;
          border: 1px solid #e5e7eb;
          border-radius: 6px;
          overflow: hidden;
          margin-top: 16px;
        }
        .proposal-step-cell {
          padding: 24px 20px;
          border-right: 1px solid #e5e7eb;
          background: #f9fafb;
        }
        .proposal-step-cell:last-child { border-right: none; }
        .proposal-step-number {
          font-family: Georgia, 'Times New Roman', serif;
          font-size: 28px;
          font-weight: 700;
          color: #059669;
          margin-bottom: 8px;
        }

        /* ── Meta labels ── */
        .proposal-meta-label {
          font-size: 10px;
          font-weight: 700;
          color: #6b7280;
          text-transform: uppercase;
          letter-spacing: 0.08em;
          margin-bottom: 4px;
        }
        .proposal-meta-value {
          font-size: 13px;
          color: #34d399;
          font-weight: 500;
        }

        /* ── Page footer — pinned to bottom of page ── */
        .proposal-interior {
          display: flex;
          flex-direction: column;
        }
        .proposal-page-footer {
          margin-top: auto;
          padding-top: 12px;
          border-top: 1px solid #e5e7eb;
          display: flex;
          justify-content: space-between;
          font-size: 11px;
          color: #9ca3af;
        }

        @media print {
          .no-print { display: none !important; }
          body { background: white; }
          .proposal-page { page-break-after: always; }
          .proposal-page:last-child { page-break-after: avoid; }
        }
        @media (max-width: 640px) {
          .proposal-page { padding: 1.5rem; min-height: auto; }
          .proposal-cover-title { font-size: 28px; }
          .proposal-stat-value { font-size: 22px; }
          .proposal-phase-body { grid-template-columns: 1fr; }
          .proposal-steps-grid { grid-template-columns: 1fr; }
          .proposal-step-cell { border-right: none; border-bottom: 1px solid #e5e7eb; }
          .proposal-page-footer { position: static; margin-top: 2rem; }
        }
      `}</style>
    </div>
  )
}
