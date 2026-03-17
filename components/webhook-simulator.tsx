'use client'

import { useState } from 'react'

interface WebhookEvent {
  type: 'review' | 'lead' | 'custom'
  payload: any
}

const samplePayloads = {
  review: {
    platform: 'google',
    rating: 5,
    review_text: 'Anne was incredibly responsive and helped us close in just 3 weeks during a competitive market. Highly recommend!',
    reviewer_name: 'John Smith',
    review_url: 'https://google.com/reviews/example',
    posted_at: new Date().toISOString(),
  },
  lead: {
    name: 'Test Buyer',
    email: 'test@example.com',
    phone: '(603) 555-0100',
    source: 'website',
    message: 'Interested in waterfront properties',
    budget_min: 800000,
    budget_max: 1200000,
    timeline: '3-6 months',
  },
}

export function WebhookSimulator() {
  const [eventType, setEventType] = useState<'review' | 'lead' | 'custom'>('review')
  const [payload, setPayload] = useState(JSON.stringify(samplePayloads.review, null, 2))
  const [endpoint, setEndpoint] = useState('/api/webhooks/reviews')
  const [response, setResponse] = useState<any>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  function handleEventTypeChange(type: 'review' | 'lead' | 'custom') {
    setEventType(type)
    if (type === 'review') {
      setPayload(JSON.stringify(samplePayloads.review, null, 2))
      setEndpoint('/api/webhooks/reviews')
    } else if (type === 'lead') {
      setPayload(JSON.stringify(samplePayloads.lead, null, 2))
      setEndpoint('/api/leads')
    } else {
      setPayload('{\n  "event": "custom",\n  "data": {}\n}')
    }
  }

  async function handleSubmit() {
    setLoading(true)
    setError(null)
    setResponse(null)

    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: payload,
      })

      const data = await res.json()

      if (!res.ok) {
        setError(`HTTP ${res.status}: ${data.error || res.statusText}`)
      } else {
        setResponse(data)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unknown error')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="space-y-6 p-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Webhook Simulator</h1>
        <p className="text-sm text-gray-500">
          Test agent workflows without real external events
        </p>
      </div>

      {/* Event Type Selection */}
      <div>
        <label className="mb-2 block text-sm font-medium text-gray-700">Event Type</label>
        <div className="flex gap-2">
          {(['review', 'lead', 'custom'] as const).map((type) => (
            <button
              key={type}
              onClick={() => handleEventTypeChange(type)}
              className={`rounded-lg px-4 py-2 text-sm font-medium ${
                eventType === type
                  ? 'bg-blue-100 text-blue-700'
                  : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
              }`}
            >
              {type.charAt(0).toUpperCase() + type.slice(1)}
            </button>
          ))}
        </div>
      </div>

      {/* Endpoint */}
      <div>
        <label className="mb-2 block text-sm font-medium text-gray-700">Endpoint</label>
        <input
          type="text"
          value={endpoint}
          onChange={(e) => setEndpoint(e.target.value)}
          className="w-full rounded-lg border border-gray-300 px-4 py-2 font-mono text-sm focus:border-blue-500 focus:outline-none"
        />
      </div>

      {/* Payload Editor */}
      <div>
        <label className="mb-2 block text-sm font-medium text-gray-700">Payload (JSON)</label>
        <textarea
          value={payload}
          onChange={(e) => setPayload(e.target.value)}
          className="w-full rounded-lg border border-gray-300 px-4 py-2 font-mono text-sm focus:border-blue-500 focus:outline-none"
          rows={15}
        />
      </div>

      {/* Actions */}
      <div className="flex items-center gap-3">
        <button
          onClick={handleSubmit}
          disabled={loading}
          className="rounded-lg bg-blue-600 px-6 py-2 font-medium text-white hover:bg-blue-700 disabled:opacity-50"
        >
          {loading ? 'Sending...' : 'Send Webhook'}
        </button>
        <button
          onClick={() => {
            setPayload(JSON.stringify(JSON.parse(payload), null, 2))
          }}
          className="rounded-lg border border-gray-300 px-6 py-2 font-medium text-gray-700 hover:bg-gray-50"
        >
          Format JSON
        </button>
      </div>

      {/* Response */}
      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-4">
          <div className="font-medium text-red-800">Error</div>
          <div className="mt-1 text-sm text-red-700">{error}</div>
        </div>
      )}

      {response && (
        <div className="rounded-lg border border-green-200 bg-green-50 p-4">
          <div className="mb-2 font-medium text-green-800">Success</div>
          <pre className="overflow-auto rounded bg-white p-3 text-sm text-gray-700">
            {JSON.stringify(response, null, 2)}
          </pre>

          {/* Pipeline Summary */}
          {response.pipeline && (
            <div className="mt-4 space-y-2">
              <div className="text-sm font-medium text-green-800">Pipeline Execution</div>
              <div className="grid grid-cols-2 gap-2 text-sm">
                {response.pipeline.execution_ids && (
                  <div>
                    <span className="text-green-700">Agents Triggered:</span>
                    <span className="ml-2 font-medium text-green-900">
                      {response.pipeline.execution_ids.length}
                    </span>
                  </div>
                )}
                {response.pipeline.handoff_ids && (
                  <div>
                    <span className="text-green-700">Handoffs Created:</span>
                    <span className="ml-2 font-medium text-green-900">
                      {response.pipeline.handoff_ids.length}
                    </span>
                  </div>
                )}
                {response.pipeline.sentiment !== undefined && (
                  <div>
                    <span className="text-green-700">Sentiment:</span>
                    <span className="ml-2 font-medium text-green-900">
                      {response.pipeline.sentiment.toFixed(2)}
                    </span>
                  </div>
                )}
                {response.pipeline.recommended_action && (
                  <div className="col-span-2">
                    <span className="text-green-700">Recommended Action:</span>
                    <span className="ml-2 font-medium text-green-900">
                      {response.pipeline.recommended_action}
                    </span>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Sample Payloads Reference */}
      <details className="rounded-lg border border-gray-200 p-4">
        <summary className="cursor-pointer font-medium text-gray-900">
          Sample Payloads Reference
        </summary>
        <div className="mt-4 space-y-4">
          <div>
            <div className="mb-1 text-sm font-medium text-gray-700">Review (Google)</div>
            <pre className="overflow-auto rounded bg-gray-50 p-3 text-xs text-gray-600">
              {JSON.stringify(samplePayloads.review, null, 2)}
            </pre>
          </div>
          <div>
            <div className="mb-1 text-sm font-medium text-gray-700">Lead (Form Submission)</div>
            <pre className="overflow-auto rounded bg-gray-50 p-3 text-xs text-gray-600">
              {JSON.stringify(samplePayloads.lead, null, 2)}
            </pre>
          </div>
        </div>
      </details>
    </div>
  )
}
