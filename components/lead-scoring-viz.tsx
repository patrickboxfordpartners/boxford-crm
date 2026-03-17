'use client'

import { useState, useEffect } from 'react'

interface LeadScore {
  contact_id: string
  name: string
  email: string
  overall_score: number // 0-100
  dimensions: {
    intent: number
    engagement: number
    fit: number
    urgency: number
    budget: number
  }
  signals: string[]
  classification: 'hot' | 'warm' | 'cold'
  next_action: string
  expected_value: number
}

export function LeadScoringVisualization() {
  const [leads, setLeads] = useState<LeadScore[]>([])
  const [selectedLead, setSelectedLead] = useState<LeadScore | null>(null)

  useEffect(() => {
    // Fetch or generate lead scores
    // In production this would come from Credibility-Harvester
    setLeads(generateSampleScores())
  }, [])

  return (
    <div className="space-y-6 p-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Lead Scoring</h1>
        <p className="text-sm text-gray-500">
          Credibility-Harvester scores with dimension breakdown
        </p>
      </div>

      {/* Score Distribution */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <ScoreDistCard
          label="Hot Leads"
          count={leads.filter(l => l.classification === 'hot').length}
          color="red"
        />
        <ScoreDistCard
          label="Warm Leads"
          count={leads.filter(l => l.classification === 'warm').length}
          color="yellow"
        />
        <ScoreDistCard
          label="Cold Leads"
          count={leads.filter(l => l.classification === 'cold').length}
          color="blue"
        />
      </div>

      {/* Leads Table */}
      <div className="overflow-hidden rounded-lg border border-gray-200">
        <table className="min-w-full divide-y divide-gray-200">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">
                Lead
              </th>
              <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">
                Score
              </th>
              <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">
                Classification
              </th>
              <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">
                Expected Value
              </th>
              <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">
                Top Signals
              </th>
              <th className="px-6 py-3 text-right text-xs font-medium uppercase tracking-wider text-gray-500">
                Actions
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-200 bg-white">
            {leads.map((lead) => (
              <tr key={lead.contact_id} className="hover:bg-gray-50">
                <td className="px-6 py-4">
                  <div className="text-sm font-medium text-gray-900">{lead.name}</div>
                  <div className="text-sm text-gray-500">{lead.email}</div>
                </td>
                <td className="px-6 py-4">
                  <div className="flex items-center gap-2">
                    <div className="text-2xl font-bold text-gray-900">{lead.overall_score}</div>
                    <ScoreBar score={lead.overall_score} />
                  </div>
                </td>
                <td className="px-6 py-4">
                  <ClassificationBadge classification={lead.classification} />
                </td>
                <td className="px-6 py-4 text-sm font-medium text-gray-900">
                  ${lead.expected_value.toLocaleString()}
                </td>
                <td className="px-6 py-4">
                  <div className="flex flex-wrap gap-1">
                    {lead.signals.slice(0, 2).map((signal) => (
                      <span key={signal} className="rounded bg-blue-50 px-2 py-0.5 text-xs text-blue-700">
                        {signal}
                      </span>
                    ))}
                    {lead.signals.length > 2 && (
                      <span className="rounded bg-gray-100 px-2 py-0.5 text-xs text-gray-600">
                        +{lead.signals.length - 2}
                      </span>
                    )}
                  </div>
                </td>
                <td className="px-6 py-4 text-right">
                  <button
                    onClick={() => setSelectedLead(lead)}
                    className="text-sm font-medium text-blue-600 hover:text-blue-700"
                  >
                    Details →
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Detail Modal */}
      {selectedLead && (
        <LeadDetailModal lead={selectedLead} onClose={() => setSelectedLead(null)} />
      )}
    </div>
  )
}

function ScoreDistCard({ label, count, color }: { label: string; count: number; color: string }) {
  const colors = {
    red: 'bg-red-50 text-red-700 border-red-200',
    yellow: 'bg-yellow-50 text-yellow-700 border-yellow-200',
    blue: 'bg-blue-50 text-blue-700 border-blue-200',
  }

  return (
    <div className={`rounded-lg border p-4 ${colors[color as keyof typeof colors]}`}>
      <div className="text-sm font-medium opacity-75">{label}</div>
      <div className="mt-1 text-3xl font-bold">{count}</div>
    </div>
  )
}

function ScoreBar({ score }: { score: number }) {
  const getColor = (s: number) => {
    if (s >= 70) return 'bg-green-500'
    if (s >= 40) return 'bg-yellow-500'
    return 'bg-gray-300'
  }

  return (
    <div className="h-2 w-20 overflow-hidden rounded-full bg-gray-200">
      <div className={`h-full ${getColor(score)}`} style={{ width: `${score}%` }} />
    </div>
  )
}

function ClassificationBadge({ classification }: { classification: 'hot' | 'warm' | 'cold' }) {
  const colors = {
    hot: 'bg-red-100 text-red-800',
    warm: 'bg-yellow-100 text-yellow-800',
    cold: 'bg-blue-100 text-blue-800',
  }

  return (
    <span className={`rounded px-2 py-1 text-xs font-medium ${colors[classification]}`}>
      {classification.toUpperCase()}
    </span>
  )
}

function LeadDetailModal({ lead, onClose }: { lead: LeadScore; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50 p-4">
      <div className="w-full max-w-3xl rounded-lg bg-white p-6">
        <div className="mb-4 flex items-start justify-between">
          <div>
            <h2 className="text-xl font-semibold text-gray-900">{lead.name}</h2>
            <p className="text-sm text-gray-500">{lead.email}</p>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600">
            <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Overall Score */}
        <div className="mb-6 rounded-lg bg-gray-50 p-4">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-sm font-medium text-gray-600">Overall Score</span>
            <ClassificationBadge classification={lead.classification} />
          </div>
          <div className="flex items-end gap-2">
            <span className="text-4xl font-bold text-gray-900">{lead.overall_score}</span>
            <span className="mb-1 text-lg text-gray-500">/ 100</span>
          </div>
          <div className="mt-2">
            <ScoreBar score={lead.overall_score} />
          </div>
        </div>

        {/* Dimension Breakdown */}
        <div className="mb-6">
          <h3 className="mb-3 text-sm font-semibold text-gray-900">Score Dimensions</h3>
          <div className="space-y-3">
            {Object.entries(lead.dimensions).map(([key, value]) => (
              <div key={key}>
                <div className="mb-1 flex items-center justify-between text-sm">
                  <span className="capitalize text-gray-600">{key}</span>
                  <span className="font-medium text-gray-900">{value}</span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-gray-200">
                  <div
                    className="h-full bg-blue-500"
                    style={{ width: `${value}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Signals */}
        <div className="mb-6">
          <h3 className="mb-3 text-sm font-semibold text-gray-900">Signals</h3>
          <div className="flex flex-wrap gap-2">
            {lead.signals.map((signal) => (
              <span key={signal} className="rounded-lg bg-blue-50 px-3 py-1 text-sm text-blue-700">
                {signal}
              </span>
            ))}
          </div>
        </div>

        {/* Next Action */}
        <div className="rounded-lg border border-blue-200 bg-blue-50 p-4">
          <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-blue-600">
            Recommended Action
          </div>
          <div className="text-sm text-blue-900">{lead.next_action}</div>
          <div className="mt-2 text-xs text-blue-700">
            Expected Value: ${lead.expected_value.toLocaleString()}
          </div>
        </div>
      </div>
    </div>
  )
}

function generateSampleScores(): LeadScore[] {
  return [
    {
      contact_id: '1',
      name: 'Michael Chen',
      email: 'michael@example.com',
      overall_score: 85,
      dimensions: { intent: 90, engagement: 80, fit: 85, urgency: 75, budget: 95 },
      signals: ['high_budget', 'quick_timeline', 'waterfront_interest', 'boston_relocator'],
      classification: 'hot',
      next_action: 'Schedule showing within 48 hours',
      expected_value: 7500,
    },
    {
      contact_id: '2',
      name: 'Sarah Johnson',
      email: 'sarah@example.com',
      overall_score: 62,
      dimensions: { intent: 70, engagement: 60, fit: 55, urgency: 50, budget: 75 },
      signals: ['valuation_request', 'seller_intent', 'portsmouth_area'],
      classification: 'warm',
      next_action: 'Follow up with market analysis',
      expected_value: 5200,
    },
    {
      contact_id: '3',
      name: 'David Martinez',
      email: 'david@example.com',
      overall_score: 38,
      dimensions: { intent: 40, engagement: 35, fit: 30, urgency: 45, budget: 40 },
      signals: ['website_visit', 'inquiry_form'],
      classification: 'cold',
      next_action: 'Nurture with market updates',
      expected_value: 2800,
    },
  ]
}
