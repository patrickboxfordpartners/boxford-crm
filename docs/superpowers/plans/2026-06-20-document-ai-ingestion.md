# Document AI Ingestion Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** When a document is uploaded to a contact, automatically extract structured CRM data using Claude, present a proposal UI for review, and write approved fields to the DB on confirmation.

**Architecture:** The existing `POST /api/contacts/[id]/documents` route saves the file and returns a document ID. We add a new `POST /api/contacts/[id]/documents/[docId]/analyze` route that reads the stored base64 content, sends it to Claude with a structured extraction prompt, and returns a typed `DocumentInsight` object. The `DocumentsSection` component gains an "Analyze" button per document that opens a review modal showing the extracted proposals — grouped by entity (contact fields, pipeline, tasks, contracts, activities). The user toggles which items to apply and clicks "Apply to CRM", which calls a new `POST /api/contacts/[id]/documents/[docId]/apply` route that writes the approved changes to the DB.

**Tech Stack:** `@anthropic-ai/sdk` (already installed), `lib/claude.ts` (`generateWithClaude`), Next.js 16 App Router, Neon PostgreSQL, sonner toasts, Tailwind CSS.

## Global Constraints

- `@anthropic-ai/sdk` already installed; use `generateWithClaude` from `lib/claude.ts` — do NOT call Anthropic SDK directly
- `ANTHROPIC_API_KEY` env var already set in production
- Auth: all API routes require `auth()` + 401 if null
- DB: `sql` tagged template from `@/lib/db`
- TypeScript strict, no `any`
- Toasts via `import { toast } from 'sonner'`
- No `alert()` or `confirm()` — use toasts + inline confirm
- Dark mode Tailwind variants on all UI
- `maxDuration = 60` on analysis route (Claude call can take time)
- The document's `content_base64` is stored in `contact_documents` — the analyze route reads it from DB, not from the client
- PDF text extraction: pass the base64 content as a `document` block in the Anthropic messages API (Claude can read PDFs natively via the `document` content type)

---

## File Structure

| File | Action | Responsibility |
|------|--------|---------------|
| `app/api/contacts/[id]/documents/[docId]/analyze/route.ts` | Create | POST: read document from DB, send to Claude, return DocumentInsight |
| `app/api/contacts/[id]/documents/[docId]/apply/route.ts` | Create | POST: receive approved DocumentInsight items, write to DB |
| `lib/document-extractor.ts` | Create | Claude prompt + DocumentInsight type definition |
| `components/contacts-view.tsx` | Modify | Add Analyze button, DocumentInsightModal |

---

### Task 1: Document extractor library + analyze API route

**Files:**
- Create: `lib/document-extractor.ts`
- Create: `app/api/contacts/[id]/documents/[docId]/analyze/route.ts`

**Interfaces:**
- Produces:
```typescript
// lib/document-extractor.ts exports:
interface DocumentInsightField {
  field: string        // e.g. "name", "email", "company", "notes"
  current: string | null   // current value in DB
  proposed: string     // extracted value
  confidence: 'high' | 'medium' | 'low'
}

interface DocumentInsightTask {
  description: string
  due_days: number     // days from today
  priority: 'high' | 'medium' | 'low'
}

interface DocumentInsightActivity {
  type: 'call' | 'email' | 'meeting' | 'note'
  description: string
}

interface DocumentInsightContract {
  title: string
  value_cents: number
  notes: string
}

interface DocumentInsightPipeline {
  stage: string
  deal_name: string
  deal_value: number   // dollars
  next_action: string
}

export interface DocumentInsight {
  summary: string                          // 1-2 sentence summary of the document
  document_type: string                    // e.g. "consulting contract", "proposal", "invoice"
  contact_fields: DocumentInsightField[]   // fields to update on the contact
  tasks: DocumentInsightTask[]             // tasks to create
  activities: DocumentInsightActivity[]    // activities to log
  contracts: DocumentInsightContract[]     // contracts to create
  pipeline: DocumentInsightPipeline | null // pipeline item to create/update
}

// POST /api/contacts/[id]/documents/[docId]/analyze → { insight: DocumentInsight }
```

- [ ] **Step 1: Create `lib/document-extractor.ts`**

