"use client"

import { savedContactResponsePatch } from '@/lib/contact-fields'
import { createContext, useContext, useState, useCallback, useEffect, useRef, type ReactNode } from "react"
import { useUser } from "@clerk/nextjs"
import { activityLogBody } from "@/lib/activity-request"

// ── Pipeline stage constants ───────────────────────────────────
export const PIPELINE_STAGES = ['lead', 'qualified', 'proposal', 'negotiation', 'closed'] as const

export type PipelineStage = typeof PIPELINE_STAGES[number]
export type Workspace = 'Real Estate' | 'Consulting' | 'Product' | 'GravitasIndex'
export type ContactType = 'lead' | 'client' | 'partner' | 'vendor' | 'other'
export type GravitasScore = 'opportunity' | 'noise' | 'reputation' | 'risk'
export type ContactStatus = 'active' | 'inactive' | 'closed'
export type ContactSource = 'website' | 'referral' | 'manual' | 'mailboxford' | 'import' | 'other'
export type ActivityType = 'call' | 'email' | 'sms' | 'meeting' | 'note' | 'system' | 'gravitas'

export interface Activity {
  id: string
  type: ActivityType
  description: string
  date: string
}

export interface Contact {
  id: string
  name: string
  email: string
  phone: string
  company: string
  title: string
  workspace: Workspace
  contactType: ContactType
  status: ContactStatus
  source: ContactSource
  tags: string[]
  notes: string
  metadata: Record<string, unknown>

  // GravitasIndex
  gravitasScore: GravitasScore | null
  gravitasSignals: Record<string, unknown>
  gravitasRationale: string
  gravitasScoredAt: string

  // Workflow
  nextAction: string
  nextActionDate: string
  lastActivityAt: string
  // Raw row timestamp bumped by every contacts PATCH (field edits included);
  // freshness arbitration compares it, lastActivityAt cannot see field edits.
  updatedAt: string
  createdAt: string

  activities: Activity[]

  // Frappe CRM fields
  annualRevenue?: string
  noOfEmployees?: string
  website?: string
  industry?: string
  communicationStatus?: 'open' | 'replied' | 'waiting' | 'resolved'
  lostReason?: string
  lostNotes?: string
  slaStatus?: 'fulfilled' | 'failed' | 'overdue' | 'none'
}

export interface StageLogEntry {
  id: string
  pipelineItemId: string
  contactId?: string
  fromStage?: string
  toStage: string
  changedAt: string
  changedBy?: string
  note?: string
}

export interface DealContact {
  id: string
  pipelineItemId: string
  contactId: string
  role: string
  isPrimary: boolean
  addedAt: string
  // joined
  name?: string
  email?: string
  title?: string
  company?: string
}

export interface SavedView {
  id: string
  name: string
  entityType: 'contacts' | 'pipeline' | 'tasks'
  filters: Record<string, unknown>
  columns: string[]
  sortBy?: string
  sortDir: 'asc' | 'desc'
  isPublic: boolean
  createdBy?: string
  createdAt: string
}

export interface PipelineItem {
  id: string
  contactId: string
  contactName: string
  workspace: Workspace
  stage: string
  dealName: string
  dealValue: number | null
  closeDate: string
  probability: number | null
  lastTouch: string
  nextAction: string
  gravitasScore: GravitasScore | null
  metadata: Record<string, unknown>
  createdAt: string

  // Frappe CRM fields
  lostReason?: string
  lostNotes?: string
  communicationStatus?: 'open' | 'replied' | 'waiting' | 'resolved'
  slaStatus?: 'fulfilled' | 'failed' | 'overdue' | 'none'
  stageLog?: StageLogEntry[]
  dealContacts?: DealContact[]
}

export interface Task {
  id: string
  description: string
  dueDate: string
  completed: boolean
  workspace?: Workspace
  linkedContactId?: string
  linkedContactName?: string
  priority?: 'low' | 'medium' | 'high'
  assignedTo?: string
  startDate?: string
  pipelineItemId?: string
}

export interface InboxItem {
  id: string
  fromName: string
  fromEmail: string
  fromPhone: string
  subject: string
  preview: string
  classification: GravitasScore
  recommendedAction: string
  handled: boolean
  date: string
  signals?: Record<string, unknown>
  rationale?: string
  fullText?: string
  contactId?: string
}

