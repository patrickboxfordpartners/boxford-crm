"use client"

import { useState, useRef } from "react"
import { X, Upload } from "lucide-react"

interface ImportResult {
  imported: number
  skipped: number
  duplicates?: number
  errors?: string[]
}

export function ImportCSVModal({ onClose, onImported }: { onClose: () => void; onImported: () => void }) {
  const [step, setStep] = useState<'upload' | 'preview' | 'done'>('upload')
  const [rows, setRows] = useState<Record<string, string>[]>([])
  const [result, setResult] = useState<ImportResult | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  function parseCSV(text: string): Record<string, string>[] {
    const lines = text.replace(/^\uFEFF/, '').trim().split(/\r?\n/)
    if (lines.length < 2) return []
    const headers = lines[0].split(',').map(h => h.replace(/^"|"$/g, '').trim().toLowerCase().replace(/ /g, '_'))
    return lines.slice(1).map(line => {
      const vals = line.match(/(".*?"|[^,]+|(?<=,)(?=,)|^(?=,)|(?<=,)$)/g) || []
      const obj: Record<string, string> = {}
      headers.forEach((h, i) => { obj[h] = (vals[i] || '').replace(/^"|"$/g, '').trim() })
      return obj
    }).filter(r => r.name || r.email)
  }

  function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = ev => {
      const parsed = parseCSV(ev.target?.result as string)
      setRows(parsed)
      setStep('preview')
    }
    reader.readAsText(file)
  }

  async function doImport() {
    setLoading(true)
    setError(null)
    try {
      const res = await fetch('/api/contacts/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rows }),
      })
      const data = await res.json().catch(() => null)
      if (!res.ok || !data || typeof data.imported !== 'number') {
        setError(data?.error || `Import failed (HTTP ${res.status}). Please try again.`)
        return
      }
      setResult(data as ImportResult)
      setStep('done')
    } catch {
      setError('Import failed. Please check your connection and try again.')
    } finally {
      setLoading(false)
    }
  }

  function finish() {
    if (result && result.imported > 0) onImported()
    else onClose()
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-background/80 backdrop-blur-sm">
      <div className="w-full max-w-2xl rounded-2xl bg-card border border-border shadow-2xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-border/50">
          <h2 className="text-base font-semibold">Import Contacts</h2>
          <button onClick={finish} className="text-muted-foreground hover:text-foreground p-1 rounded-lg hover:bg-secondary/50">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="p-6">
          {step === 'upload' && (
            <div className="space-y-4">
              <p className="text-sm text-muted-foreground">
                Upload a CSV with columns: <span className="font-mono text-xs">name, email, phone, company, title, workspace, contact_type, source, tags, notes</span>
              </p>
              <div
                className="border-2 border-dashed border-border rounded-xl p-12 text-center cursor-pointer hover:border-primary/50 transition-colors"
                onClick={() => fileRef.current?.click()}
              >
                <Upload className="h-8 w-8 text-muted-foreground mx-auto mb-3" />
                <p className="text-sm font-medium">Click to upload CSV</p>
                <p className="text-xs text-muted-foreground mt-1">Max 500 rows</p>
                <input ref={fileRef} type="file" accept=".csv" className="hidden" onChange={handleFile} />
              </div>
              <p className="text-xs text-muted-foreground">
                Tags should be semicolon-separated. Workspace must be one of: Real Estate, Consulting, Product, GravitasIndex. Unknown values default to Consulting/lead/import.
              </p>
            </div>
          )}

          {step === 'preview' && (
            <div className="space-y-4">
              <p className="text-sm text-muted-foreground">{rows.length} rows detected. Preview (first 5):</p>
              <div className="overflow-x-auto rounded-lg border border-border">
                <table className="w-full text-xs">
                  <thead className="bg-secondary/50">
                    <tr>
                      {['name','email','company','workspace','contact_type'].map(h => (
                        <th key={h} className="px-3 py-2 text-left font-semibold text-muted-foreground uppercase tracking-wider">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {rows.slice(0,5).map((row, i) => (
                      <tr key={i}>
                        {['name','email','company','workspace','contact_type'].map(h => (
                          <td key={h} className="px-3 py-2 truncate max-w-[120px]">{row[h] || '-'}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {error && (
                <p className="text-sm text-red-400 bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2">{error}</p>
              )}
              <div className="flex gap-3 justify-end">
                <button onClick={() => { setError(null); setStep('upload') }} className="px-4 py-2 text-sm rounded-lg border border-border hover:bg-secondary/50">Back</button>
                <button
                  onClick={doImport}
                  disabled={loading}
                  className="px-4 py-2 text-sm font-medium rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
                >
                  {loading ? 'Importing...' : `Import ${rows.length} rows`}
                </button>
              </div>
            </div>
          )}

          {step === 'done' && result && (
            <div className="text-center py-6 space-y-3">
              <div className="text-3xl font-bold text-foreground">{result.imported}</div>
              <p className="text-sm text-muted-foreground">contacts imported</p>
              {(result.duplicates ?? 0) > 0 && <p className="text-xs text-muted-foreground">{result.duplicates} skipped (already in CRM)</p>}
              {result.skipped > 0 && <p className="text-xs text-muted-foreground">{result.skipped} skipped (missing name/email or invalid)</p>}
              {result.errors && result.errors.length > 0 && (
                <ul className="text-left text-xs text-red-400 bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2 space-y-1 max-h-32 overflow-y-auto">
                  {result.errors.map((e, i) => <li key={i} className="truncate">{e}</li>)}
                </ul>
              )}
              <button onClick={finish} className="mt-4 px-5 py-2 text-sm font-medium rounded-lg bg-primary text-primary-foreground hover:bg-primary/90">Done</button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
