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

interface Invoice {
  id: string
  invoiceNumber: string
  title: string
  status: string
  totalCents: number
  issuedDate: string
  dueDate: string | null
  paidDate: string | null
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
  invoices: Invoice[]
  calcomUrl: string
}

const STAGE_ORDER = ['lead', 'qualified', 'proposal', 'negotiation', 'closed']
const STAGE_LABELS: Record<string, string> = {
  lead: 'Lead',
  qualified: 'Qualified',
  proposal: 'Proposal',
  negotiation: 'Negotiation',
  closed: 'Closed',
}

function fmt(iso: string | null): string {
  if (!iso) return '—'
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}

function fmtMoney(cents: number): string {
  return (cents / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 0, maximumFractionDigits: 0 })
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <div
      className="text-[10px] font-semibold uppercase tracking-widest mb-4"
      style={{ color: '#94a3b8' }}
    >
      {children}
    </div>
  )
}

function Card({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return (
    <div
      className={`rounded-lg ${className}`}
      style={{ backgroundColor: '#ffffff', border: '1px solid #e2e8f0' }}
    >
      {children}
    </div>
  )
}

function EngagementTracker({ currentStage }: { currentStage: string }) {
  const currentIdx = STAGE_ORDER.indexOf(currentStage)
  return (
    <div className="flex items-start gap-0 w-full">
      {STAGE_ORDER.map((stage, i) => {
        const done = i < currentIdx
        const active = i === currentIdx
        const pct = done ? 100 : active ? 50 : 0
        return (
          <div key={stage} className="flex-1 flex flex-col items-center gap-2">
            <div className="w-full flex items-center">
              {i > 0 && (
                <div className="flex-1 h-0.5" style={{ backgroundColor: done ? '#1e3a5f' : '#e2e8f0' }} />
              )}
              <div
                className="h-3 w-3 rounded-full shrink-0 flex items-center justify-center"
                style={{
                  backgroundColor: active ? '#1e3a5f' : done ? '#1e3a5f' : '#ffffff',
                  border: `2px solid ${active || done ? '#1e3a5f' : '#cbd5e1'}`,
                  boxShadow: active ? '0 0 0 3px rgba(30,58,95,0.12)' : 'none',
                }}
              >
                {done && (
                  <svg className="h-1.5 w-1.5 text-white fill-current" viewBox="0 0 8 8">
                    <path d="M1.5 4L3.5 6L6.5 2" stroke="white" strokeWidth="1.5" fill="none" strokeLinecap="round" />
                  </svg>
                )}
              </div>
              {i < STAGE_ORDER.length - 1 && (
                <div className="flex-1 h-0.5" style={{ backgroundColor: active ? '#e2e8f0' : done ? '#1e3a5f' : '#e2e8f0' }} />
              )}
            </div>
            <span
              className="text-[10px] font-medium text-center leading-tight"
              style={{ color: active ? '#1e3a5f' : done ? '#64748b' : '#94a3b8' }}
            >
              {STAGE_LABELS[stage]}
            </span>
            {active && (
              <span
                className="text-[9px] font-semibold uppercase tracking-wide px-1.5 py-0.5 rounded"
                style={{ backgroundColor: '#eff6ff', color: '#1e40af' }}
              >
                Current
              </span>
            )}
          </div>
        )
      })}
    </div>
  )
}

const ACTIVITY_LABELS: Record<string, { label: string; bg: string; color: string }> = {
  call:    { label: 'Call',    bg: '#f0fdf4', color: '#15803d' },
  email:   { label: 'Email',   bg: '#eff6ff', color: '#1d4ed8' },
  meeting: { label: 'Mtg',     bg: '#faf5ff', color: '#7e22ce' },
  note:    { label: 'Note',    bg: '#f8fafc', color: '#475569' },
  system:  { label: 'Sys',     bg: '#fefce8', color: '#a16207' },
}

function ActivityDot({ type }: { type: string }) {
  const meta = ACTIVITY_LABELS[type] ?? ACTIVITY_LABELS.system
  return (
    <span
      className="inline-flex items-center justify-center h-6 w-6 rounded text-[9px] font-bold shrink-0"
      style={{ backgroundColor: meta.bg, color: meta.color }}
    >
      {meta.label.slice(0, 3).toUpperCase()}
    </span>
  )
}

const STATUS_STYLE: Record<string, { bg: string; color: string; label: string }> = {
  paid:    { bg: '#f0fdf4', color: '#15803d', label: 'Paid' },
  sent:    { bg: '#eff6ff', color: '#1d4ed8', label: 'Sent' },
  viewed:  { bg: '#faf5ff', color: '#7e22ce', label: 'Viewed' },
  overdue: { bg: '#fef2f2', color: '#dc2626', label: 'Overdue' },
  draft:   { bg: '#f8fafc', color: '#64748b', label: 'Draft' },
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
    return (
      <div className="flex flex-col items-center justify-center py-24 gap-4">
        <div
          className="h-8 w-8 rounded-full border-2 border-t-transparent animate-spin"
          style={{ borderColor: '#1e3a5f', borderTopColor: 'transparent' }}
        />
        <p className="text-sm" style={{ color: '#94a3b8' }}>Loading your portal...</p>
      </div>
    )
  }

  if (error) {
    return (
      <div className="flex flex-col items-center justify-center py-24 gap-3">
        <div
          className="h-12 w-12 rounded-full flex items-center justify-center text-xl"
          style={{ backgroundColor: '#fef2f2', color: '#dc2626' }}
        >
          &#33;
        </div>
        <h2 className="text-base font-semibold" style={{ color: '#0f172a' }}>Access Denied</h2>
        <p className="text-sm" style={{ color: '#64748b' }}>{error}</p>
      </div>
    )
  }

  if (!data) return null

  const { contact, pipeline, activities, invoices, calcomUrl } = data

  const totalBilled = invoices.reduce((s, i) => s + i.totalCents, 0)
  const totalPaid = invoices.filter(i => i.status === 'paid').reduce((s, i) => s + i.totalCents, 0)
  const totalOutstanding = invoices.filter(i => i.status !== 'paid' && i.status !== 'draft').reduce((s, i) => s + i.totalCents, 0)

  return (
    <div className="space-y-10">

      {/* Hero header */}
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight" style={{ color: '#0f172a' }}>
            Welcome back, {contact.name.split(' ')[0]}.
          </h1>
          <p className="text-sm mt-1" style={{ color: '#64748b' }}>
            {contact.company && <span>{contact.company}&ensp;&middot;&ensp;</span>}
            <span>Engagement managed by Boxford Partners</span>
          </p>
        </div>
        {contact.status && (
          <span
            className="text-[10px] font-semibold uppercase tracking-widest px-3 py-1.5 rounded"
            style={{ backgroundColor: '#f1f5f9', color: '#475569' }}
          >
            {contact.status}
          </span>
        )}
      </div>

      {/* Next action callout */}
      {contact.nextAction && (
        <div
          className="rounded-lg p-5 flex items-start gap-4"
          style={{ backgroundColor: '#f0f7ff', border: '1px solid #bfdbfe' }}
        >
          <div
            className="h-8 w-8 rounded flex items-center justify-center text-white text-sm shrink-0 font-bold"
            style={{ backgroundColor: '#1e3a5f' }}
          >
            →
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest mb-1" style={{ color: '#1d4ed8' }}>
              Next Step
            </p>
            <p className="text-sm font-medium" style={{ color: '#0f172a' }}>{contact.nextAction}</p>
            {contact.nextActionDate && (
              <p className="text-xs mt-1" style={{ color: '#3b82f6' }}>
                Due {fmt(contact.nextActionDate)}
              </p>
            )}
          </div>
        </div>
      )}

      {/* Engagement tracker */}
      {pipeline.length > 0 && (
        <div className="space-y-4">
          <SectionLabel>Engagement Status</SectionLabel>
          {pipeline.map((item) => (
            <Card key={item.id}>
              <div className="p-6 space-y-6">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="font-semibold text-base" style={{ color: '#0f172a' }}>{item.dealName}</p>
                    {item.dealValue && (
                      <p className="text-sm mt-0.5" style={{ color: '#64748b' }}>
                        Engagement value: <span className="font-semibold" style={{ color: '#0f172a' }}>{fmtMoney(item.dealValue * 100)}</span>
                      </p>
                    )}
                  </div>
                  {item.closeDate && (
                    <div className="text-right shrink-0">
                      <p className="text-[10px] uppercase tracking-widest font-semibold" style={{ color: '#94a3b8' }}>Est. Completion</p>
                      <p className="text-sm font-medium mt-0.5" style={{ color: '#475569' }}>{fmt(item.closeDate)}</p>
                    </div>
                  )}
                </div>
                <EngagementTracker currentStage={item.stage} />
                {item.nextAction && (
                  <div
                    className="rounded px-4 py-3 text-sm"
                    style={{ backgroundColor: '#f8fafc', border: '1px solid #e2e8f0' }}
                  >
                    <span className="font-medium" style={{ color: '#475569' }}>Upcoming: </span>
                    <span style={{ color: '#0f172a' }}>{item.nextAction}</span>
                  </div>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Financial summary */}
      {invoices.length > 0 && (
        <div className="space-y-4">
          <SectionLabel>Financial Summary</SectionLabel>

          <div className="grid grid-cols-3 gap-4">
            {[
              { label: 'Total Billed', value: fmtMoney(totalBilled), accent: '#0f172a' },
              { label: 'Amount Paid',  value: fmtMoney(totalPaid),   accent: '#15803d' },
              { label: 'Outstanding',  value: fmtMoney(totalOutstanding), accent: totalOutstanding > 0 ? '#dc2626' : '#15803d' },
            ].map(({ label, value, accent }) => (
              <Card key={label} className="p-5">
                <p className="text-[10px] font-semibold uppercase tracking-widest" style={{ color: '#94a3b8' }}>{label}</p>
                <p className="text-2xl font-bold mt-1 tabular-nums" style={{ color: accent }}>{value}</p>
              </Card>
            ))}
          </div>

          <Card>
            <div className="divide-y" style={{ borderColor: '#f1f5f9' }}>
              {invoices.map((inv, i) => {
                const st = STATUS_STYLE[inv.status] ?? { bg: '#f8fafc', color: '#64748b', label: inv.status }
                const isOverdue = inv.status !== 'paid' && inv.dueDate && new Date(inv.dueDate) < new Date()
                return (
                  <div
                    key={inv.id}
                    className="px-6 py-4 flex items-center gap-6"
                    style={isOverdue ? { backgroundColor: '#fef9f9' } : {}}
                  >
                    <div className="w-24 shrink-0">
                      <p className="text-xs font-mono" style={{ color: '#94a3b8' }}>{inv.invoiceNumber}</p>
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium truncate" style={{ color: '#0f172a' }}>{inv.title}</p>
                      <p className="text-xs mt-0.5" style={{ color: '#94a3b8' }}>
                        Issued {fmt(inv.issuedDate)}
                        {inv.dueDate && <>&ensp;&middot;&ensp;Due {fmt(inv.dueDate)}</>}
                        {inv.paidDate && <>&ensp;&middot;&ensp;Paid {fmt(inv.paidDate)}</>}
                      </p>
                    </div>
                    <div className="flex items-center gap-4 shrink-0">
                      <p className="text-sm font-bold tabular-nums" style={{ color: '#0f172a' }}>
                        {fmtMoney(inv.totalCents)}
                      </p>
                      <span
                        className="text-[10px] font-semibold uppercase tracking-wide px-2.5 py-1 rounded"
                        style={{ backgroundColor: st.bg, color: st.color }}
                      >
                        {st.label}
                      </span>
                    </div>
                  </div>
                )
              })}
            </div>
          </Card>
        </div>
      )}

      {/* Schedule a call */}
      <Card className="p-7 flex items-center justify-between gap-6">
        <div>
          <p className="font-semibold text-base" style={{ color: '#0f172a' }}>Schedule a call</p>
          <p className="text-sm mt-1" style={{ color: '#64748b' }}>
            Book time directly on the Boxford Partners calendar at your convenience.
          </p>
        </div>
        <a
          href={calcomUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="shrink-0 px-5 py-2.5 rounded text-sm font-semibold text-white transition-opacity hover:opacity-90"
          style={{ backgroundColor: '#1e3a5f' }}
        >
          Book a Call
        </a>
      </Card>

      {/* Activity timeline */}
      {activities.length > 0 && (
        <div className="space-y-4">
          <SectionLabel>Activity Log</SectionLabel>
          <Card>
            <div className="divide-y" style={{ borderColor: '#f1f5f9' }}>
              {activities.map((activity) => (
                <div key={activity.id} className="px-6 py-4 flex items-start gap-4">
                  <ActivityDot type={activity.type} />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm" style={{ color: '#0f172a' }}>{activity.description}</p>
                    <p className="text-xs mt-0.5" style={{ color: '#94a3b8' }}>{fmt(activity.date)}</p>
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}

      {/* Messages */}
      <div className="space-y-4">
        <SectionLabel>Messages</SectionLabel>
        <Card>
          <div className="p-6 space-y-4">
            {comments.length > 0 && (
              <div className="space-y-3">
                {comments.map(c => (
                  <div
                    key={c.id}
                    className={`rounded-lg px-4 py-3 ${c.from_client ? 'ml-8' : 'mr-8'}`}
                    style={c.from_client
                      ? { backgroundColor: '#eff6ff', border: '1px solid #bfdbfe' }
                      : { backgroundColor: '#f8fafc', border: '1px solid #e2e8f0' }
                    }
                  >
                    <p className="text-sm" style={{ color: '#0f172a' }}>{c.comment}</p>
                    <p className="text-xs mt-1.5" style={{ color: '#94a3b8' }}>
                      {c.from_client ? 'You' : 'Boxford Partners'}&ensp;&middot;&ensp;{fmt(c.created_at)}
                    </p>
                  </div>
                ))}
              </div>
            )}
            <div className="flex gap-3 pt-2" style={comments.length > 0 ? { borderTop: '1px solid #f1f5f9' } : {}}>
              <textarea
                value={newComment}
                onChange={e => setNewComment(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter' && e.metaKey) submitComment() }}
                placeholder="Leave a message or ask a question..."
                rows={2}
                className="flex-1 px-4 py-3 text-sm rounded resize-none focus:outline-none focus:ring-2"
                style={{
                  backgroundColor: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  color: '#0f172a',
                  // @ts-expect-error css var
                  '--tw-ring-color': '#93c5fd',
                }}
              />
              <button
                onClick={submitComment}
                disabled={commentSending || !newComment.trim()}
                className="px-5 py-2.5 text-sm font-semibold rounded text-white self-end transition-opacity hover:opacity-90 disabled:opacity-40"
                style={{ backgroundColor: '#1e3a5f' }}
              >
                {commentSending ? 'Sending...' : 'Send'}
              </button>
            </div>
          </div>
        </Card>
      </div>

      {/* Documents */}
      <div className="space-y-4">
        <SectionLabel>Documents</SectionLabel>
        <Card>
          <div className="p-6 space-y-4">
            {documents.length > 0 && (
              <div className="divide-y" style={{ borderColor: '#f1f5f9' }}>
                {documents.map(d => {
                  const ext = d.file_name.split('.').pop()?.toUpperCase().slice(0, 4) || 'DOC'
                  return (
                    <div key={d.id} className="flex items-center gap-4 py-3 first:pt-0 last:pb-0">
                      <div
                        className="h-9 w-9 rounded flex items-center justify-center text-[10px] font-bold shrink-0"
                        style={{ backgroundColor: '#eff6ff', color: '#1d4ed8' }}
                      >
                        {ext}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium truncate" style={{ color: '#0f172a' }}>{d.file_name}</p>
                        <p className="text-xs mt-0.5" style={{ color: '#94a3b8' }}>
                          {d.file_size_bytes ? `${Math.round(d.file_size_bytes / 1024)} KB` : ''}&ensp;&middot;&ensp;{fmt(d.uploaded_at)}
                        </p>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
            <div className={documents.length > 0 ? 'pt-3 border-t' : ''} style={{ borderColor: '#f1f5f9' }}>
              <input ref={fileInputRef} type="file" className="hidden" onChange={uploadFile} accept=".pdf,.doc,.docx,.png,.jpg,.jpeg,.txt" />
              <button
                onClick={() => fileInputRef.current?.click()}
                disabled={uploading}
                className="text-sm font-medium px-4 py-2 rounded transition-colors disabled:opacity-40"
                style={{ backgroundColor: '#f1f5f9', color: '#475569', border: '1px solid #e2e8f0' }}
              >
                {uploading ? 'Uploading...' : '+ Upload Document'}
              </button>
              <p className="text-xs mt-1.5" style={{ color: '#94a3b8' }}>PDF, Word, images up to 5MB</p>
            </div>
          </div>
        </Card>
      </div>

      {pipeline.length === 0 && activities.length === 0 && invoices.length === 0 && (
        <div className="flex flex-col items-center justify-center py-16 gap-2">
          <p className="text-sm font-medium" style={{ color: '#475569' }}>No activity on file yet.</p>
          <p className="text-xs" style={{ color: '#94a3b8' }}>Check back soon or send us a message above.</p>
        </div>
      )}
    </div>
  )
}