// ── DB row shapes (snake_case from Neon) ───────────────────────
interface DBActivity {
  id: string
  type: string
  description: string
  date: string | null
}

interface DBContact {
  id: string
  name: string
  email: string
  phone: string | null
  company: string | null
  title: string | null
  workspace: string
  contact_type: string
  status: string
  source: string | null
  tags: string[] | null
  notes: string | null
  metadata: Record<string, unknown> | null
  gravitas_score: string | null
  gravitas_signals: Record<string, unknown> | null
  gravitas_rationale: string | null
  gravitas_scored_at: string | null
  next_action: string | null
  next_action_date: string | null
  last_activity_at: string | null
  updated_at: string | null
  created_at: string | null
  activities: DBActivity[] | null
  // Frappe CRM fields
  annual_revenue: string | null
  no_of_employees: string | null
  website: string | null
  industry: string | null
  communication_status: string | null
  lost_reason: string | null
  lost_notes: string | null
  sla_status: string | null
}

interface DBPipelineItem {
  id: string
  contact_id: string
  contact_name: string | null
  workspace: string
  stage: string
  deal_name: string | null
  deal_value: number | null
  close_date: string | null
  probability: number | null
  last_touch: string | null
  next_action: string | null
  gravitas_score: string | null
  metadata: Record<string, unknown> | null
  created_at: string | null
}

interface DBTask {
  id: string
  workspace: string | null
  description: string
  due_date: string
  completed: boolean
  linked_contact_id: string | null
  linked_contact_name: string | null
  priority: string | null
  assigned_to: string | null
  start_date: string | null
  pipeline_item_id: string | null
}

interface DBInboxItem {
  id: string
  from_name: string | null
  from_email: string
  from_phone: string | null
  subject: string
  preview: string
  classification: string
  recommended_action: string
  handled: boolean
  date: string | null
  signals: Record<string, unknown> | null
  rationale: string | null
  full_text: string | null
  contact_id: string | null
}

// ── Mappers ────────────────────────────────────────────────────
function mapTask(t: DBTask): Task {
  return {
    id: t.id,
    description: t.description,
    dueDate: t.due_date ? String(t.due_date).split('T')[0] : '',
    completed: t.completed,
    workspace: t.workspace ? (t.workspace as Workspace) : undefined,
    linkedContactId: t.linked_contact_id || undefined,
    linkedContactName: t.linked_contact_name || undefined,
    priority: t.priority ? (t.priority as 'low' | 'medium' | 'high') : undefined,
    assignedTo: t.assigned_to || undefined,
    startDate: t.start_date ? String(t.start_date).split('T')[0] : undefined,
    pipelineItemId: t.pipeline_item_id || undefined,
  }
}

export function mapContact(c: DBContact): Contact {
  return {
    id: c.id,
    name: c.name,
    email: c.email,
    phone: c.phone || '',
    company: c.company || '',
    title: c.title || '',
    workspace: (c.workspace || 'Real Estate') as Workspace,
    contactType: (c.contact_type || 'lead') as ContactType,
    status: (c.status || 'active') as ContactStatus,
    source: (c.source || 'manual') as ContactSource,
    tags: c.tags || [],
    notes: c.notes || '',
    metadata: c.metadata || {},
    gravitasScore: (c.gravitas_score as GravitasScore) || null,
    gravitasSignals: c.gravitas_signals || {},
    gravitasRationale: c.gravitas_rationale || '',
    gravitasScoredAt: c.gravitas_scored_at || '',
    nextAction: c.next_action || '',
    nextActionDate: c.next_action_date ? String(c.next_action_date).split('T')[0] : '',
    lastActivityAt: c.last_activity_at ? String(c.last_activity_at).split('T')[0] : '',
    // Raw (not date-truncated): freshness arbitration needs the timestamp.
    updatedAt: c.updated_at ? String(c.updated_at) : '',
    createdAt: c.created_at ? String(c.created_at).split('T')[0] : '',
    activities: (c.activities || []).map((a: DBActivity) => ({
      id: a.id,
      type: a.type as ActivityType,
      description: a.description,
      date: a.date ? String(a.date).split('T')[0] : '',
    })),
    annualRevenue: c.annual_revenue || undefined,
    noOfEmployees: c.no_of_employees || undefined,
    website: c.website || undefined,
    industry: c.industry || undefined,
    communicationStatus: c.communication_status ? (c.communication_status as 'open' | 'replied' | 'waiting' | 'resolved') : undefined,
    lostReason: c.lost_reason || undefined,
    lostNotes: c.lost_notes || undefined,
    slaStatus: c.sla_status ? (c.sla_status as 'fulfilled' | 'failed' | 'overdue' | 'none') : undefined,
  }
}

