"use client"

import { useState, useRef, useEffect } from "react"
import { type DocumentInsight } from "@/lib/document-extractor"
import { toast } from "sonner"
import { DocumentInsightModal } from "./document-insight-modal"

export interface ContactDocument {
  id: string
  file_name: string
  file_type: string | null
  file_size_bytes: number | null
  uploaded_at: string
}

export function DocumentsSection({ contactId }: { contactId: string }) {
  const [docs, setDocs] = useState<ContactDocument[]>([])
  const [loading, setLoading] = useState(true)
  const [uploading, setUploading] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null)
  const [open, setOpen] = useState(true)
  const [analyzing, setAnalyzing] = useState<string | null>(null)
  const [insight, setInsight] = useState<{ docId: string; data: DocumentInsight } | null>(null)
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
      {insight && (
        <DocumentInsightModal
          contactId={contactId}
          docId={insight.docId}
          insight={insight.data}
          onClose={() => setInsight(null)}
          onApplied={() => {
            setInsight(null)
          }}
        />
      )}
    </div>
  )
}