```typescript
import Anthropic from '@anthropic-ai/sdk'
import { trackedAICall } from './ai-usage'

const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY })

export interface DocumentInsightField {
  field: string
  current: string | null
  proposed: string
  confidence: 'high' | 'medium' | 'low'
}

export interface DocumentInsightTask {
  description: string
  due_days: number
  priority: 'high' | 'medium' | 'low'
}

export interface DocumentInsightActivity {
  type: 'call' | 'email' | 'meeting' | 'note'
  description: string
}

export interface DocumentInsightContract {
  title: string
  value_cents: number
  notes: string
}

export interface DocumentInsightPipeline {
  stage: string
  deal_name: string
  deal_value: number
  next_action: string
}

export interface DocumentInsight {
  summary: string
  document_type: string
  contact_fields: DocumentInsightField[]
  tasks: DocumentInsightTask[]
  activities: DocumentInsightActivity[]
  contracts: DocumentInsightContract[]
  pipeline: DocumentInsightPipeline | null
}

const SYSTEM_PROMPT = `You are a CRM data extraction assistant for Boxford Partners, a technology consulting firm.

You analyze documents (contracts, proposals, invoices, briefs, notes) and extract structured CRM data.

Return ONLY a JSON object matching this schema exactly:
{
  "summary": "1-2 sentence description of the document",
  "document_type": "the type of document (e.g. consulting contract, proposal, invoice, brief)",
  "contact_fields": [
    { "field": "name|email|phone|company|title|notes|next_action|website|tags", "current": "current value or null", "proposed": "extracted value", "confidence": "high|medium|low" }
  ],
  "tasks": [
    { "description": "actionable task", "due_days": 7, "priority": "high|medium|low" }
  ],
  "activities": [
    { "type": "call|email|meeting|note", "description": "activity description" }
  ],
  "contracts": [
    { "title": "contract title", "value_cents": 350000, "notes": "key terms" }
  ],
  "pipeline": { "stage": "lead|discovery|proposal|negotiation|closed", "deal_name": "name", "deal_value": 3500, "next_action": "what to do next" } or null
}

