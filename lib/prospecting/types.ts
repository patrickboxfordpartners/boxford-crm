export interface Prospect {
  id: string
  companyName: string
  websiteUrl: string
  industry: string | null
  location: string | null
  contactName: string | null
  contactEmail: string | null
  contactTitle: string | null
  contactLinkedin: string | null
  status: 'active' | 'paused' | 'converted' | 'disqualified'
  monitorSignals: string[]
  lastAuditAt: string | null
  auditScore: number | null
  auditData: Record<string, unknown>
  screenshotB64: string | null
  prospectScore: number
  scoreRationale: string | null
  contactId: string | null
  pipelineItemId: string | null
  source: string
  tags: string[]
  notes: string | null
  metadata: Record<string, unknown>
  createdAt: string
  updatedAt: string
}

export interface SignalEvent {
  id: string
  prospectId: string
  signalType: 'job_posting' | 'news' | 'ad_spend' | 'bad_reviews' | 'site_change'
  title: string
  detail: string | null
  sourceUrl: string | null
  relevanceScore: number
  processed: boolean
  processedAt: string | null
  rawData: Record<string, unknown>
  createdAt: string
}

export interface OutreachItem {
  id: string
  prospectId: string
  signalEventId: string | null
  toEmail: string
  toName: string | null
  subject: string
  htmlBody: string
  textBody: string | null
  hasAuditPdf: boolean
  hasMockup: boolean
  status: 'pending' | 'approved' | 'edited' | 'skipped' | 'sent' | 'failed'
  reviewedAt: string | null
  editedBody: string | null
  editedSubject: string | null
  skipReason: string | null
  sentAt: string | null
  postmarkMessageId: string | null
  dripEnrolled: boolean
  dripSequence: string | null
  triggerSummary: string | null
  auditSummary: string | null
  createdAt: string
  updatedAt: string
}

export interface OutreachEngagement {
  id: string
  outreachId: string
  prospectId: string
  eventType: 'open' | 'click' | 'reply' | 'bounce' | 'spam_complaint'
  eventData: Record<string, unknown>
  notified: boolean
  createdAt: string
}

export interface ProspectWithSignals extends Prospect {
  signalCount: number
  latestSignal: string | null
}
