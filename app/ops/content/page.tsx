'use client'

import { useState, useEffect, useCallback } from 'react'

interface ContentDraft {
  id: string
  source: string
  type: string
  title: string | null
  body: string
  status: string
  metadata: Record<string, unknown>
  created_at: string
  updated_at: string
}

const SOURCE_LABELS: Record<string, string> = {
  'market-signals': 'Market Signals',
  'reviewsniper': 'ReviewSniper',
  'roundtaible': 'RoundtAIble',
}

const TYPE_LABELS: Record<string, string> = {
  linkedin: 'LinkedIn',
  newsletter: 'Newsletter',
  blog: 'Blog Post',
}

const STATUS_STYLES: Record<string, string> = {
  draft: 'bg-amber-900/30 text-amber-400 border-amber-800',
  approved: 'bg-emerald-900/30 text-emerald-400 border-emerald-800',
  rejected: 'bg-red-900/30 text-red-400 border-red-800',
  published: 'bg-blue-900/30 text-blue-400 border-blue-800',
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
}

export default function ContentPage() {
  const [drafts, setDrafts] = useState<ContentDraft[]>([])
  const [filter, setFilter] = useState<string>('')
  const [loading, setLoading] = useState(true)
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [updating, setUpdating] = useState<string | null>(null)

  const fetchDrafts = useCallback(async () => {
    try {
      const params = new URLSearchParams()
      if (filter) params.set('status', filter)
      const res = await fetch(`/api/ops/content?${params}`)
      if (!res.ok) throw new Error(`${res.status}`)
      const data = await res.json()
      setDrafts(data.drafts || [])
    } catch (e) {
      console.error('Content fetch failed:', e)
    } finally {
      setLoading(false)
    }
  }, [filter])

  useEffect(() => {
    setLoading(true)
    fetchDrafts()
  }, [fetchDrafts])

  async function updateStatus(id: string, status: 'approved' | 'rejected' | 'published') {
    setUpdating(id)
    try {
      const res = await fetch('/api/ops/content', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, status }),
      })
      if (!res.ok) throw new Error(`${res.status}`)
      // Update locally
      setDrafts(prev => prev.map(d => d.id === id ? { ...d, status } : d))
    } catch (e) {
      console.error('Update failed:', e)
    } finally {
      setUpdating(null)
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-[60vh]">
        <div className="text-gray-500">Loading content drafts...</div>
      </div>
    )
  }

  return (
    <div className="p-6 space-y-6 max-w-5xl mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-semibold text-gray-100">Content Drafts</h2>
        <div className="flex gap-1 bg-gray-900 rounded-lg p-1">
          {['', 'draft', 'approved', 'rejected', 'published'].map(s => (
            <button
              key={s}
              onClick={() => setFilter(s)}
              className={`px-3 py-1 text-xs rounded-md transition-colors ${
                filter === s
                  ? 'bg-gray-700 text-gray-100'
                  : 'text-gray-500 hover:text-gray-300'
              }`}
            >
              {s || 'All'}
            </button>
          ))}
        </div>
      </div>

      {/* Draft list */}
      {drafts.length === 0 ? (
        <div className="text-center py-16">
          <p className="text-gray-600">No content drafts{filter ? ` with status "${filter}"` : ''}.</p>
          <p className="text-sm text-gray-700 mt-1">
            Drafts are generated automatically by Inngest cron functions in market-signals.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {drafts.map(draft => {
            const isExpanded = expandedId === draft.id
            return (
              <div
                key={draft.id}
                className="rounded-lg border border-gray-800 bg-gray-900 overflow-hidden"
              >
                {/* Header row */}
                <button
                  onClick={() => setExpandedId(isExpanded ? null : draft.id)}
                  className="w-full px-5 py-4 flex items-start justify-between text-left hover:bg-gray-800/50 transition-colors"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-xs text-gray-500">
                        {SOURCE_LABELS[draft.source] || draft.source}
                      </span>
                      <span className="text-gray-700">/</span>
                      <span className="text-xs text-gray-500">
                        {TYPE_LABELS[draft.type] || draft.type}
                      </span>
                    </div>
                    <p className="font-medium text-gray-200 truncate">
                      {draft.title || 'Untitled draft'}
                    </p>
                    <p className="text-xs text-gray-600 mt-1">{formatDate(draft.created_at)}</p>
                  </div>
                  <span
                    className={`ml-3 flex-shrink-0 rounded border px-2 py-0.5 text-xs ${
                      STATUS_STYLES[draft.status] || 'bg-gray-800 text-gray-400 border-gray-700'
                    }`}
                  >
                    {draft.status}
                  </span>
                </button>

                {/* Expanded content */}
                {isExpanded && (
                  <div className="border-t border-gray-800 px-5 py-4 space-y-4">
                    <div className="bg-gray-950 rounded-lg p-4 max-h-96 overflow-y-auto">
                      <pre className="text-sm text-gray-300 whitespace-pre-wrap font-sans leading-relaxed">
                        {draft.body}
                      </pre>
                    </div>

                    {/* Actions */}
                    <div className="flex items-center gap-2">
                      {draft.status === 'draft' && (
                        <>
                          <button
                            onClick={() => updateStatus(draft.id, 'approved')}
                            disabled={updating === draft.id}
                            className="px-3 py-1.5 rounded-md bg-emerald-600 text-white text-xs font-medium hover:bg-emerald-500 disabled:opacity-50 transition-colors"
                          >
                            Approve
                          </button>
                          <button
                            onClick={() => updateStatus(draft.id, 'rejected')}
                            disabled={updating === draft.id}
                            className="px-3 py-1.5 rounded-md bg-red-600 text-white text-xs font-medium hover:bg-red-500 disabled:opacity-50 transition-colors"
                          >
                            Reject
                          </button>
                        </>
                      )}
                      {draft.status === 'approved' && (
                        <button
                          onClick={() => updateStatus(draft.id, 'published')}
                          disabled={updating === draft.id}
                          className="px-3 py-1.5 rounded-md bg-blue-600 text-white text-xs font-medium hover:bg-blue-500 disabled:opacity-50 transition-colors"
                        >
                          Mark Published
                        </button>
                      )}
                      <button
                        onClick={() => {
                          navigator.clipboard.writeText(draft.body)
                        }}
                        className="px-3 py-1.5 rounded-md bg-gray-700 text-gray-300 text-xs font-medium hover:bg-gray-600 transition-colors"
                      >
                        Copy to Clipboard
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