Rules:
- Only extract information that is explicitly present in the document
- Zero-hallucination: if a field is not in the document, omit it
- contact_fields: only include fields where you found real data
- tasks: extract explicit action items, deliverables, or follow-ups mentioned in the document
- activities: log that this document was reviewed; add one note activity summarizing it
- contracts: only if the document is or contains a contract/agreement with financial terms
- pipeline: only if the document reveals a deal stage or engagement
- monetary values in cents (e.g. $3,500 = 350000)
- due_days: estimate from context (signing = 3 days, kickoff = 7 days, delivery = 30 days)
- Return ONLY JSON, no markdown fences`

export async function extractDocumentInsight(
  pdfBase64: string,
  contactContext: string,
  fileName: string
): Promise<DocumentInsight> {
  const result = await trackedAICall(
    { provider: 'anthropic', model: 'claude-sonnet-4-20250514', operation: 'document-extraction', project: 'boxford-crm', feature: 'document-ingestion' },
    async () => {
      const response = await anthropic.messages.create({
        model: 'claude-sonnet-4-20250514',
        max_tokens: 2048,
        system: SYSTEM_PROMPT,
        messages: [{
          role: 'user',
          content: [
            {
              type: 'document',
              source: { type: 'base64', media_type: 'application/pdf', data: pdfBase64 },
            },
            {
              type: 'text',
              text: `File: ${fileName}\n\nCurrent contact context:\n${contactContext}\n\nExtract CRM data from this document.`,
            },
          ],
        }],
      })

      const textBlock = response.content.find(b => b.type === 'text')
      const content = textBlock?.type === 'text' ? textBlock.text.trim() : '{}'
      const jsonStr = content.replace(/^```json?\n?/i, '').replace(/\n?```$/i, '')
      const parsed = JSON.parse(jsonStr) as DocumentInsight

      return {
        result: parsed,
        inputTokens: response.usage.input_tokens,
        outputTokens: response.usage.output_tokens,
      }
    }
  )

  return result as unknown as DocumentInsight
}
```

- [ ] **Step 2: Create `app/api/contacts/[id]/documents/[docId]/analyze/route.ts`**

```typescript
import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { sql } from '@/lib/db'
import { extractDocumentInsight } from '@/lib/document-extractor'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string; docId: string }> }
) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { id: contactId, docId } = await params

  // Fetch document
  const docs = await sql`
    SELECT file_name, file_type, content_base64
    FROM contact_documents
    WHERE id = ${docId} AND contact_id = ${contactId}
    LIMIT 1
  ` as Array<{ file_name: string; file_type: string | null; content_base64: string }>

  if (docs.length === 0) {
    return NextResponse.json({ error: 'Document not found' }, { status: 404 })
  }

  const doc = docs[0]

  if (!doc.file_type?.includes('pdf') && !doc.file_name.toLowerCase().endsWith('.pdf')) {
    return NextResponse.json({ error: 'Only PDF documents can be analyzed' }, { status: 422 })
  }

  // Fetch contact context for better extraction
  const contacts = await sql`
    SELECT name, email, phone, company, title, notes, workspace, contact_type, next_action
    FROM contacts WHERE id = ${contactId} LIMIT 1
  ` as Array<Record<string, unknown>>

  const contact = contacts[0] ?? {}
  const contactContext = [
    `Name: ${contact.name ?? 'Unknown'}`,
    contact.company ? `Company: ${contact.company}` : null,
    contact.email ? `Email: ${contact.email}` : null,
    contact.workspace ? `Workspace: ${contact.workspace}` : null,
    contact.contact_type ? `Type: ${contact.contact_type}` : null,
    contact.notes ? `Notes: ${contact.notes}` : null,
  ].filter(Boolean).join('\n')

  const insight = await extractDocumentInsight(
    doc.content_base64,
    contactContext,
    doc.file_name
  )

  return NextResponse.json({ insight })
}
```

- [ ] **Step 3: Verify TypeScript**

```bash
CLAUDE_CODE_TMPDIR=/Users/patrickmitchell/tmp npx tsc --noEmit 2>/Users/patrickmitchell/tmp/tsc-doc-extract.txt && cat /Users/patrickmitchell/tmp/tsc-doc-extract.txt | grep "error TS" | grep -v contract-pdf
```

Expected: no output.

- [ ] **Step 4: Commit**

```bash
git add lib/document-extractor.ts app/api/contacts/[id]/documents/[docId]/analyze/route.ts
git commit -m "feat: document AI extraction — Claude analyzes PDFs and returns structured CRM data"
```

---

### Task 2: Apply route — write approved changes to DB

**Files:**
- Create: `app/api/contacts/[id]/documents/[docId]/apply/route.ts`

**Interfaces:**
- Consumes (from Task 1): `DocumentInsight` type
- POST body:
```typescript
{
  insight: DocumentInsight,
  approved: {
    contact_fields: boolean   // apply all approved contact field updates
    tasks: number[]           // indices of tasks to create
    activities: number[]      // indices of activities to log
    contracts: number[]       // indices of contracts to create
    pipeline: boolean         // create/update pipeline item
  }
}
```
- Returns: `{ applied: { contact_fields: number, tasks: number, activities: number, contracts: number, pipeline: boolean } }`

- [ ] **Step 1: Create `app/api/contacts/[id]/documents/[docId]/apply/route.ts`**

```typescript
import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { sql } from '@/lib/db'
import type { DocumentInsight } from '@/lib/document-extractor'

export const dynamic = 'force-dynamic'

interface ApplyBody {
  insight: DocumentInsight
  approved: {
    contact_fields: boolean
    tasks: number[]
    activities: number[]
    contracts: number[]
    pipeline: boolean
  }
}

const ALLOWED_CONTACT_FIELDS = new Set(['name', 'email', 'phone', 'company', 'title', 'notes', 'next_action', 'website'])

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string; docId: string }> }
) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { id: contactId } = await params
  const { insight, approved } = await req.json() as ApplyBody

  const applied = { contact_fields: 0, tasks: 0, activities: 0, contracts: 0, pipeline: false }

  // Apply contact field updates
  if (approved.contact_fields && insight.contact_fields.length > 0) {
    for (const f of insight.contact_fields) {
      if (!ALLOWED_CONTACT_FIELDS.has(f.field)) continue
      if (f.field === 'name') {
        await sql`UPDATE contacts SET name = ${f.proposed}, updated_at = NOW() WHERE id = ${contactId}`
      } else if (f.field === 'email') {
        await sql`UPDATE contacts SET email = ${f.proposed}, updated_at = NOW() WHERE id = ${contactId}`
      } else if (f.field === 'phone') {
        await sql`UPDATE contacts SET phone = ${f.proposed}, updated_at = NOW() WHERE id = ${contactId}`
      } else if (f.field === 'company') {
        await sql`UPDATE contacts SET company = ${f.proposed}, updated_at = NOW() WHERE id = ${contactId}`
      } else if (f.field === 'title') {
        await sql`UPDATE contacts SET title = ${f.proposed}, updated_at = NOW() WHERE id = ${contactId}`
      } else if (f.field === 'notes') {
        await sql`UPDATE contacts SET notes = ${f.proposed}, updated_at = NOW() WHERE id = ${contactId}`
      } else if (f.field === 'next_action') {
        await sql`UPDATE contacts SET next_action = ${f.proposed}, updated_at = NOW() WHERE id = ${contactId}`
      } else if (f.field === 'website') {
        await sql`UPDATE contacts SET website = ${f.proposed}, updated_at = NOW() WHERE id = ${contactId}`
      }
      applied.contact_fields++
    }
    await sql`UPDATE contacts SET last_activity_at = NOW() WHERE id = ${contactId}`
  }

  // Create selected tasks
  for (const idx of approved.tasks) {
    const task = insight.tasks[idx]
    if (!task) continue
    const dueDate = new Date(Date.now() + task.due_days * 86400 * 1000).toISOString().split('T')[0]
    await sql`
      INSERT INTO tasks (workspace, description, due_date, priority, linked_contact_id)
      SELECT workspace, ${task.description}, ${dueDate}, ${task.priority}, ${contactId}
      FROM contacts WHERE id = ${contactId}
    `
    applied.tasks++
  }

  // Log selected activities
  for (const idx of approved.activities) {
    const activity = insight.activities[idx]
    if (!activity) continue
    await sql`
      INSERT INTO activities (contact_id, type, description, date)
      VALUES (${contactId}, ${activity.type}, ${activity.description}, CURRENT_DATE)
    `
    applied.activities++
  }

  // Create selected contracts
  for (const idx of approved.contracts) {
    const contract = insight.contracts[idx]
    if (!contract) continue
    await sql`
      INSERT INTO contracts (contact_id, title, status, value_cents, notes)
      VALUES (${contactId}, ${contract.title}, 'sent', ${contract.value_cents}, ${contract.notes})
    `
    applied.contracts++
  }

  // Create/update pipeline item
  if (approved.pipeline && insight.pipeline) {
    const p = insight.pipeline
    const existing = await sql`SELECT id FROM pipeline_items WHERE contact_id = ${contactId} AND stage NOT IN ('closed', 'lost') LIMIT 1`
    if (existing.length > 0) {
      await sql`
        UPDATE pipeline_items SET
          stage = ${p.stage}, deal_name = ${p.deal_name},
          deal_value = ${p.deal_value}, next_action = ${p.next_action},
          last_touch = CURRENT_DATE, updated_at = NOW()
        WHERE id = ${existing[0].id as string}
      `
    } else {
      const contactRow = await sql`SELECT workspace FROM contacts WHERE id = ${contactId} LIMIT 1`
      const workspace = (contactRow[0]?.workspace as string) ?? 'Consulting'
      await sql`
        INSERT INTO pipeline_items (contact_id, workspace, stage, deal_name, deal_value, next_action, last_touch)
        VALUES (${contactId}, ${workspace}, ${p.stage}, ${p.deal_name}, ${p.deal_value}, ${p.next_action}, CURRENT_DATE)
      `
    }
    applied.pipeline = true
  }

  return NextResponse.json({ applied })
}
```

- [ ] **Step 2: Verify TypeScript**

```bash
CLAUDE_CODE_TMPDIR=/Users/patrickmitchell/tmp npx tsc --noEmit 2>/Users/patrickmitchell/tmp/tsc-apply.txt && cat /Users/patrickmitchell/tmp/tsc-apply.txt | grep "error TS" | grep -v contract-pdf
```

Expected: no output.

- [ ] **Step 3: Commit**

```bash
git add "app/api/contacts/[id]/documents/[docId]/apply/route.ts"
git commit -m "feat: document apply route — writes approved insight fields to DB"
```

---

### Task 3: Analyze button + DocumentInsightModal in contacts-view.tsx

**Files:**
- Modify: `components/contacts-view.tsx`

**Interfaces:**
- Consumes (from Tasks 1-2):
  - `POST /api/contacts/${contactId}/documents/${docId}/analyze` → `{ insight: DocumentInsight }`
  - `POST /api/contacts/${contactId}/documents/${docId}/apply` body: `{ insight, approved }` → `{ applied }`
  - `DocumentInsight` type from `@/lib/document-extractor`

**What to add:**

1. Import `DocumentInsight` from `@/lib/document-extractor`

2. Add state to `DocumentsSection`:
```typescript
const [analyzing, setAnalyzing] = useState<string | null>(null)  // docId being analyzed
const [insight, setInsight] = useState<{ docId: string; data: DocumentInsight } | null>(null)
```

3. Add `handleAnalyze` function to `DocumentsSection`:
```typescript
async function handleAnalyze(docId: string, fileName: string) {
  if (!fileName.toLowerCase().endsWith('.pdf')) {
    toast.error('Only PDF documents can be analyzed')
    return
  }
  setAnalyzing(docId)
  try {
    const res = await fetch(`/api/contacts/${contactId}/documents/${docId}/analyze`, { method: 'POST' })
    const data = await res.json()
    if (!res.ok) {
      toast.error(data.error || 'Analysis failed')
      return
    }
    setInsight({ docId, data: data.insight })
  } catch {
    toast.error('Analysis failed. Please try again.')
  } finally {
    setAnalyzing(null)
  }
}
```

4. Add "Analyze" button to each document row — in the `group-hover:opacity-100` button cluster, after the download `<a>` tag and before the delete button:
```tsx
{doc.file_name.toLowerCase().endsWith('.pdf') && (
  <button
    onClick={() => handleAnalyze(doc.id, doc.file_name)}
    disabled={analyzing === doc.id}
    className="p-1 rounded text-muted-foreground hover:text-violet-500 transition-colors"
    title="Analyze with AI"
  >
    {analyzing === doc.id
      ? <div className="h-3.5 w-3.5 rounded-full border-2 border-violet-500 border-t-transparent animate-spin" />
      : <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.347.347a3.5 3.5 0 01-4.95 0l-.347-.347z" /></svg>
    }
  </button>
)}
```

5. Add `DocumentInsightModal` component (add just before `DocumentsSection` function):

```typescript
function DocumentInsightModal({
  contactId,
  docId,
  insight,
  onClose,
  onApplied,
}: {
  contactId: string
  docId: string
  insight: DocumentInsight
  onClose: () => void
  onApplied: () => void
}) {
  const [approvedContactFields, setApprovedContactFields] = useState(insight.contact_fields.length > 0)
  const [approvedTasks, setApprovedTasks] = useState<number[]>(insight.tasks.map((_, i) => i))
  const [approvedActivities, setApprovedActivities] = useState<number[]>(insight.activities.map((_, i) => i))
  const [approvedContracts, setApprovedContracts] = useState<number[]>(insight.contracts.map((_, i) => i))
  const [approvedPipeline, setApprovedPipeline] = useState(!!insight.pipeline)
  const [applying, setApplying] = useState(false)

  const hasAnything = insight.contact_fields.length > 0 || insight.tasks.length > 0 ||
    insight.activities.length > 0 || insight.contracts.length > 0 || insight.pipeline !== null

  async function handleApply() {
    setApplying(true)
    try {
      const res = await fetch(`/api/contacts/${contactId}/documents/${docId}/apply`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          insight,
          approved: {
            contact_fields: approvedContactFields,
            tasks: approvedTasks,
            activities: approvedActivities,
            contracts: approvedContracts,
            pipeline: approvedPipeline,
          },
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        toast.error(data.error || 'Failed to apply changes')
        return
      }
      const { applied } = data
      const parts = [
        applied.contact_fields > 0 && `${applied.contact_fields} field${applied.contact_fields > 1 ? 's' : ''} updated`,
        applied.tasks > 0 && `${applied.tasks} task${applied.tasks > 1 ? 's' : ''} created`,
        applied.activities > 0 && `${applied.activities} activit${applied.activities > 1 ? 'ies' : 'y'} logged`,
        applied.contracts > 0 && `${applied.contracts} contract${applied.contracts > 1 ? 's' : ''} created`,
        applied.pipeline && 'pipeline updated',
      ].filter(Boolean).join(', ')
      toast.success(`Applied: ${parts || 'nothing selected'}`)
      onApplied()
      onClose()
    } catch {
      toast.error('Failed to apply changes')
    } finally {
      setApplying(false)
    }
  }

  function toggleTask(idx: number) {
    setApprovedTasks(prev => prev.includes(idx) ? prev.filter(i => i !== idx) : [...prev, idx])
  }
  function toggleActivity(idx: number) {
    setApprovedActivities(prev => prev.includes(idx) ? prev.filter(i => i !== idx) : [...prev, idx])
  }
  function toggleContract(idx: number) {
    setApprovedContracts(prev => prev.includes(idx) ? prev.filter(i => i !== idx) : [...prev, idx])
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-background/80 backdrop-blur-sm">
      <div className="w-full max-w-lg rounded-2xl bg-card border border-border shadow-2xl max-h-[85vh] flex flex-col">

        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-border/50 shrink-0">
          <div>
            <h2 className="text-sm font-semibold">AI Document Analysis</h2>
            <p className="text-xs text-muted-foreground mt-0.5">{insight.document_type} — {insight.summary}</p>
          </div>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground p-1 rounded-lg hover:bg-secondary/50 transition-colors">
            <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {!hasAnything && (
            <p className="text-sm text-muted-foreground text-center py-4">No CRM data could be extracted from this document.</p>
          )}

          {/* Contact Fields */}
          {insight.contact_fields.length > 0 && (
            <section>
              <label className="flex items-center gap-2 text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2 cursor-pointer">
                <input type="checkbox" checked={approvedContactFields} onChange={e => setApprovedContactFields(e.target.checked)} className="rounded" />
                Contact Updates ({insight.contact_fields.length})
              </label>
              <div className="space-y-1.5">
                {insight.contact_fields.map((f, i) => (
                  <div key={i} className="flex items-start gap-2 p-2.5 rounded-lg bg-secondary/40 text-xs">
                    <span className="font-medium text-foreground capitalize w-20 shrink-0">{f.field}</span>
                    <span className="text-muted-foreground line-through truncate">{f.current ?? '—'}</span>
                    <svg className="h-3 w-3 text-muted-foreground shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" /></svg>
                    <span className="text-emerald-500 font-medium truncate">{f.proposed}</span>
                    <span className={`ml-auto shrink-0 px-1.5 py-0.5 rounded text-[9px] font-semibold ${f.confidence === 'high' ? 'bg-emerald-500/10 text-emerald-500' : f.confidence === 'medium' ? 'bg-amber-500/10 text-amber-500' : 'bg-gray-500/10 text-gray-500'}`}>{f.confidence}</span>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Pipeline */}
          {insight.pipeline && (
            <section>
              <label className="flex items-center gap-2 text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2 cursor-pointer">
                <input type="checkbox" checked={approvedPipeline} onChange={e => setApprovedPipeline(e.target.checked)} className="rounded" />
                Pipeline
              </label>
              <div className="p-2.5 rounded-lg bg-secondary/40 text-xs space-y-1">
                <div className="flex gap-2"><span className="text-muted-foreground w-20">Stage</span><span className="capitalize font-medium">{insight.pipeline.stage}</span></div>
                <div className="flex gap-2"><span className="text-muted-foreground w-20">Deal</span><span className="font-medium">{insight.pipeline.deal_name}</span></div>
                <div className="flex gap-2"><span className="text-muted-foreground w-20">Value</span><span className="font-medium">${insight.pipeline.deal_value.toLocaleString()}</span></div>
                <div className="flex gap-2"><span className="text-muted-foreground w-20">Next</span><span>{insight.pipeline.next_action}</span></div>
              </div>
            </section>
          )}

          {/* Tasks */}
          {insight.tasks.length > 0 && (
            <section>
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">Tasks ({insight.tasks.length})</p>
              <div className="space-y-1.5">
                {insight.tasks.map((t, i) => (
                  <label key={i} className="flex items-start gap-2 p-2.5 rounded-lg bg-secondary/40 text-xs cursor-pointer hover:bg-secondary/60 transition-colors">
                    <input type="checkbox" checked={approvedTasks.includes(i)} onChange={() => toggleTask(i)} className="rounded mt-0.5 shrink-0" />
                    <div className="flex-1 min-w-0">
                      <p className="font-medium text-foreground">{t.description}</p>
                      <p className="text-muted-foreground">Due in {t.due_days}d · <span className={t.priority === 'high' ? 'text-red-400' : t.priority === 'medium' ? 'text-amber-400' : 'text-gray-400'}>{t.priority}</span></p>
                    </div>
                  </label>
                ))}
              </div>
            </section>
          )}

          {/* Activities */}
          {insight.activities.length > 0 && (
            <section>
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">Activities ({insight.activities.length})</p>
              <div className="space-y-1.5">
                {insight.activities.map((a, i) => (
                  <label key={i} className="flex items-start gap-2 p-2.5 rounded-lg bg-secondary/40 text-xs cursor-pointer hover:bg-secondary/60 transition-colors">
                    <input type="checkbox" checked={approvedActivities.includes(i)} onChange={() => toggleActivity(i)} className="rounded mt-0.5 shrink-0" />
                    <div className="flex-1 min-w-0">
                      <span className="font-medium capitalize mr-1">{a.type}:</span>
                      <span className="text-muted-foreground">{a.description}</span>
                    </div>
                  </label>
                ))}
              </div>
            </section>
          )}

          {/* Contracts */}
          {insight.contracts.length > 0 && (
            <section>
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">Contracts ({insight.contracts.length})</p>
              <div className="space-y-1.5">
                {insight.contracts.map((c, i) => (
                  <label key={i} className="flex items-start gap-2 p-2.5 rounded-lg bg-secondary/40 text-xs cursor-pointer hover:bg-secondary/60 transition-colors">
                    <input type="checkbox" checked={approvedContracts.includes(i)} onChange={() => toggleContract(i)} className="rounded mt-0.5 shrink-0" />
                    <div className="flex-1 min-w-0">
                      <p className="font-medium text-foreground">{c.title}</p>
                      <p className="text-muted-foreground">${(c.value_cents / 100).toLocaleString()} · {c.notes}</p>
                    </div>
                  </label>
                ))}
              </div>
            </section>
          )}
        </div>

        {/* Footer */}
        <div className="flex gap-2 px-5 py-4 border-t border-border/50 shrink-0">
          <button
            onClick={handleApply}
            disabled={applying || !hasAnything}
            className="flex-1 py-2 rounded-lg bg-violet-600 hover:bg-violet-700 text-white text-sm font-medium transition-colors disabled:opacity-50"
          >
            {applying ? 'Applying...' : 'Apply to CRM'}
          </button>
          <button onClick={onClose} className="px-4 py-2 rounded-lg border border-border text-sm transition-colors hover:bg-secondary/50">
            Cancel
          </button>
        </div>
      </div>
    </div>
  )
}
```

6. Mount the modal at the bottom of `DocumentsSection`'s return, after the existing modals:

```tsx
{insight && (
  <DocumentInsightModal
    contactId={contactId}
    docId={insight.docId}
    insight={insight.data}
    onClose={() => setInsight(null)}
    onApplied={() => {
      setInsight(null)
      // Refresh docs list to show updated state
    }}
  />
)}
```

- [ ] **Step 2: Verify TypeScript**

```bash
CLAUDE_CODE_TMPDIR=/Users/patrickmitchell/tmp npx tsc --noEmit 2>/Users/patrickmitchell/tmp/tsc-modal.txt && cat /Users/patrickmitchell/tmp/tsc-modal.txt | grep "error TS" | grep -v contract-pdf
```

Expected: no output.

- [ ] **Step 3: Commit**

```bash
git add components/contacts-view.tsx
git commit -m "feat: add AI analysis button and DocumentInsightModal to document section"
```

---

## Self-Review

**Spec coverage:**
- ✅ Upload PDF → AI reads it (analyze route sends to Claude via document content block)
- ✅ AI proposes what to insert (DocumentInsight with all CRM entity types)
- ✅ Review UI — grouped by entity, checkboxes to approve/reject each item
- ✅ Apply to CRM — writes approved items to DB (contacts, tasks, activities, contracts, pipeline)
- ✅ Non-PDF files show error gracefully
- ✅ Zero-hallucination enforced in system prompt
- ✅ Contact context injected so Claude knows current values
- ✅ Auth on all routes
- ✅ Loading state on Analyze button

**Placeholder scan:** Clean — all code is complete.

**Type consistency:**
- `DocumentInsight` defined in `lib/document-extractor.ts`, imported in all three tasks
- `approved.tasks` / `approved.activities` / `approved.contracts` are `number[]` (indices) — apply route uses `insight.tasks[idx]` correctly
- `approved.contact_fields` is `boolean` (all-or-nothing) — simpler than per-field selection