function mapPipelineItem(p: DBPipelineItem): PipelineItem {
  return {
    id: p.id,
    contactId: p.contact_id || '',
    contactName: p.contact_name || '',
    workspace: (p.workspace || 'Real Estate') as Workspace,
    stage: p.stage,
    dealName: p.deal_name || '',
    dealValue: p.deal_value || null,
    closeDate: p.close_date ? String(p.close_date).split('T')[0] : '',
    probability: p.probability || null,
    lastTouch: p.last_touch ? String(p.last_touch).split('T')[0] : '',
    nextAction: p.next_action || '',
    gravitasScore: (p.gravitas_score as GravitasScore) || null,
    metadata: p.metadata || {},
    createdAt: p.created_at || '',
  }
}

export function mapInboxItem(i: DBInboxItem): InboxItem {
  return {
    id: i.id,
    fromName: i.from_name || '',
    fromEmail: i.from_email || '',
    fromPhone: i.from_phone || '',
    subject: i.subject,
    preview: i.preview || '',
    classification: i.classification as GravitasScore,
    recommendedAction: i.recommended_action || '',
    handled: i.handled,
    date: i.date ? String(i.date).split('T')[0] : '',
    signals: i.signals || undefined,
    rationale: i.rationale || undefined,
    fullText: i.full_text || undefined,
    contactId: i.contact_id || undefined,
  }
}

// ── Context ────────────────────────────────────────────────────
export type ContactSortField = 'name' | 'company' | 'nextAction' | 'lastTouch' | 'stage'

interface CRMContextType {
  contacts: Contact[]
  loadContacts: () => void
  createContact: (fields: Partial<Omit<Contact, 'id' | 'activities'>>) => Promise<Contact | null>
  updateContact: (id: string, fields: Partial<Omit<Contact, 'id' | 'activities'>>) => Promise<boolean>
  deleteContact: (id: string) => Promise<void>
  logActivity: (contactId: string, type: ActivityType, description: string) => Promise<void>

  pipeline: PipelineItem[]
  addToPipeline: (contactId: string, workspace: Workspace) => Promise<void>
  movePipelineItem: (id: string, stage: string) => Promise<void>
  updatePipelineItem: (id: string, fields: Partial<Omit<PipelineItem, 'id' | 'contactId' | 'contactName' | 'workspace'>>) => Promise<boolean>
  removePipelineItem: (id: string) => Promise<void>

  tasks: Task[]
  toggleTask: (id: string) => Promise<void>
  addTask: (task: Omit<Task, 'id'>) => Promise<Task | null>
  deleteTask: (id: string) => Promise<void>

  inbox: InboxItem[]
  handleInboxItem: (id: string) => void

  hasMore: boolean
  loadMore: () => void
  upsertLocalContact: (contact: Contact) => void
  upsertLocalInbox: (item: InboxItem) => void

  contactSort: { field: ContactSortField; dir: 'asc' | 'desc' }
  setContactSort: (field: ContactSortField, dir: 'asc' | 'desc') => void

  loading: boolean
}

const CRMContext = createContext<CRMContextType | null>(null)

