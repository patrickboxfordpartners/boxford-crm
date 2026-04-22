'use client'

import { useState, useEffect, useRef } from 'react'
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
  const [comments, setComments] = useState<Array<{ id: string; comment: string; section: string | null; from_client: boolean; created_at: string }>>([])
  const [newComment, setNewComment] = useState('')
  const [commentSending, setCommentSending] = useState(false)
  const [documents, setDocuments] = useState<Array<{ id: string; file_name: string; file_type: string; file_size_bytes: number; uploaded_at: string }>>([])
  const [uploading, setUploading] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)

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
    fetch(`/api/portal/comments?token=${token}`).then(r => r.json()).then(d => setComments(d.comments || []))
    fetch(`/api/portal/documents?token=${token}`).then(r => r.json()).then(d => setDocuments(d.documents || []))
  }, [token])

  async function submitComment() {
    if (!newComment.trim()) return
    setCommentSending(true)
    const res = await fetch(`/api/portal/comments?token=${token}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ comment: newComment.trim() }),
    })
    const d = await res.json()
    if (d.comment) { setComments(prev => [...prev, d.comment]); setNewComment('') }
    setCommentSending(false)
  }

  async function uploadFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    if (file.size > 5 * 1024 * 1024) { alert('Max file size is 5MB'); return }
    setUploading(true)
    const reader = new FileReader()
    reader.onload = async ev => {
      const base64 = (ev.target?.result as string).split(',')[1]
      const res = await fetch(`/api/portal/documents?token=${token}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ file_name: file.name, file_type: file.type, file_size_bytes: file.size, content_base64: base64 }),
      })
      const d = await res.json()
      if (d.document) setDocuments(prev => [d.document, ...prev])
      setUploading(false)
    }
    reader.readAsDataURL(file)
  }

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

      {/* Comments */}
      <div className="space-y-3">
        <h3 className="text-sm font-medium text-gray-700 uppercase tracking-wide">Messages</h3>
        {comments.length > 0 && (
          <div className="space-y-2">
            {comments.map(c => (
              <div key={c.id} className={`rounded-lg p-3 text-sm ${c.from_client ? 'bg-blue-50 border border-blue-100 ml-6' : 'bg-gray-50 border border-gray-200 mr-6'}`}>
                <p className="text-gray-800">{c.comment}</p>
                <p className="text-xs text-gray-400 mt-1">{c.from_client ? 'You' : 'Boxford'} · {formatDate(c.created_at)}</p>
              </div>
            ))}
          </div>
        )}
        <div className="flex gap-2">
          <textarea
            value={newComment}
            onChange={e => setNewComment(e.target.value)}
            placeholder="Leave a message or question..."
            rows={2}
            className="flex-1 px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-300 resize-none"
          />
          <button
            onClick={submitComment}
            disabled={commentSending || !newComment.trim()}
            className="px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50 self-end"
          >
            {commentSending ? '...' : 'Send'}
          </button>
        </div>
      </div>

      {/* Document upload */}
      <div className="space-y-3">
        <h3 className="text-sm font-medium text-gray-700 uppercase tracking-wide">Documents</h3>
        {documents.length > 0 && (
          <div className="space-y-2">
            {documents.map(d => (
              <div key={d.id} className="flex items-center gap-3 p-3 rounded-lg border border-gray-200 bg-gray-50">
                <div className="h-8 w-8 rounded bg-blue-100 flex items-center justify-center text-xs font-bold text-blue-700">
                  {d.file_name.split('.').pop()?.toUpperCase().slice(0, 3) || 'DOC'}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-gray-800 truncate">{d.file_name}</p>
                  <p className="text-xs text-gray-400">{d.file_size_bytes ? `${Math.round(d.file_size_bytes / 1024)}KB` : ''} · {formatDate(d.uploaded_at)}</p>
                </div>
              </div>
            ))}
          </div>
        )}
        <div>
          <input ref={fileInputRef} type="file" className="hidden" onChange={uploadFile} accept=".pdf,.doc,.docx,.png,.jpg,.jpeg,.txt" />
          <button
            onClick={() => fileInputRef.current?.click()}
            disabled={uploading}
            className="px-4 py-2 text-sm font-medium rounded-lg border border-gray-200 hover:bg-gray-50 disabled:opacity-50 transition-colors"
          >
            {uploading ? 'Uploading...' : '+ Upload Document'}
          </button>
          <p className="text-xs text-gray-400 mt-1">PDF, Word, images up to 5MB</p>
        </div>
      </div>
    </div>
  )
}
