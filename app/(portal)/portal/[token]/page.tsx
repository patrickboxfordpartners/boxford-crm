'use client'

import { useState, useEffect } from 'react'
import { useParams } from 'next/navigation'

interface PipelineItem {
  id: string
  stage: string
  dealName: string
  dealValue: number | null
  closeDate: string | null
  probability: number | null
  nextAction: string | null
}

interface Activity {
  id: string
  type: string
  description: string
  date: string
}

interface PortalData {
  contact: {
    name: string
    email: string
    company: string
    workspace: string
    status: string
    nextAction: string | null
    nextActionDate: string | null
  }
  pipeline: PipelineItem[]
  activities: Activity[]
}

const STAGE_ORDER = ['lead', 'qualified', 'proposal', 'negotiation', 'closed']

const STAGE_LABELS: Record<string, string> = {
  lead: 'Lead',
  qualified: 'Qualified',
  proposal: 'Proposal',
  negotiation: 'Negotiation',
  closed: 'Closed',
}

function formatDate(iso: string | null): string {
  if (!iso) return '-'
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}

function StageIndicator({ currentStage }: { currentStage: string }) {
  const currentIdx = STAGE_ORDER.indexOf(currentStage)

  return (
    <div className="flex items-center gap-1">
      {STAGE_ORDER.map((stage, i) => {
        const isActive = i <= currentIdx
        const isCurrent = i === currentIdx
        return (
          <div key={stage} className="flex items-center gap-1">
            <div className="flex flex-col items-center">
              <div
                className={`h-3 w-3 rounded-full border-2 ${
                  isCurrent
                    ? 'bg-blue-600 border-blue-600'
                    : isActive
                    ? 'bg-blue-400 border-blue-400'
                    : 'bg-white border-gray-300'
                }`}
              />
              <span className={`text-[10px] mt-1 ${isCurrent ? 'font-semibold text-blue-700' : 'text-gray-400'}`}>
                {STAGE_LABELS[stage] || stage}
              </span>
            </div>
            {i < STAGE_ORDER.length - 1 && (
              <div className={`h-0.5 w-6 mb-4 ${i < currentIdx ? 'bg-blue-400' : 'bg-gray-200'}`} />
            )}
          </div>
        )
      })}
    </div>
  )
}

function ActivityIcon({ type }: { type: string }) {
  const colors: Record<string, string> = {
    call: 'bg-green-100 text-green-700',
    email: 'bg-blue-100 text-blue-700',
    meeting: 'bg-purple-100 text-purple-700',
    note: 'bg-gray-100 text-gray-600',
    system: 'bg-amber-100 text-amber-700',
  }
  const cls = colors[type] || colors.system
  return (
    <span className={`inline-flex items-center justify-center h-6 w-6 rounded-full text-[10px] font-medium ${cls}`}>
      {type.charAt(0).toUpperCase()}
    </span>
  )
}

export default function PortalPage() {
  const { token } = useParams<{ token: string }>()
  const [data, setData] = useState<PortalData | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    async function load() {
      try {
        const res = await fetch(`/api/portal/${token}`)
        if (!res.ok) {
          const body = await res.json().catch(() => ({ error: `${res.status}` }))
          setError(body.error || 'Unable to load portal')
          return
        }
        setData(await res.json())
      } catch {
        setError('Unable to connect')
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [token])

  if (loading) {
    return <div className="text-center py-20 text-gray-400">Loading your portal...</div>
  }

  if (error) {
    return (
      <div className="text-center py-20">
        <h2 className="text-lg font-medium text-gray-700 mb-2">Access Denied</h2>
        <p className="text-sm text-gray-500">{error}</p>
      </div>
    )
  }

  if (!data) return null

  const { contact, pipeline, activities } = data

  return (
    <div className="space-y-8">
      {/* Contact overview */}
      <div>
        <h2 className="text-2xl font-semibold text-gray-900">Welcome, {contact.name}</h2>
        <p className="text-sm text-gray-500 mt-1">
          {contact.company && `${contact.company} \u00b7 `}{contact.workspace}
        </p>
      </div>

      {/* Next action */}
      {contact.nextAction && (
        <div className="rounded-lg bg-blue-50 border border-blue-100 p-4">
          <p className="text-xs font-medium text-blue-700 mb-1">Next Action</p>
          <p className="text-sm text-blue-900">{contact.nextAction}</p>
          {contact.nextActionDate && (
            <p className="text-xs text-blue-600 mt-1">Due: {formatDate(contact.nextActionDate)}</p>
          )}
        </div>
      )}

      {/* Pipeline */}
      {pipeline.length > 0 && (
        <div className="space-y-4">
          <h3 className="text-sm font-medium text-gray-700 uppercase tracking-wide">Pipeline</h3>
          {pipeline.map((item) => (
            <div key={item.id} className="rounded-lg border border-gray-200 p-5 space-y-4">
              <div className="flex items-start justify-between">
                <div>
                  <p className="font-medium text-gray-900">{item.dealName}</p>
                  {item.dealValue && (
                    <p className="text-sm text-gray-500">${item.dealValue.toLocaleString()}</p>
                  )}
                </div>
                {item.closeDate && (
                  <p className="text-xs text-gray-400">Est. close: {formatDate(item.closeDate)}</p>
                )}
              </div>
              <StageIndicator currentStage={item.stage} />
              {item.nextAction && (
                <p className="text-xs text-gray-500">
                  <span className="font-medium">Next:</span> {item.nextAction}
                </p>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Activity timeline */}
      {activities.length > 0 && (
        <div className="space-y-3">
          <h3 className="text-sm font-medium text-gray-700 uppercase tracking-wide">Recent Activity</h3>
          <div className="space-y-3">
            {activities.map((activity) => (
              <div key={activity.id} className="flex items-start gap-3">
                <ActivityIcon type={activity.type} />
                <div className="min-w-0 flex-1">
                  <p className="text-sm text-gray-800">{activity.description}</p>
                  <p className="text-xs text-gray-400 mt-0.5">{formatDate(activity.date)}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {pipeline.length === 0 && activities.length === 0 && (
        <div className="text-center py-12">
          <p className="text-sm text-gray-500">No activity yet. Check back soon.</p>
        </div>
      )}
    </div>
  )
}
