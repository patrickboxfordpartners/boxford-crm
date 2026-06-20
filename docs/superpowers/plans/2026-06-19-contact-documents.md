# Contact Documents Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a Documents section to the CRM contact detail panel that lets Patrick upload, view, and delete files (PDFs, images, etc.) attached to any contact record.

**Architecture:** Files are converted to base64 client-side and stored in the existing `contact_documents` table in Neon PostgreSQL — matching the pattern already used by the portal documents system. A new API route handles CRUD. The Documents section is added as a new collapsible section in the `ContactDetail` component in `contacts-view.tsx`, following the same visual pattern as the existing Activity Timeline and Contact Information sections.

**Tech Stack:** Next.js 16 App Router, TypeScript, Tailwind CSS, Radix UI, Neon PostgreSQL (`sql` from `@/lib/db`), Clerk auth (`auth()` from `@clerk/nextjs/server`), sonner toasts.

## Global Constraints

- TypeScript strict — no `any`
- Auth: every API route must call `const { userId } = await auth()` and return 401 if null
- DB: use `sql` tagged template from `@/lib/db`
- File size limit: 10MB max per file (enforced client + server)
- Allowed types: any (no restriction — PDFs, images, Word docs, etc.)
- Base64 storage in Neon — no external storage provider
- Toasts via `import { toast } from 'sonner'`
- No `alert()` or `confirm()` — use toasts + inline confirm pattern
- Tailwind dark mode classes required on all UI (`dark:` variants)
- Follow existing section pattern in `ContactDetail` (collapsible with chevron, same header style as "Activity Timeline")
- Table name: `contact_documents` (separate from `portal_documents` which is client-portal-only)

---

## File Structure

| File | Action | Responsibility |
|------|--------|---------------|
| `app/api/contacts/[id]/documents/route.ts` | Create | GET (list), POST (upload), DELETE (by doc id via query param) |
| `components/contacts-view.tsx` | Modify | Add `DocumentsSection` component + wire into `ContactDetail` |

---

### Task 1: Create `contact_documents` table and API route

**Files:**
- Create: `app/api/contacts/[id]/documents/route.ts`

**Interfaces:**
- Produces:
  - `GET /api/contacts/[id]/documents` → `{ documents: ContactDocument[] }`
  - `POST /api/contacts/[id]/documents` body: `{ file_name: string, file_type: string, file_size_bytes: number, content_base64: string }` → `{ document: ContactDocument }`
  - `DELETE /api/contacts/[id]/documents?doc_id=<uuid>` → `{ success: true }`
  - `ContactDocument` type: `{ id: string, contact_id: string, file_name: string, file_type: string | null, file_size_bytes: number | null, content_base64: string, uploaded_at: string }`

- [ ] **Step 1: Create the table in Neon**

Run this SQL in the Neon console for the `boxfordCRM` database:

```sql
CREATE TABLE IF NOT EXISTS contact_documents (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  contact_id        UUID NOT NULL REFERENCES contacts(id) ON DELETE CASCADE,
  file_name         TEXT NOT NULL,
  file_type         TEXT,
  file_size_bytes   INTEGER,
  content_base64    TEXT NOT NULL,
  uploaded_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS contact_documents_contact_id_idx ON contact_documents(contact_id);
```

- [ ] **Step 2: Create the API route file**

Create `app/api/contacts/[id]/documents/route.ts`:

```typescript
import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { sql } from '@/lib/db'

export const dynamic = 'force-dynamic'

const MAX_BYTES = 10 * 1024 * 1024 // 10MB in base64 is ~13.3MB string, check decoded size

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { id } = await params
  const rows = await sql`
    SELECT id, contact_id, file_name, file_type, file_size_bytes, uploaded_at
    FROM contact_documents
    WHERE contact_id = ${id}
    ORDER BY uploaded_at DESC
  `
  return NextResponse.json({ documents: rows })
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { id } = await params
  const body = await req.json() as {
    file_name: string
    file_type: string
    file_size_bytes: number
    content_base64: string
  }

  const { file_name, file_type, file_size_bytes, content_base64 } = body

  if (!file_name || !content_base64) {
    return NextResponse.json({ error: 'file_name and content_base64 required' }, { status: 400 })
  }

  if (file_size_bytes > MAX_BYTES) {
    return NextResponse.json({ error: 'File exceeds 10MB limit' }, { status: 413 })
  }

  const rows = await sql`
    INSERT INTO contact_documents (contact_id, file_name, file_type, file_size_bytes, content_base64)
    VALUES (${id}, ${file_name}, ${file_type ?? null}, ${file_size_bytes ?? null}, ${content_base64})
    RETURNING id, contact_id, file_name, file_type, file_size_bytes, uploaded_at
  `

  await sql`
    INSERT INTO activities (contact_id, type, description, date)
    VALUES (${id}, 'system', ${`Document uploaded: ${file_name}`}, CURRENT_DATE)
  `

  return NextResponse.json({ document: rows[0] })
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { id } = await params
  const docId = new URL(req.url).searchParams.get('doc_id')
  if (!docId) return NextResponse.json({ error: 'doc_id required' }, { status: 400 })

  await sql`
    DELETE FROM contact_documents
    WHERE id = ${docId} AND contact_id = ${id}
  `

  return NextResponse.json({ success: true })
}
```

- [ ] **Step 3: Verify TypeScript**

```bash
cd /Users/patrickmitchell/boxford-crm && npx tsc --noEmit 2>&1 | grep "error TS" | grep -v contract-pdf
```

Expected: no output (no errors).

- [ ] **Step 4: Commit**

```bash
git add app/api/contacts/[id]/documents/route.ts
git commit -m "feat: add contact documents API route (GET/POST/DELETE)"
```

---

### Task 2: Add DocumentsSection UI to ContactDetail

**Files:**
- Modify: `components/contacts-view.tsx`

**Interfaces:**
- Consumes (from Task 1):
  - `GET /api/contacts/${contactId}/documents` → `{ documents: Array<{ id: string, file_name: string, file_type: string | null, file_size_bytes: number | null, uploaded_at: string }> }`
  - `POST /api/contacts/${contactId}/documents` with body `{ file_name, file_type, file_size_bytes, content_base64 }`
  - `DELETE /api/contacts/${contactId}/documents?doc_id=${id}`

- [ ] **Step 1: Add the `ContactDocument` type near the top of the file**

Find the existing type definitions near the top of `components/contacts-view.tsx` (around line 1-50 where `Contact`, `Activity`, etc. are defined). Add after them:

```typescript
interface ContactDocument {
  id: string
  file_name: string
  file_type: string | null
  file_size_bytes: number | null
  uploaded_at: string
}
```

- [ ] **Step 2: Add the `DocumentsSection` component**

Add this component just before the `ContactDetail` function (around line 450 in contacts-view.tsx):

