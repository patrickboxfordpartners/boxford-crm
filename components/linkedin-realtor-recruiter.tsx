'use client'

import { useState } from 'react'

interface RealtorProfile {
  id: string
  name: string
  title: string
  company: string
  location: string
  years_experience?: number
  profile_url?: string
  bio: string
  signals: {
    dissatisfaction: string[]
    growth_mindset: string[]
    tech_savvy: string[]
    production: string[]
    independence: string[]
  }
  recruiting_score: number
  classification: 'hot_prospect' | 'warm_prospect' | 'cold_prospect'
  recommended_approach: string
  talking_points: string[]
}

interface AnalysisResult {
  profiles: RealtorProfile[]
  summary: {
    total: number
    hot: number
    warm: number
    cold: number
  }
}

function generateApproachStrategy(
  dissatisfaction: string[],
  growth: string[],
  tech: string[],
  production: string[],
  independence: string[]
): string {
  // Prioritize approach based on strongest signals
  if (dissatisfaction.length > 0) {
    return 'Lead with solutions to their current frustrations. Highlight eXp\'s support, technology, and commission structure that addresses pain points.'
  }
  if (growth.length > 0) {
    return 'Focus on eXp\'s growth opportunities, revenue share, and scalability for ambitious agents building long-term wealth.'
  }
  if (production.length > 0) {
    return 'Discuss income potential with eXp\'s cap structure and equity opportunities. Show ROI analysis for top producers.'
  }
  if (tech.length > 0) {
    return 'Emphasize eXp\'s cloud-based platform, cutting-edge tools, and tech-forward culture that reduces admin burden.'
  }
  if (independence.length > 0) {
    return 'Highlight ownership mentality, no office politics, and pure entrepreneurial model where they control their brand.'
  }

  return 'Start with value-add conversation about market trends and build relationship first. No pitch on first contact.'
}

