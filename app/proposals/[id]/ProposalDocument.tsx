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
  executiveSummary: string
  currentState: {
    overview: string
    strengths: string[]
    issues: string[]
  }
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
    <div className={`relative p-6 rounded-2xl flex flex-col ${
      tier.highlighted
        ? 'bg-emerald-50 border-2 border-emerald-500 dark:bg-emerald-950/30 dark:border-emerald-400'
        : 'bg-gray-50 border border-gray-200 dark:bg-gray-900 dark:border-gray-700'
    }`}>
      {tier.highlighted && (
        <div className="absolute -top-3 left-1/2 -translate-x-1/2 px-3 py-0.5 bg-emerald-600 rounded-full text-xs font-semibold text-white">
          RECOMMENDED
        </div>
      )}
      <h4 className="text-lg font-bold mb-1">{tier.name}</h4>
      <p className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 mb-1">{tier.price}</p>
      <p className="text-sm text-gray-500 mb-4">{tier.timeline}</p>
      <p className="text-sm text-gray-600 dark:text-gray-400 mb-4">{tier.description}</p>
      <ul className="space-y-2 mb-6">
        {tier.deliverables.map((d, i) => (
          <li key={i} className="flex items-start gap-2 text-sm">
            <svg className="w-4 h-4 text-emerald-500 mt-0.5 flex-shrink-0" fill="currentColor" viewBox="0 0 20 20">
              <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
            </svg>
            <span className="text-gray-700 dark:text-gray-300">{d}</span>
          </li>
        ))}
      </ul>
      <button
        onClick={handleDeposit}
        disabled={loading}
        className={`no-print mt-auto w-full py-2.5 rounded-lg text-sm font-semibold transition-colors disabled:opacity-50 ${
          tier.highlighted
            ? 'bg-emerald-600 text-white hover:bg-emerald-700'
            : 'bg-gray-200 dark:bg-gray-800 text-gray-900 dark:text-white hover:bg-gray-300 dark:hover:bg-gray-700'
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

export function ProposalDocument({ proposal, analysis: _analysis, status, proposalId, contactEmail, depositAmountCents, selectedTierName, selectedTierPrice, isOwner }: {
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
    <div className="min-h-screen bg-white text-gray-900 dark:bg-gray-950 dark:text-gray-100">
      {/* Action bar (no-print, owner only) */}
      {isOwner && (
        <div className="no-print sticky top-0 z-50 bg-white/80 dark:bg-gray-950/80 backdrop-blur-sm border-b border-gray-200 dark:border-gray-800 px-6 py-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <a href="/" className="text-sm text-gray-500 hover:text-gray-900 dark:hover:text-white transition-colors">
              &larr; Back to CRM
            </a>
            <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${
              status === 'draft' ? 'bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400' :
              status === 'sent' ? 'bg-blue-100 text-blue-700 dark:bg-blue-900 dark:text-blue-300' :
              status === 'accepted' ? 'bg-green-100 text-green-700 dark:bg-green-900 dark:text-green-300' :
              status === 'declined' ? 'bg-red-100 text-red-700 dark:bg-red-900 dark:text-red-300' :
              'bg-gray-100 text-gray-600'
            }`}>
              {status}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowEdit(true)}
              className="px-3 py-1.5 text-sm rounded-lg border border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-900 transition-colors"
            >
              Edit
            </button>
            <button
              onClick={() => {
                navigator.clipboard.writeText(window.location.href)
                toast.success('Link copied!')
              }}
              className="px-3 py-1.5 text-sm rounded-lg border border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-900 transition-colors"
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
                className="px-3 py-1.5 text-sm rounded-lg border border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-900 transition-colors"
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
              className="px-3 py-1.5 text-sm rounded-lg border border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-900 transition-colors"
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
              className="px-3 py-1.5 text-sm rounded-lg bg-gray-900 text-white dark:bg-white dark:text-gray-900 hover:opacity-90 transition-colors"
            >
              Download PDF
            </button>
            <button
              onClick={() => window.print()}
              className="px-3 py-1.5 text-sm rounded-lg border border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-900 transition-colors"
            >
              Print
            </button>
          </div>
        </div>
      )}

      {/* Deposit status banner */}
      {depositStatus === 'success' && (
        <div className="no-print bg-green-50 dark:bg-green-950/30 border-b border-green-200 dark:border-green-800 px-6 py-5 text-center">
          <p className="text-sm font-semibold text-green-700 dark:text-green-400 mb-3">Deposit received — thank you! Book your kickoff call to get started immediately.</p>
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
        <div className="no-print bg-amber-50 dark:bg-amber-950/30 border-b border-amber-200 dark:border-amber-800 px-6 py-4 text-center">
          <p className="text-sm text-amber-700 dark:text-amber-400">Deposit checkout was cancelled. You can try again anytime from the pricing section below.</p>
        </div>
      )}
      {finalStatus === 'success' && (
        <div className="no-print bg-green-50 dark:bg-green-950/30 border-b border-green-200 dark:border-green-800 px-6 py-4 text-center">
          <p className="text-sm font-semibold text-green-700 dark:text-green-400">Final payment received — thank you! The engagement is fully paid. We&apos;ll be in touch shortly to wrap up.</p>
        </div>
      )}
      {finalStatus === 'cancelled' && (
        <div className="no-print bg-amber-50 dark:bg-amber-950/30 border-b border-amber-200 dark:border-amber-800 px-6 py-4 text-center">
          <p className="text-sm text-amber-700 dark:text-amber-400">Final payment checkout was cancelled. Use the button above when you&apos;re ready.</p>
        </div>
      )}
      {retainerStatus === 'success' && (
        <div className="no-print bg-green-50 dark:bg-green-950/30 border-b border-green-200 dark:border-green-800 px-6 py-4 text-center">
          <p className="text-sm font-semibold text-green-700 dark:text-green-400">Retainer activated — monthly billing is live.</p>
        </div>
      )}

      {/* Proposal content */}
      <div className="max-w-4xl mx-auto px-6 py-16 print:px-8 print:py-8">
        {/* Header */}
        <header className="mb-16 print:mb-10">
          <div className="flex items-center justify-between mb-12">
            <div className="flex items-center gap-4">
              <img src="/logo-dark.svg" alt="Boxford Partners" className="h-10 dark:hidden" />
              <img src="/logo-light.svg" alt="Boxford Partners" className="h-10 hidden dark:block" />
              <div className="border-l border-gray-300 dark:border-gray-700 pl-4">
                <p className="text-xs text-gray-500 dark:text-gray-400">
                  Technology Consulting &amp; Digital Transformation
                </p>
              </div>
            </div>
            <p className="text-sm text-gray-400">{proposal.date}</p>
          </div>

          <h1 className="text-4xl sm:text-5xl font-bold mb-4">
            Proposal for {proposal.companyName}
          </h1>
          <p className="text-xl text-gray-500">
            Prepared for{' '}
            <span className="text-gray-900 dark:text-white font-semibold">{proposal.contactName}</span>
            {' '}at{' '}
            <span className="text-gray-900 dark:text-white font-semibold">{proposal.companyName}</span>
          </p>
        </header>

        {/* Executive Summary */}
        <section className="mb-16 print:mb-10">
          <h2 className="text-2xl font-bold mb-4">Executive Summary</h2>
          <div className="text-gray-600 dark:text-gray-400 leading-relaxed whitespace-pre-line">
            {proposal.executiveSummary}
          </div>
        </section>

        {/* Current State */}
        <section className="mb-16 print:mb-10">
          <h2 className="text-2xl font-bold mb-4">Current State Assessment</h2>
          <p className="text-gray-600 dark:text-gray-400 leading-relaxed mb-6 whitespace-pre-line">
            {proposal.currentState.overview}
          </p>
          <div className="grid sm:grid-cols-2 gap-6">
            <div className="p-5 bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl">
              <h3 className="text-sm font-semibold text-green-600 uppercase tracking-wider mb-3">Strengths</h3>
              <ul className="space-y-2">
                {proposal.currentState.strengths.map((s, i) => (
                  <li key={i} className="flex items-start gap-2 text-sm">
                    <span className="text-green-500 mt-0.5">+</span>
                    <span className="text-gray-600 dark:text-gray-400">{s}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="p-5 bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl">
              <h3 className="text-sm font-semibold text-red-600 uppercase tracking-wider mb-3">Issues Identified</h3>
              <ul className="space-y-2">
                {proposal.currentState.issues.map((issue, i) => (
                  <li key={i} className="flex items-start gap-2 text-sm">
                    <span className="inline-block w-2 h-2 rounded-full bg-amber-500 mt-1.5 flex-shrink-0" />
                    <span className="text-gray-600 dark:text-gray-400">{issue}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        {/* Proposed Solution */}
        <section className="mb-16 print:mb-10">
          <h2 className="text-2xl font-bold mb-4">Proposed Solution</h2>
          <p className="text-gray-600 dark:text-gray-400 leading-relaxed mb-8 whitespace-pre-line">
            {proposal.proposedSolution.overview}
          </p>
          <div className="space-y-6">
            {proposal.proposedSolution.phases.map((phase, i) => (
              <div key={i} className="p-5 bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl">
                <div className="flex items-center gap-3 mb-3">
                  <div className="w-8 h-8 bg-emerald-600 rounded-full flex items-center justify-center text-sm font-bold text-white flex-shrink-0">
                    {i + 1}
                  </div>
                  <div>
                    <h3 className="font-semibold">{phase.name}</h3>
                    <p className="text-xs text-gray-500">{phase.timeline}</p>
                  </div>
                </div>
                <p className="text-sm text-gray-600 dark:text-gray-400 mb-3">{phase.description}</p>
                <ul className="space-y-1">
                  {phase.deliverables.map((d, j) => (
                    <li key={j} className="text-sm text-gray-500">&bull; {d}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>

        {/* Pricing */}
        <section className="mb-16 print:mb-10">
          <h2 className="text-2xl font-bold mb-2">Investment</h2>
          <p className="text-gray-500 mb-8">Choose the engagement level that fits your goals and budget.</p>
          <div className="grid sm:grid-cols-3 gap-6">
            {proposal.pricing.map((tier, i) => (
              <PricingCard key={i} tier={tier} proposalId={proposalId} tierIndex={i} />
            ))}
          </div>
        </section>

        {/* Why Boxford */}
        <section className="mb-16 print:mb-10">
          <h2 className="text-2xl font-bold mb-4">Why Boxford Partners</h2>
          <div className="grid sm:grid-cols-2 gap-4">
            {proposal.whyBoxford.map((reason, i) => (
              <div key={i} className="flex items-start gap-3 p-4 bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl">
                <div className="w-6 h-6 bg-emerald-600 rounded-full flex items-center justify-center text-xs font-bold text-white flex-shrink-0">
                  {i + 1}
                </div>
                <p className="text-sm text-gray-600 dark:text-gray-400">{reason}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Next Steps */}
        <section className="mb-16 print:mb-10">
          <h2 className="text-2xl font-bold mb-4">Next Steps</h2>
          <ol className="space-y-3">
            {proposal.nextSteps.map((step, i) => (
              <li key={i} className="flex items-start gap-3">
                <span className="w-6 h-6 bg-gray-200 dark:bg-gray-800 rounded-full flex items-center justify-center text-xs font-bold flex-shrink-0">
                  {i + 1}
                </span>
                <span className="text-gray-600 dark:text-gray-400">{step}</span>
              </li>
            ))}
          </ol>
        </section>

        {/* Referral Program */}
        <section className="mb-16 print:mb-10 p-6 bg-emerald-50 dark:bg-blue-950/20 border border-emerald-200 dark:border-emerald-800 rounded-2xl">
          <h2 className="text-lg font-bold mb-2">Referral Rewards Program</h2>
          <p className="text-sm text-gray-600 dark:text-gray-400 leading-relaxed">
            For every client you refer to Boxford Partners, <span className="font-semibold text-emerald-600 dark:text-emerald-400">$200 comes off your monthly rebilling for 6 months</span> — that&apos;s $1,200 in savings per referral. There is no cap on referrals. The more you share, the more you save.
          </p>
        </section>

        {/* Footer */}
        <footer className="pt-8 border-t border-gray-200 dark:border-gray-800 text-center">
          <div className="flex justify-center mb-3">
            <img src="/logo-dark.svg" alt="Boxford Partners" className="h-8 dark:hidden" />
            <img src="/logo-light.svg" alt="Boxford Partners" className="h-8 hidden dark:block" />
          </div>
          <p className="text-xs text-gray-500 dark:text-gray-400">hello@boxfordpartners.com &middot; boxfordpartners.com</p>
          <p className="text-xs text-gray-400 mt-4">
            This proposal is confidential and intended solely for {proposal.companyName}.
            Valid for 30 days from {proposal.date}.
          </p>
        </footer>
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
        @media print {
          .no-print { display: none !important; }
          body { background: white; color: black; }
          .print-break { page-break-before: always; }
        }
      `}</style>
    </div>
  )
}