export function CRMProvider({ children }: { children: ReactNode }) {
  const { user, isLoaded } = useUser()
  const [contacts, setContacts] = useState<Contact[]>([])
  const [pipeline, setPipeline] = useState<PipelineItem[]>([])
  const [tasks, setTasks] = useState<Task[]>([])
  const [inbox, setInbox] = useState<InboxItem[]>([])
  const [loading, setLoading] = useState(true)
  const [contactOffset, setContactOffset] = useState(0)
  const [hasMore, setHasMore] = useState(false)
  const [contactSort, setContactSortState] = useState<{ field: ContactSortField; dir: 'asc' | 'desc' }>({
    field: 'name',
    dir: 'asc',
  })
  const PAGE_SIZE = 100
  // Bumps on every page-1 contacts fetch so stale loadMore / older first-page
  // responses cannot append or replace after a sort change.
  const contactsFetchGen = useRef(0)
  const loadMoreInFlight = useRef(false)

  const loadContacts = useCallback((sort: { field: ContactSortField; dir: 'asc' | 'desc' } = contactSort) => {
    const gen = ++contactsFetchGen.current
    loadMoreInFlight.current = false
    fetch(`/api/contacts?limit=${PAGE_SIZE}&offset=0&sort=${sort.field}:${sort.dir}`)
      .then(r => r.json())
      .then(({ contacts: rows, hasMore: pageHasMore }: { contacts: DBContact[]; hasMore: boolean }) => {
        if (gen !== contactsFetchGen.current) return
        if (rows) {
          setContacts(rows.map(mapContact))
          setContactOffset(rows.length)
          setHasMore(pageHasMore)
        }
      })
      .catch(err => {
        if (gen !== contactsFetchGen.current) return
        console.error('Failed to load contacts:', err)
      })
  }, [PAGE_SIZE, contactSort])

  const loadPipeline = useCallback(() => {
    fetch('/api/pipeline')
      .then(r => r.json())
      .then(({ items }: { items: DBPipelineItem[] }) => {
        if (!items) return
        setPipeline(items.map(mapPipelineItem))
      })
      .catch(err => console.error('Failed to load pipeline:', err))
  }, [])

  const loadInbox = useCallback(() => {
    fetch('/api/inbox')
      .then(r => r.json())
      .then(({ items }: { items: DBInboxItem[] }) => { if (items) setInbox(items.map(mapInboxItem)) })
      .catch(err => console.error('Failed to load inbox:', err))
  }, [])

  useEffect(() => {
    if (!isLoaded) return
    if (!user) { setLoading(false); return }
    // Initial (and auth-ready) load only — sort changes go through setContactSort
    // → loadContacts so we do not double-fetch or race page-1 with loadMore.
    const gen = ++contactsFetchGen.current
    loadMoreInFlight.current = false
    Promise.all([
      fetch(`/api/contacts?limit=${PAGE_SIZE}&offset=0&sort=${contactSort.field}:${contactSort.dir}`).then(r => r.json()) as Promise<{ contacts: DBContact[]; hasMore: boolean }>,
      fetch('/api/pipeline').then(r => r.json()) as Promise<{ items: DBPipelineItem[] }>,
      fetch('/api/inbox').then(r => r.json()) as Promise<{ items: DBInboxItem[] }>,
      fetch('/api/tasks').then(r => r.json()) as Promise<{ tasks: DBTask[] }>,
    ]).then(([c, p, i, taskRows]) => {
      if (gen === contactsFetchGen.current && c.contacts) {
        setContacts(c.contacts.map(mapContact))
        setContactOffset(c.contacts.length)
        setHasMore(c.hasMore)
      }
      if (p.items) setPipeline(p.items.map(mapPipelineItem))
      if (i.items) setInbox(i.items.map(mapInboxItem))
      if (taskRows.tasks) setTasks(taskRows.tasks.map(mapTask))
    }).catch(console.error).finally(() => setLoading(false))
    // contactSort intentionally omitted: setContactSort handles refetch.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- sort via setContactSort
  }, [user, isLoaded])

  // Reload on tab focus
  useEffect(() => {
    const handle = () => {
      if (document.visibilityState === 'visible') {
        loadContacts()
        loadPipeline()
        loadInbox()
      }
    }
    document.addEventListener('visibilitychange', handle)
    return () => document.removeEventListener('visibilitychange', handle)
  }, [loadContacts, loadPipeline, loadInbox])

  const createContact = useCallback(async (fields: Partial<Omit<Contact, 'id' | 'activities'>>): Promise<Contact | null> => {
    try {
      const res = await fetch('/api/contacts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(fields),
      })
      const { contact }: { contact: DBContact } = await res.json()
      if (!contact) return null
      const mapped = mapContact(contact)
      setContacts(prev => [mapped, ...prev])
      return mapped
    } catch (err) {
      console.error('Failed to create contact:', err)
      return null
    }
  }, [])

  const updateContact = useCallback(async (id: string, fields: Partial<Omit<Contact, 'id' | 'activities'>>) => {
    try {
      const res = await fetch(`/api/contacts?id=${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(fields),
      })
      if (!res.ok) return false
      const saved = await savedContactResponsePatch(fields, res)
      setContacts(prev => prev.map(c => c.id === id
        ? { ...c, ...saved }
        : c))
      return true
    } catch (err) {
      console.error('Failed to update contact:', err)
      return false
    }
  }, [])

  const deleteContact = useCallback(async (id: string) => {
    await fetch(`/api/contacts?id=${id}`, { method: 'DELETE' })
    setContacts(prev => prev.filter(c => c.id !== id))
    setPipeline(prev => prev.filter(p => p.contactId !== id))
  }, [])

  const logActivity = useCallback(async (contactId: string, type: ActivityType, description: string) => {
    const workspace = contacts.find(c => c.id === contactId)?.workspace
    const res = await fetch('/api/activities', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(activityLogBody({ contactId, type, description, workspace })),
    })
    if (!res.ok) return
    const { activity } = await res.json()
    if (!activity) return
    const today = new Date().toISOString().split('T')[0]
    setContacts(prev => prev.map(c => c.id === contactId
      ? { ...c, lastActivityAt: today, activities: [{ id: activity.id, type: activity.type, description: activity.description, date: activity.date }, ...c.activities] }
      : c
    ))
  }, [contacts])

  const addToPipeline = useCallback(async (contactId: string, workspace: Workspace) => {
    const contact = contacts.find(c => c.id === contactId)
    if (!contact) return
    const res = await fetch('/api/pipeline', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ contact_id: contactId, workspace, stage: 'lead' }),
    })
    const { item } = await res.json()
    if (!item) return
    const mapped = mapPipelineItem({ ...item, contact_name: contact.name, gravitas_score: contact.gravitasScore })
    setPipeline(prev => prev.find(p => p.contactId === contactId) ? prev : [mapped, ...prev])
  }, [contacts])

  const movePipelineItem = useCallback(async (id: string, stage: string) => {
    await fetch(`/api/pipeline?id=${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ stage }),
    })
    setPipeline(prev => prev.map(p => p.id === id ? { ...p, stage } : p))
  }, [])

  // Field-level pipeline update (nextAction, dealValue, …). Optimistically
  // merges into shared state so Board and Table views both see the change.
  const updatePipelineItem = useCallback(async (id: string, fields: Partial<Omit<PipelineItem, 'id' | 'contactId' | 'contactName' | 'workspace'>>): Promise<boolean> => {
    let previous: PipelineItem | undefined
    setPipeline(prev => {
      previous = prev.find(p => p.id === id)
      return prev.map(p => p.id === id ? { ...p, ...fields } : p)
    })
    // Restore only the fields this call submitted. A concurrent stage move
    // (or other update) that landed while we were in flight must not be
    // clobbered by replacing the whole row with the pre-call snapshot.
    const restore = () => {
      if (!previous) return
      const snap = previous
      const keys = Object.keys(fields) as Array<keyof typeof fields>
      setPipeline(prev => prev.map(p => {
        if (p.id !== id) return p
        const next = { ...p }
        for (const key of keys) {
          ;(next as PipelineItem)[key as keyof PipelineItem] = snap[key as keyof PipelineItem] as never
        }
        return next
      }))
    }
    try {
      const res = await fetch(`/api/pipeline?id=${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(fields),
      })
      if (!res.ok) {
        console.error('Failed to update pipeline item:', res.status)
        restore()
        return false
      }
      return true
    } catch (err) {
      console.error('Failed to update pipeline item:', err)
      restore()
      return false
    }
  }, [])

  const removePipelineItem = useCallback(async (id: string) => {
    await fetch(`/api/pipeline?id=${id}`, { method: 'DELETE' })
    setPipeline(prev => prev.filter(p => p.id !== id))
  }, [])

  const loadMore = useCallback(() => {
    if (!hasMore || loadMoreInFlight.current) return
    const gen = contactsFetchGen.current
    const offset = contactOffset
    loadMoreInFlight.current = true
    fetch(`/api/contacts?limit=${PAGE_SIZE}&offset=${offset}&sort=${contactSort.field}:${contactSort.dir}`)
      .then(r => r.json())
      .then(({ contacts: rows, hasMore: pageHasMore }: { contacts: DBContact[]; hasMore: boolean }) => {
        if (gen !== contactsFetchGen.current) return
        if (rows && rows.length > 0) {
          const mapped = rows.map(mapContact)
          setContacts(prev => {
            const seen = new Set(prev.map(c => c.id))
            const fresh = mapped.filter(c => !seen.has(c.id))
            return fresh.length ? [...prev, ...fresh] : prev
          })
          setContactOffset(offset + rows.length)
          setHasMore(pageHasMore)
        } else {
          setHasMore(false)
        }
      })
      .catch(err => {
        if (gen !== contactsFetchGen.current) return
        console.error('Failed to load more contacts:', err)
      })
      .finally(() => {
        if (gen === contactsFetchGen.current) loadMoreInFlight.current = false
      })
  }, [hasMore, contactOffset, PAGE_SIZE, contactSort])

  const toggleTask = useCallback(async (id: string) => {
    const task = tasks.find(t => t.id === id)
    if (!task) return
    const newCompleted = !task.completed
    setTasks(prev => prev.map(t => t.id === id ? { ...t, completed: newCompleted } : t))
    await fetch(`/api/tasks?id=${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ completed: newCompleted }),
    }).catch(err => {
      console.error('Failed to toggle task:', err)
      // Revert on failure
      setTasks(prev => prev.map(t => t.id === id ? { ...t, completed: task.completed } : t))
    })
  }, [tasks])

  const addTask = useCallback(async (task: Omit<Task, 'id'>): Promise<Task | null> => {
    try {
      const res = await fetch('/api/tasks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          description: task.description,
          due_date: task.dueDate,
          workspace: task.workspace || null,
          linked_contact_id: task.linkedContactId || null,
        }),
      })
      const { task: created }: { task: DBTask } = await res.json()
      if (!created) return null
      const mapped = mapTask(created)
      setTasks(prev => [mapped, ...prev])
      return mapped
    } catch (err) {
      console.error('Failed to create task:', err)
      return null
    }
  }, [])

  const deleteTask = useCallback(async (id: string) => {
    setTasks(prev => prev.filter(t => t.id !== id))
    await fetch(`/api/tasks?id=${id}`, { method: 'DELETE' }).catch(err => {
      console.error('Failed to delete task:', err)
    })
  }, [])

  const handleInboxItem = useCallback((id: string) => {
    setInbox(prev => prev.map(item => item.id === id ? { ...item, handled: true } : item))
    fetch('/api/inbox', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, handled: true }),
    }).catch(console.error)
  }, [])

  const upsertLocalContact = useCallback((contact: Contact) => {
    setContacts(prev => {
      const idx = prev.findIndex(c => c.id === contact.id)
      if (idx === -1) return [contact, ...prev]
      const next = prev.slice()
      next[idx] = { ...next[idx], ...contact }
      return next
    })
  }, [])

  const upsertLocalInbox = useCallback((item: InboxItem) => {
    setInbox(prev => {
      const idx = prev.findIndex(row => row.id === item.id)
      if (idx === -1) return [item, ...prev]
      const next = prev.slice()
      next[idx] = { ...next[idx], ...item }
      return next
    })
  }, [])

  // Changing the sort bumps contactsFetchGen (via loadContacts) and refetches
  // page 1 so "Load more" cannot append a stale page from the prior order.
  const setContactSort = useCallback((field: ContactSortField, dir: 'asc' | 'desc') => {
    const next = { field, dir }
    setContactSortState(prev => (prev.field === field && prev.dir === dir ? prev : next))
    loadContacts(next)
  }, [loadContacts])

  return (
    <CRMContext.Provider value={{
      contacts, loadContacts, createContact, updateContact, deleteContact, logActivity,
      pipeline, addToPipeline, movePipelineItem, updatePipelineItem, removePipelineItem,
      tasks, toggleTask, addTask, deleteTask,
      inbox, handleInboxItem,
      hasMore, loadMore, upsertLocalContact, upsertLocalInbox,
      contactSort, setContactSort,
      loading,
    }}>
      {children}
    </CRMContext.Provider>
  )
}

export function useCRM() {
  const ctx = useContext(CRMContext)
  if (!ctx) throw new Error('useCRM must be used within CRMProvider')
  return ctx
}