export function LinkedInRealtorRecruiter() {
  const [input, setInput] = useState('')
  const [inputType, setInputType] = useState<'url' | 'text' | 'csv'>('text')
  const [analysis, setAnalysis] = useState<AnalysisResult | null>(null)
  const [loading, setLoading] = useState(false)
  const [selectedProfile, setSelectedProfile] = useState<RealtorProfile | null>(null)

  async function handleAnalyze() {
    if (!input.trim()) return

    setLoading(true)
    try {
      // Simulate analysis (in production, this would parse LinkedIn data)
      await new Promise(resolve => setTimeout(resolve, 1500))

      const mockProfile = analyzeRealtorProfile(input)
      setAnalysis({
        profiles: [mockProfile],
        summary: {
          total: 1,
          hot: mockProfile.classification === 'hot_prospect' ? 1 : 0,
          warm: mockProfile.classification === 'warm_prospect' ? 1 : 0,
          cold: mockProfile.classification === 'cold_prospect' ? 1 : 0,
        },
      })
    } catch (error) {
      console.error('Analysis failed:', error)
    } finally {
      setLoading(false)
    }
  }

  function analyzeRealtorProfile(text: string): RealtorProfile {
    const lowercaseText = text.toLowerCase()

    // Import scoring rubric dynamically
    const { RECRUITING_SCORE_RUBRIC, calculateRecruitingScore } = require('@/lib/recruiting-score-rubric')

    // Collect all detected keywords from text
    const detectedKeywords: string[] = []

    RECRUITING_SCORE_RUBRIC.forEach((category: any) => {
      category.signals.forEach((signal: any) => {
        if (lowercaseText.includes(signal.keyword.toLowerCase())) {
          detectedKeywords.push(signal.keyword)
        }
      })
    })

    // Calculate score using legitimate rubric
    const scoreResult = calculateRecruitingScore(detectedKeywords)
    const score = scoreResult.score
    const classification = scoreResult.classification

    // Extract signals by category for display
    const dissatisfaction = detectedKeywords.filter((k: string) =>
      ['looking for change', 'exploring options', 'frustrated', 'limited support', 'seeking better', 'ready for next step', 'high fees', 'traditional brokerage'].includes(k.toLowerCase())
    )
    const growthMindset = detectedKeywords.filter((k: string) =>
      ['building team', 'scaling', 'passive income', 'growing', 'expanding', 'ambitious', 'leveling up'].includes(k.toLowerCase())
    )
    const techSavvy = detectedKeywords.filter((k: string) =>
      ['automation', 'crm', 'ai', 'technology', 'digital', 'tech stack', 'systems', 'tools'].includes(k.toLowerCase())
    )
    const production = detectedKeywords.filter((k: string) =>
      ['top producer', 'million', 'award', 'platinum', 'chairman', 'volume', 'transactions', 'closed'].includes(k.toLowerCase())
    )
    const independence = detectedKeywords.filter((k: string) =>
      ['entrepreneur', 'own business', 'independent', 'build my brand', 'autonomy', 'freedom'].includes(k.toLowerCase())
    )

    // Generate recommended approach using rubric guidance
    const approach = scoreResult.recommended_action + '. ' + generateApproachStrategy(dissatisfaction, growthMindset, techSavvy, production, independence)

    // Generate talking points based on detected signals (prioritized by strength)
    const talkingPoints: string[] = []

    if (dissatisfaction.length > 0) {
      talkingPoints.push('eXp\'s 80/20 split and $16K cap (vs traditional 70/30 or 60/40 splits)')
      talkingPoints.push('$400/year total fees - no desk fees, franchise fees, or E&O')
    }
    if (growthMindset.length > 0) {
      talkingPoints.push('Revenue share program - 7 levels deep, potential for $50K-$100K+ passive income')
      talkingPoints.push('Build a team with no splits - keep 100% of your production')
    }
    if (techSavvy.length > 0) {
      talkingPoints.push('Cloud-based platform - work from anywhere, no physical office')
      talkingPoints.push('Integrated tech stack: CRM, transaction management, AI tools included')
    }
    if (production.length > 0) {
      talkingPoints.push('Stock awards (EXPI on Nasdaq) - equity participation for production')
      talkingPoints.push('Cap reached = 100% commission for rest of year')
    }
    if (independence.length > 0) {
      talkingPoints.push('Own your brand - no office politics, control your business')
      talkingPoints.push('No traditional brokerage overhead - pure entrepreneurship')
    }

    // Add eXp awareness points if detected
    const expAwareness = detectedKeywords.filter((k: string) =>
      ['exp realty', 'cloud brokerage', 'virtual brokerage', 'revenue share'].includes(k.toLowerCase())
    )
    if (expAwareness.length > 0) {
      talkingPoints.push('Happy to answer specific questions about eXp model')
    }

    // Default talking points if none detected (cold prospect)
    if (talkingPoints.length === 0) {
      talkingPoints.push('NH/New England market collaboration opportunities')
      talkingPoints.push('Free training and support resources')
      talkingPoints.push('Agent success stories and case studies')
    }

    // Limit to top 5 most relevant points
    const finalTalkingPoints = talkingPoints.slice(0, 5)

    return {
      id: `agent-${Date.now()}`,
      name: 'Unknown Agent', // Would be parsed from LinkedIn data
      title: 'Real Estate Agent',
      company: 'Unknown Brokerage',
      location: 'New Hampshire',
      profile_url: '',
      bio: text.substring(0, 200),
      signals: {
        dissatisfaction,
        growth_mindset: growthMindset,
        tech_savvy: techSavvy,
        production,
        independence,
      },
      recruiting_score: score,
      classification,
      recommended_approach: approach,
      talking_points: finalTalkingPoints,
    }
  }

  async function importToCRM(profile: RealtorProfile) {
    try {
      // In production, this would call the contacts API
      const response = await fetch('/api/contacts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: profile.name,
          email: '', // Would be collected
          contact_type: 'other',
          tags: ['linkedin_prospect', 'recruiting', profile.classification],
          notes: `LinkedIn Profile Analysis:\n\nRecruiting Score: ${profile.recruiting_score}\nApproach: ${profile.recommended_approach}\n\nTalking Points:\n${profile.talking_points.map(p => `- ${p}`).join('\n')}`,
        }),
      })

      if (response.ok) {
        alert('✅ Successfully imported to CRM!')
      } else {
        alert('❌ Failed to import to CRM')
      }
    } catch (error) {
      console.error('Import failed:', error)
      alert('❌ Failed to import to CRM')
    }
  }

  return (
    <div className="space-y-6 p-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-gray-900">LinkedIn Realtor Recruiter</h1>
        <p className="text-sm text-gray-500">
          Analyze LinkedIn profiles to identify top recruiting prospects for eXp Realty
        </p>
      </div>

      {/* Input Type Selector */}
      <div className="flex gap-2">
        {(['text', 'url', 'csv'] as const).map((type) => (
          <button
            key={type}
            onClick={() => setInputType(type)}
            className={`rounded-lg px-4 py-2 text-sm font-medium capitalize ${
              inputType === type
                ? 'bg-blue-100 text-blue-700'
                : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
            }`}
          >
            {type === 'text' && 'Paste Profile Text'}
            {type === 'url' && 'Profile URL'}
            {type === 'csv' && 'CSV Import'}
          </button>
        ))}
      </div>

      {/* Input Area */}
      <div>
        <label className="mb-2 block text-sm font-medium text-gray-700">
          {inputType === 'text' && 'Paste LinkedIn profile bio, about section, or any text'}
          {inputType === 'url' && 'Paste LinkedIn profile URL (manual extraction)'}
          {inputType === 'csv' && 'Upload LinkedIn Sales Navigator export CSV'}
        </label>
        {inputType === 'csv' ? (
          <div className="flex items-center justify-center rounded-lg border-2 border-dashed border-gray-300 p-12">
            <div className="text-center">
              <div className="mb-2 text-4xl">📁</div>
              <div className="mb-1 text-sm font-medium text-gray-900">Drop CSV file here</div>
              <div className="text-xs text-gray-500">or click to browse</div>
            </div>
          </div>
        ) : (
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={
              inputType === 'text'
                ? 'Example: "Award-winning agent looking to scale my business and explore better tech solutions. Currently frustrated with limited support at my traditional brokerage. Interested in cloud-based platforms and building passive income streams..."'
                : 'https://www.linkedin.com/in/agent-name/'
            }
            className="w-full rounded-lg border border-gray-300 px-4 py-3 text-sm focus:border-blue-500 focus:outline-none"
            rows={inputType === 'url' ? 2 : 8}
          />
        )}
        <div className="mt-2 flex items-center justify-between">
          <span className="text-xs text-gray-500">
            {inputType === 'text' && `${input.length} characters`}
            {inputType === 'url' && 'Manual extraction required after pasting URL'}
          </span>
          <button
            onClick={handleAnalyze}
            disabled={loading || !input.trim()}
            className="rounded-lg bg-blue-600 px-6 py-2 font-medium text-white hover:bg-blue-700 disabled:opacity-50"
          >
            {loading ? 'Analyzing...' : 'Analyze Prospect'}
          </button>
        </div>
      </div>

      {/* Analysis Results */}
      {analysis && (
        <div className="space-y-4">
          {/* Summary Cards */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
            <div className="rounded-lg border border-blue-200 bg-blue-50 p-4 text-blue-700">
              <div className="text-sm font-medium opacity-75">Total Analyzed</div>
              <div className="mt-1 text-3xl font-bold">{analysis.summary.total}</div>
            </div>
            <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-red-700">
              <div className="text-sm font-medium opacity-75">🔥 Hot Prospects</div>
              <div className="mt-1 text-3xl font-bold">{analysis.summary.hot}</div>
            </div>
            <div className="rounded-lg border border-yellow-200 bg-yellow-50 p-4 text-yellow-700">
              <div className="text-sm font-medium opacity-75">Warm Prospects</div>
              <div className="mt-1 text-3xl font-bold">{analysis.summary.warm}</div>
            </div>
            <div className="rounded-lg border border-gray-200 bg-gray-50 p-4 text-gray-700">
              <div className="text-sm font-medium opacity-75">Cold Prospects</div>
              <div className="mt-1 text-3xl font-bold">{analysis.summary.cold}</div>
            </div>
          </div>

          {/* Profile Cards */}
          <div className="space-y-3">
            {analysis.profiles.map((profile) => (
              <RealtorProfileCard
                key={profile.id}
                profile={profile}
                onViewDetails={() => setSelectedProfile(profile)}
                onImportToCRM={() => importToCRM(profile)}
              />
            ))}
          </div>
        </div>
      )}

      {/* Detail Modal */}
      {selectedProfile && (
        <ProfileDetailModal
          profile={selectedProfile}
          onClose={() => setSelectedProfile(null)}
          onImportToCRM={() => importToCRM(selectedProfile)}
        />
      )}
    </div>
  )
}

