"use client"

import { useState, useRef } from "react"
import { X, Upload, AlertCircle } from "lucide-react"
import { parseCSV } from "@/lib/csv"
import { MAX_IMPORT_ROWS, type ImportResult } from "@/lib/contacts/import-types"

export function ImportCSVModal({ onClose, onImported }: { onClose: () => void; onImported: () => void }) {
  const [step, setStep] = useState<'upload' | 'preview' | 'done'>('upload')
  const [rows, setRows] = useState<Record<string, string>[]>([])
  const [result, setResult] = useState<ImportResult | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = ev => {
      const parsed = parseCSV(String(ev.target?.result ?? '')).filter(r => r.name || r.email)
      setRows(parsed)
      setError(parsed.length === 0 ? 'No rows with a name or email were found. Check that the first line contains column headers.' : null)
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
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError([data.error, data.detail].filter(Boolean).join(' — ') || `Import failed (HTTP ${res.status})`)
        return
      }
      setResult(data as ImportResult)
      setStep('done')
      if ((data as ImportResult).imported > 0) onImported()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Import failed. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-background/80 backdrop-blur-sm">
      <div className="w-full max-w-2xl rounded-2xl bg-card border border-border shadow-2xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-border/50">
          <h2 className="text-base font-semibold">Import Contacts</h2>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground p-1 rounded-lg hover:bg-secondary/50">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="p-6">
          {step === 'upload' && (
            <div className="space-y-4">
              <p className="text-sm text-muted-foreground">
                Upload a CSV with columns: <span className="font-mono text-xs">name, email, phone, company, title, workspace, contact_type, source, tags, notes, next_action, next_action_date</span>
              </p>
              <div
                className="border-2 border-dashed border-border rounded-xl p-12 text-center cursor-pointer hover:border-primary/50 transition-colors"
                onClick={() => fileRef.current?.click()}
              >
                <Upload className="h-8 w-8 text-muted-foreground mx-auto mb-3" />
                <p className="text-sm font-medium">Click to upload CSV</p>
                <p className="text-xs text-muted-foreground mt-1">Max {MAX_IMPORT_ROWS} rows</p>
                <input ref={fileRef} type="file" accept=".csv,text/csv" className="hidden" onChange={handleFile} />
              </div>
              <p className="text-xs text-muted-foreground">
                Tags should be semicolon-separated. Workspace must be one of: Real Estate, Consulting, Product, GravitasIndex. Unknown values default to Consulting/lead/import. Rows whose email already exists are skipped as duplicates.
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
                <p className="flex items-start gap-2 text-sm text-red-400 bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </p>
              )}
              <div className="flex gap-3 justify-end">
                <button onClick={() => { setStep('upload'); setError(null) }} className="px-4 py-2 text-sm rounded-lg border border-border hover:bg-secondary/50">Back</button>
                <button
                  onClick={doImport}
                  disabled={loading || rows.length === 0}
                  className="px-4 py-2 text-sm font-medium rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
                >
                  {loading ? 'Importing...' : `Import ${rows.length} rows`}
                </button>
              </div>
            </div>
          )}

          {step === 'done' && result && (
            <div className="py-4 space-y-4">
              <div className="text-center space-y-1">
                <div className="text-3xl font-bold text-foreground">{result.imported}</div>
                <p className="text-sm text-muted-foreground">
                  {result.imported === 1 ? 'contact imported' : 'contacts imported'} of {result.total}
                </p>
              </div>
              {(result.duplicates > 0 || result.skipped > 0) && (
                <div className="flex justify-center gap-4 text-xs text-muted-foreground">
                  {result.duplicates > 0 && <span>{result.duplicates} duplicate{result.duplicates === 1 ? '' : 's'} (email already exists)</span>}
                  {result.skipped > 0 && <span>{result.skipped} skipped</span>}
                </div>
              )}
              {result.errors.length > 0 && (
                <div className="rounded-lg border border-red-500/20 bg-red-500/5 p-3 max-h-48 overflow-y-auto">
                  <p className="text-xs font-semibold text-red-400 mb-1.5">Details</p>
                  <ul className="space-y-1 text-xs text-foreground/80">
                    {result.errors.map((msg, i) => <li key={i} className="font-mono break-all">{msg}</li>)}
                  </ul>
                </div>
              )}
              <div className="flex justify-center">
                <button onClick={onClose} className="px-5 py-2 text-sm font-medium rounded-lg bg-primary text-primary-foreground hover:bg-primary/90">Done</button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