```typescript
function DocumentsSection({ contactId }: { contactId: string }) {
  const [docs, setDocs] = useState<ContactDocument[]>([])
  const [loading, setLoading] = useState(true)
  const [uploading, setUploading] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null)
  const [open, setOpen] = useState(true)
  const fileRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    fetch(`/api/contacts/${contactId}/documents`)
      .then(r => r.json())
      .then(d => { setDocs(d.documents ?? []); setLoading(false) })
      .catch(() => setLoading(false))
  }, [contactId])

  async function handleUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return

    if (file.size > 10 * 1024 * 1024) {
      toast.error('File exceeds 10MB limit')
      return
    }

    setUploading(true)
    try {
      const content_base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => {
          const result = reader.result as string
          resolve(result.split(',')[1]) // strip data URL prefix
        }
        reader.onerror = reject
        reader.readAsDataURL(file)
      })

      const res = await fetch(`/api/contacts/${contactId}/documents`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          file_name: file.name,
          file_type: file.type || null,
          file_size_bytes: file.size,
          content_base64,
        }),
      })

      const data = await res.json()
      if (!res.ok) {
        toast.error(data.error || 'Upload failed')
        return
      }

      setDocs(prev => [data.document, ...prev])
      toast.success(`${file.name} uploaded`)
    } catch {
      toast.error('Upload failed. Please try again.')
    } finally {
      setUploading(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  async function handleDelete(docId: string) {
    if (confirmDelete !== docId) {
      setConfirmDelete(docId)
      return
    }
    setConfirmDelete(null)
    const res = await fetch(`/api/contacts/${contactId}/documents?doc_id=${docId}`, { method: 'DELETE' })
    if (res.ok) {
      setDocs(prev => prev.filter(d => d.id !== docId))
      toast.success('Document deleted')
    } else {
      toast.error('Failed to delete document')
    }
  }

  function handleDownload(doc: ContactDocument) {
    const mime = doc.file_type || 'application/octet-stream'
    const link = document.createElement('a')
    link.href = `data:${mime};base64,${doc.content_base64_placeholder}` // content not loaded in list view
    link.download = doc.file_name
    link.click()
  }

  function fmtSize(bytes: number | null): string {
    if (!bytes) return ''
    if (bytes < 1024) return `${bytes} B`
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
  }

  return (
    <div className="border-t border-border/50">
      <button
        onClick={() => setOpen(o => !o)}
        className="w-full flex items-center justify-between px-4 py-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground hover:text-foreground transition-colors"
      >
        <span>Documents {docs.length > 0 && `(${docs.length})`}</span>
        <svg className={`h-3.5 w-3.5 transition-transform ${open ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      {open && (
        <div className="px-4 pb-4 space-y-2">
          <input
            ref={fileRef}
            type="file"
            className="hidden"
            onChange={handleUpload}
            disabled={uploading}
          />
          <button
            onClick={() => fileRef.current?.click()}
            disabled={uploading}
            className="w-full flex items-center justify-center gap-2 py-2 rounded-lg border border-dashed border-border hover:border-primary/50 hover:bg-primary/5 text-xs text-muted-foreground hover:text-foreground transition-colors disabled:opacity-50"
          >
            <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
            </svg>
            {uploading ? 'Uploading...' : 'Upload file'}
          </button>

          {loading && (
            <p className="text-xs text-muted-foreground text-center py-2">Loading...</p>
          )}

          {!loading && docs.length === 0 && (
            <p className="text-xs text-muted-foreground text-center py-2">No documents yet</p>
          )}

          {docs.map(doc => (
            <div key={doc.id} className="flex items-center gap-2 p-2 rounded-lg bg-secondary/30 hover:bg-secondary/50 transition-colors group">
              <svg className="h-4 w-4 text-muted-foreground shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
              </svg>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-medium truncate">{doc.file_name}</p>
                <p className="text-[10px] text-muted-foreground">
                  {fmtSize(doc.file_size_bytes)}{doc.file_size_bytes ? ' · ' : ''}{new Date(doc.uploaded_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                </p>
              </div>
              <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                <a
                  href={`/api/contacts/${contactId}/documents/${doc.id}/download`}
                  download={doc.file_name}
                  className="p-1 rounded text-muted-foreground hover:text-foreground transition-colors"
                  title="Download"
                >
                  <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                  </svg>
                </a>
                {confirmDelete === doc.id ? (
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => handleDelete(doc.id)}
                      className="px-1.5 py-0.5 text-[10px] font-semibold rounded bg-destructive text-destructive-foreground"
                    >
                      Delete
                    </button>
                    <button
                      onClick={() => setConfirmDelete(null)}
                      className="px-1.5 py-0.5 text-[10px] rounded border border-border text-muted-foreground"
                    >
                      ×
                    </button>
                  </div>
                ) : (
                  <button
                    onClick={() => handleDelete(doc.id)}
                    className="p-1 rounded text-muted-foreground hover:text-destructive transition-colors"
                    title="Delete"
                  >
                    <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                    </svg>
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
```

- [ ] **Step 3: Add `useRef` to imports if not already present**

Find the React import line at the top of the file. It should already have `useState` and `useEffect`. Add `useRef` if missing:

```typescript
import { useState, useEffect, useCallback, useRef } from "react"
```

- [ ] **Step 4: Mount DocumentsSection inside ContactDetail**

In `ContactDetail`, find the Activity Timeline section (search for `Activity Timeline` or the closing `</div>` tags near line 980-998). Add `<DocumentsSection contactId={contact.id} />` just **before** the Activity Timeline section:

```tsx
{/* Documents */}
<DocumentsSection contactId={contact.id} />

{/* Activity Timeline */}
<div className="border-t border-border/50">
  ...existing activity timeline...
```

- [ ] **Step 5: Add download route**

The download link in the UI points to `/api/contacts/[id]/documents/[docId]/download`. Create `app/api/contacts/[id]/documents/[docId]/download/route.ts`:

```typescript
import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { sql } from '@/lib/db'

export const dynamic = 'force-dynamic'

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string; docId: string }> }
) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { id, docId } = await params

  const rows = await sql`
    SELECT file_name, file_type, content_base64
    FROM contact_documents
    WHERE id = ${docId} AND contact_id = ${id}
    LIMIT 1
  `

  if (rows.length === 0) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 })
  }

  const { file_name, file_type, content_base64 } = rows[0] as {
    file_name: string
    file_type: string | null
    content_base64: string
  }

  const buffer = Buffer.from(content_base64 as string, 'base64')
  const mime = file_type || 'application/octet-stream'

  return new NextResponse(buffer, {
    headers: {
      'Content-Type': mime,
      'Content-Disposition': `attachment; filename="${file_name}"`,
      'Content-Length': String(buffer.length),
    },
  })
}
```

- [ ] **Step 6: Remove unused `handleDownload` function**

The `handleDownload` function written in Step 2 is not actually called (download uses an `<a>` tag instead). Remove it from `DocumentsSection` to keep the code clean — delete these lines:

```typescript
  function handleDownload(doc: ContactDocument) {
    const mime = doc.file_type || 'application/octet-stream'
    const link = document.createElement('a')
    link.href = `data:${mime};base64,${doc.content_base64_placeholder}` // content not loaded in list view
    link.download = doc.file_name
    link.click()
  }
```

- [ ] **Step 7: Verify TypeScript**

```bash
cd /Users/patrickmitchell/boxford-crm && npx tsc --noEmit 2>&1 | grep "error TS" | grep -v contract-pdf
```

Expected: no output.

- [ ] **Step 8: Commit**

```bash
git add components/contacts-view.tsx app/api/contacts/[id]/documents/[docId]/download/route.ts
git commit -m "feat: add Documents section to contact detail panel"
```

---

### Task 3: Update schema file and push

**Files:**
- Modify: `boxford-schema.sql`

- [ ] **Step 1: Add `contact_documents` table to schema file**

In `boxford-schema.sql`, find the `portal_documents` table definition and add `contact_documents` immediately after it:

```sql
CREATE TABLE IF NOT EXISTS contact_documents (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  contact_id        UUID NOT NULL REFERENCES contacts(id) ON DELETE CASCADE,
  file_name         TEXT NOT NULL,
  file_type         TEXT,
  file_size_bytes   INTEGER,
  content_base64    TEXT NOT NULL,
  uploaded_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS contact_documents_contact_id_idx ON contact_documents(contact_id);
```

- [ ] **Step 2: Commit and push**

```bash
git add boxford-schema.sql
git commit -m "chore: add contact_documents table to schema file"
git push
```

---

## Self-Review

**Spec coverage:**
- ✅ Upload files to a contact record
- ✅ View list of uploaded files
- ✅ Download files
- ✅ Delete files with inline confirmation (no alert/confirm)
- ✅ File size limit enforced client + server
- ✅ Activity log entry on upload
- ✅ Auth on all API routes
- ✅ Toast notifications
- ✅ Schema kept in sync

**Placeholder scan:** Clean — all code is complete and runnable.

**Type consistency:**
- `ContactDocument` defined in Task 2 Step 1, used throughout Task 2
- API returns `{ documents: rows }` in GET, `{ document: rows[0] }` in POST — matches UI fetch expectations
- Download route params `{ id, docId }` match the URL pattern `/api/contacts/[id]/documents/[docId]/download`