function RealtorProfileCard({
  profile,
  onViewDetails,
  onImportToCRM,
}: {
  profile: RealtorProfile
  onViewDetails: () => void
  onImportToCRM: () => void
}) {
  const classificationConfig = {
    hot_prospect: { label: '🔥 Hot Prospect', color: 'bg-red-100 text-red-800 border-red-200' },
    warm_prospect: { label: 'Warm Prospect', color: 'bg-yellow-100 text-yellow-800 border-yellow-200' },
    cold_prospect: { label: 'Cold Prospect', color: 'bg-gray-100 text-gray-800 border-gray-200' },
  }

  const config = classificationConfig[profile.classification]

  const totalSignals = Object.values(profile.signals).reduce((sum, arr) => sum + arr.length, 0)

  return (
    <div className={`rounded-lg border p-4 ${config.color}`}>
      <div className="flex items-start justify-between">
        <div className="flex-1">
          <div className="flex items-center gap-2">
            <h3 className="font-semibold text-gray-900">{profile.name}</h3>
            <span className={`rounded px-2 py-0.5 text-xs font-medium ${config.color}`}>
              {config.label}
            </span>
          </div>
          <div className="mt-1 text-sm text-gray-600">
            {profile.title} @ {profile.company}
          </div>
          <div className="mt-1 text-xs text-gray-500">{profile.location}</div>

          {/* Recruiting Score */}
          <div className="mt-3">
            <div className="mb-1 flex items-center justify-between text-sm">
              <span className="font-medium text-gray-700">Recruiting Score</span>
              <span className="font-bold text-gray-900">{profile.recruiting_score}</span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-gray-200">
              <div
                className={`h-full ${profile.recruiting_score >= 75 ? 'bg-red-500' : profile.recruiting_score >= 55 ? 'bg-yellow-500' : 'bg-gray-400'}`}
                style={{ width: `${profile.recruiting_score}%` }}
              />
            </div>
          </div>

          {/* Signals Badge */}
          <div className="mt-3 text-sm text-gray-700">
            <span className="font-medium">Detected Signals:</span> {totalSignals}
          </div>
        </div>

        <div className="flex gap-2">
          <button
            onClick={onViewDetails}
            className="rounded bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
          >
            View Details
          </button>
          <button
            onClick={onImportToCRM}
            className="rounded bg-green-600 px-4 py-2 text-sm font-medium text-white hover:bg-green-700"
          >
            Import to CRM
          </button>
        </div>
      </div>
    </div>
  )
}

