"use client"

import { createContext, useContext, useState, useCallback, useEffect, type ReactNode } from "react"
import { useUser } from "@clerk/nextjs"

// ── Pipeline stage constants ───────────────────────────────────
export const BUYER_STAGES = ['prospect', 'showing', 'offer', 'under_contract', 'closed'] as const
export const SELLER_STAGES = ['prospect', 'listed', 'offer', 'under_contract', 'closed'] as const

export type BuyerStage = typeof BUYER_STAGES[number]
export type SellerStage = typeof SELLER_STAGES[number]
export type PipelineType = 'buyer' | 'seller'
export type ContactType = 'buyer' | 'seller' | 'inquiry' | 'other'
export type GravitasScore = 'opportunity' | 'noise' | 'reputation' | 'risk'
export type ContactStatus = 'active' | 'inactive' | 'closed'
export type ContactSource = 'website' | 'valuation' | 'fin_ai' | 'referral' | 'manual' | 'other'
export type ActivityType = 'call' | 'email' | 'text' | 'showing' | 'note' | 'valuation' | 'gravitas' | 'system'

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
  contactType: ContactType
  status: ContactStatus
  source: ContactSource
  tags: string[]
  notes: string

  // GravitasIndex
  gravitasScore: GravitasScore | null
  gravitasSignals: Record<string, unknown>
  gravitasRationale: string
  gravitasScoredAt: string

  // Buyer fields
  budgetMin: number | null
  budgetMax: number | null
  preApprovalStatus: 'approved' | 'in_progress' | 'not_started' | 'not_applicable' | null
  timeline: string
  bedroomsNeeded: number | null
  bathroomsNeeded: number | null
  needsToSellFirst: boolean
  preferredTowns: string[]

  // Seller fields
  propertyAddress: string
  propertyCity: string
  propertyState: string
  propertyZip: string
  estimatedValue: number | null
  listTimeline: string
  motivation: string

  // Shared
  listingId: string
  nextAction: string
  nextActionDate: string
  lastActivityAt: string

  activities: Activity[]
}

export interface PipelineItem {
  id: string
  contactId: string
  contactName: string
  pipelineType: PipelineType
  stage: string
  listingAddress: string
  offerAmount: number | null
  closeDate: string
  commissionPct: number | null
  lastTouch: string
  nextAction: string
  gravitasScore: GravitasScore | null
  reviewsniperTriggered: boolean
}

export interface Task {
  id: string
  description: string
  dueDate: string
  completed: boolean
  linkedContactId?: string
  linkedContactName?: string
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

// ── Mappers ────────────────────────────────────────────────────
function mapContact(c: any): Contact {
  return {
    id: c.id,
    name: c.name,
    email: c.email,
    phone: c.phone || '',
    contactType: c.contact_type || 'inquiry',
    status: c.status,
    source: c.source || 'manual',
    tags: c.tags || [],
    notes: c.notes || '',
    gravitasScore: c.gravitas_score || null,
    gravitasSignals: c.gravitas_signals || {},
    gravitasRationale: c.gravitas_rationale || '',
    gravitasScoredAt: c.gravitas_scored_at || '',
    budgetMin: c.budget_min || null,
    budgetMax: c.budget_max || null,
    preApprovalStatus: c.pre_approval_status || null,
    timeline: c.timeline || '',
    bedroomsNeeded: c.bedrooms_needed || null,
    bathroomsNeeded: c.bathrooms_needed || null,
    needsToSellFirst: c.needs_to_sell_first || false,
    preferredTowns: c.preferred_towns || [],
    propertyAddress: c.property_address || '',
    propertyCity: c.property_city || '',
    propertyState: c.property_state || '',
    propertyZip: c.property_zip || '',
    estimatedValue: c.estimated_value || null,
    listTimeline: c.list_timeline || '',
    motivation: c.motivation || '',
    listingId: c.listing_id || '',
    nextAction: c.next_action || '',
    nextActionDate: c.next_action_date ? String(c.next_action_date).split('T')[0] : '',
    lastActivityAt: c.last_activity_at ? String(c.last_activity_at).split('T')[0] : '',
    activities: (c.activities || []).map((a: any) => ({
      id: a.id,
      type: a.type,
      description: a.description,
      date: a.date ? String(a.date).split('T')[0] : '',
    })),
  }
}

function mapPipelineItem(p: any): PipelineItem {
  return {
    id: p.id,
    contactId: p.contact_id,
    contactName: p.contact_name || '',
    pipelineType: p.pipeline_type,
    stage: p.stage,
    listingAddress: p.listing_address || '',
    offerAmount: p.offer_amount || null,
    closeDate: p.close_date ? String(p.close_date).split('T')[0] : '',
    commissionPct: p.commission_pct || null,
    lastTouch: p.last_touch ? String(p.last_touch).split('T')[0] : '',
    nextAction: p.next_action || '',
    gravitasScore: p.gravitas_score || null,
    reviewsniperTriggered: p.reviewsniper_triggered || false,
  }
}

function mapInboxItem(i: any): InboxItem {
  return {
    id: i.id,
    fromName: i.from_name || '',
    fromEmail: i.from_email || '',
    fromPhone: i.from_phone || '',
    subject: i.subject,
    preview: i.preview || '',
    classification: i.classification,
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
interface CRMContextType {
  contacts: Contact[]
  loadContacts: () => void
  createContact: (fields: Partial<Omit<Contact, 'id' | 'activities'>>) => Promise<Contact | null>
  updateContact: (id: string, fields: Partial<Omit<Contact, 'id' | 'activities'>>) => Promise<void>
  deleteContact: (id: string) => Promise<void>
  logActivity: (contactId: string, type: ActivityType, description: string) => Promise<void>

  buyerPipeline: PipelineItem[]
  sellerPipeline: PipelineItem[]
  addToPipeline: (contactId: string, pipelineType: PipelineType) => Promise<void>
  movePipelineItem: (id: string, stage: string) => Promise<void>
  removePipelineItem: (id: string) => Promise<void>

  tasks: Task[]
  toggleTask: (id: string) => void
  addTask: (task: Omit<Task, 'id'>) => void

  inbox: InboxItem[]
  handleInboxItem: (id: string) => void

  activePage: string
  setActivePage: (page: string) => void
  loading: boolean
}

const CRMContext = createContext<CRMContextType | null>(null)

export function CRMProvider({ children }: { children: ReactNode }) {
  const { user, isLoaded } = useUser()
  const [contacts, setContacts] = useState<Contact[]>([])
  const [buyerPipeline, setBuyerPipeline] = useState<PipelineItem[]>([])
  const [sellerPipeline, setSellerPipeline] = useState<PipelineItem[]>([])
  const [tasks, setTasks] = useState<Task[]>([])
  const [inbox, setInbox] = useState<InboxItem[]>([])
  const [activePage, setActivePage] = useState('contacts')
  const [loading, setLoading] = useState(true)

  const loadContacts = useCallback(() => {
    fetch('/api/contacts')
      .then(r => r.json())
      .then(({ contacts: rows }) => { if (rows) setContacts(rows.map(mapContact)) })
      .catch(err => console.error('Failed to load contacts:', err))
  }, [])

  const loadPipeline = useCallback(() => {
    fetch('/api/pipeline')
      .then(r => r.json())
      .then(({ items }) => {
        if (!items) return
        const mapped: PipelineItem[] = items.map(mapPipelineItem)
        setBuyerPipeline(mapped.filter(p => p.pipelineType === 'buyer'))
        setSellerPipeline(mapped.filter(p => p.pipelineType === 'seller'))
      })
      .catch(err => console.error('Failed to load pipeline:', err))
  }, [])

  const loadInbox = useCallback(() => {
    fetch('/api/inbox')
      .then(r => r.json())
      .then(({ items }) => { if (items) setInbox(items.map(mapInboxItem)) })
      .catch(err => console.error('Failed to load inbox:', err))
  }, [])

  useEffect(() => {
    if (!isLoaded) return
    if (!user) { setLoading(false); return }
    Promise.all([
      fetch('/api/contacts').then(r => r.json()),
      fetch('/api/pipeline').then(r => r.json()),
      fetch('/api/inbox').then(r => r.json()),
    ]).then(([c, p, i]) => {
      if (c.contacts) setContacts(c.contacts.map(mapContact))
      if (p.items) {
        const mapped: PipelineItem[] = p.items.map(mapPipelineItem)
        setBuyerPipeline(mapped.filter(x => x.pipelineType === 'buyer'))
        setSellerPipeline(mapped.filter(x => x.pipelineType === 'seller'))
      }
      if (i.items) setInbox(i.items.map(mapInboxItem))
    }).catch(console.error).finally(() => setLoading(false))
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
      const { contact } = await res.json()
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
    await fetch(`/api/contacts?id=${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(fields),
    })
    setContacts(prev => prev.map(c => c.id === id ? { ...c, ...fields } : c))
  }, [])

  const deleteContact = useCallback(async (id: string) => {
    await fetch(`/api/contacts?id=${id}`, { method: 'DELETE' })
    setContacts(prev => prev.filter(c => c.id !== id))
    setBuyerPipeline(prev => prev.filter(p => p.contactId !== id))
    setSellerPipeline(prev => prev.filter(p => p.contactId !== id))
  }, [])

  const logActivity = useCallback(async (contactId: string, type: ActivityType, description: string) => {
    const res = await fetch('/api/activities', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ contact_id: contactId, type, description }),
    })
    const { activity } = await res.json()
    if (!activity) return
    const today = new Date().toISOString().split('T')[0]
    setContacts(prev => prev.map(c => c.id === contactId
      ? { ...c, lastActivityAt: today, activities: [{ id: activity.id, type: activity.type, description: activity.description, date: activity.date }, ...c.activities] }
      : c
    ))
  }, [])

  const addToPipeline = useCallback(async (contactId: string, pipelineType: PipelineType) => {
    const contact = contacts.find(c => c.id === contactId)
    if (!contact) return
    const res = await fetch('/api/pipeline', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ contact_id: contactId, pipeline_type: pipelineType, stage: 'prospect' }),
    })
    const { item } = await res.json()
    if (!item) return
    const mapped = mapPipelineItem({ ...item, contact_name: contact.name, gravitas_score: contact.gravitasScore })
    if (pipelineType === 'buyer') {
      setBuyerPipeline(prev => prev.find(p => p.contactId === contactId) ? prev : [mapped, ...prev])
    } else {
      setSellerPipeline(prev => prev.find(p => p.contactId === contactId) ? prev : [mapped, ...prev])
    }
  }, [contacts])

  const movePipelineItem = useCallback(async (id: string, stage: string) => {
    await fetch(`/api/pipeline?id=${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ stage }),
    })
    setBuyerPipeline(prev => prev.map(p => p.id === id ? { ...p, stage } : p))
    setSellerPipeline(prev => prev.map(p => p.id === id ? { ...p, stage } : p))
  }, [])

  const removePipelineItem = useCallback(async (id: string) => {
    await fetch(`/api/pipeline?id=${id}`, { method: 'DELETE' })
    setBuyerPipeline(prev => prev.filter(p => p.id !== id))
    setSellerPipeline(prev => prev.filter(p => p.id !== id))
  }, [])

  const toggleTask = useCallback((id: string) => {
    setTasks(prev => prev.map(t => t.id === id ? { ...t, completed: !t.completed } : t))
  }, [])

  const addTask = useCallback((task: Omit<Task, 'id'>) => {
    setTasks(prev => [...prev, { ...task, id: `t-${Date.now()}` }])
  }, [])

  const handleInboxItem = useCallback((id: string) => {
    setInbox(prev => prev.map(item => item.id === id ? { ...item, handled: true } : item))
    fetch('/api/inbox', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, handled: true }),
    }).catch(console.error)
  }, [])

  return (
    <CRMContext.Provider value={{
      contacts, loadContacts, createContact, updateContact, deleteContact, logActivity,
      buyerPipeline, sellerPipeline, addToPipeline, movePipelineItem, removePipelineItem,
      tasks, toggleTask, addTask,
      inbox, handleInboxItem,
      activePage, setActivePage, loading,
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