function ProfileDetailModal({
  profile,
  onClose,
  onImportToCRM,
}: {
  profile: RealtorProfile
  onClose: () => void
  onImportToCRM: () => void
}) {
  const outreachMessage = generateOutreachMessage(profile)

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50 p-4">
      <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-lg bg-white p-6">
        <div className="mb-4 flex items-start justify-between">
          <div>
            <h2 className="text-xl font-semibold text-gray-900">{profile.name}</h2>
            <p className="text-sm text-gray-500">
              {profile.title} @ {profile.company}
            </p>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600">
            <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Recruiting Score */}
        <div className="mb-6 rounded-lg bg-gray-50 p-4">
          <div className="mb-2 text-sm font-medium text-gray-600">Recruiting Score</div>
          <div className="flex items-center gap-3">
            <span className="text-3xl font-bold text-gray-900">{profile.recruiting_score}</span>
            <div className="flex-1">
              <div className="h-3 overflow-hidden rounded-full bg-gray-200">
                <div
                  className={`h-full ${profile.recruiting_score >= 75 ? 'bg-red-500' : profile.recruiting_score >= 55 ? 'bg-yellow-500' : 'bg-gray-400'}`}
                  style={{ width: `${profile.recruiting_score}%` }}
                />
              </div>
            </div>
          </div>
        </div>

        {/* Detected Signals */}
        <div className="mb-6">
          <h3 className="mb-3 text-sm font-semibold text-gray-900">Detected Recruiting Signals</h3>
          <div className="space-y-3">
            {Object.entries(profile.signals).map(([key, signals]) =>
              signals.length > 0 ? (
                <div key={key} className="rounded-lg border border-blue-200 bg-blue-50 p-3">
                  <div className="mb-2 text-sm font-medium capitalize text-blue-900">
                    {key.replace('_', ' ')} ({signals.length})
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {signals.map((signal, i) => (
                      <span key={i} className="rounded bg-blue-100 px-2 py-1 text-xs text-blue-700">
                        "{signal}"
                      </span>
                    ))}
                  </div>
                </div>
              ) : null
            )}
          </div>
        </div>

        {/* Recommended Approach */}
        <div className="mb-6 rounded-lg border border-green-200 bg-green-50 p-4">
          <h3 className="mb-2 text-sm font-semibold text-green-900">Recommended Approach</h3>
          <p className="text-sm text-green-800">{profile.recommended_approach}</p>
        </div>

        {/* Talking Points */}
        <div className="mb-6 rounded-lg border border-purple-200 bg-purple-50 p-4">
          <h3 className="mb-3 text-sm font-semibold text-purple-900">Key Talking Points</h3>
          <ul className="space-y-2">
            {profile.talking_points.map((point, i) => (
              <li key={i} className="flex items-start gap-2 text-sm text-purple-800">
                <span className="text-purple-600">•</span>
                <span>{point}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* Suggested Outreach Message */}
        <div className="mb-6 rounded-lg border border-gray-200 bg-white p-4">
          <div className="mb-2 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-gray-900">Suggested LinkedIn Message</h3>
            <button
              onClick={() => navigator.clipboard.writeText(outreachMessage)}
              className="rounded bg-blue-600 px-3 py-1 text-xs font-medium text-white hover:bg-blue-700"
            >
              Copy
            </button>
          </div>
          <div className="whitespace-pre-wrap rounded bg-gray-50 p-3 text-sm text-gray-700">
            {outreachMessage}
          </div>
        </div>

        {/* Actions */}
        <div className="flex gap-3">
          <button
            onClick={onImportToCRM}
            className="flex-1 rounded-lg bg-green-600 px-4 py-2 font-medium text-white hover:bg-green-700"
          >
            Import to CRM
          </button>
          <button
            onClick={onClose}
            className="rounded-lg border border-gray-300 px-4 py-2 font-medium text-gray-700 hover:bg-gray-50"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  )
}

function generateOutreachMessage(profile: RealtorProfile): string {
  const hasProduction = profile.signals.production.length > 0
  const hasDissatisfaction = profile.signals.dissatisfaction.length > 0
  const hasGrowth = profile.signals.growth_mindset.length > 0
  const hasTech = profile.signals.tech_savvy.length > 0

  let message = `Hi ${profile.name},\n\n`

  if (hasProduction) {
    message += `I noticed your impressive production in the ${profile.location} market. `
  } else {
    message += `I came across your profile and was impressed by your work in ${profile.location}. `
  }

  if (hasDissatisfaction) {
    message += `I work with agents who are looking to take their business to the next level with better support and technology. `
  } else if (hasGrowth) {
    message += `I work with growth-minded agents who are scaling their business and building long-term wealth. `
  } else if (hasTech) {
    message += `I work with tech-savvy agents who want to leverage the latest tools and systems. `
  } else {
    message += `I'd love to connect and share some insights about our market. `
  }

  message += `\n\nWould you be open to a brief conversation? I think you'd find value in learning about some opportunities that align with where you're heading.\n\n`
  message += `Best,\nAnne Metthe\neXp Realty | NH Seacoast`

  return message
}
