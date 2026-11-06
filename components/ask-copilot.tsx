"use client"

import { useState, useRef, useEffect } from "react"
import { Sparkles, Send, ChevronDown, ChevronUp, Loader2 } from "lucide-react"

interface AskResult {
  answer: string
  rows: Record<string, unknown>[]
  row_count: number
  sql: string
}

const SUGGESTIONS = [
  "Which leads haven't been touched in 7 days?",
  "How many deals are in each stage?",
  "Show me all opportunity-scored contacts",
  "Which contacts have no next action set?",
  "What tasks are overdue?",
  "Show open deals worth over $10k",
]

function ResultTable({ rows }: { rows: Record<string, unknown>[] }) {
  if (!rows.length) return null
  const cols = Object.keys(rows[0])
  return (
    <div className="overflow-x-auto rounded-md border border-border">
      <table className="w-full text-xs">
        <thead>
          <tr className="border-b border-border bg-secondary/40">
            {cols.map(c => (
              <th key={c} className="px-3 py-2 text-left font-medium text-muted-foreground uppercase tracking-wider whitespace-nowrap">
                {c.replace(/_/g, " ")}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i} className="border-b border-border/60 hover:bg-secondary/20 transition-colors">
              {cols.map(c => (
                <td key={c} className="px-3 py-2 text-foreground/80 whitespace-nowrap max-w-[200px] truncate tabular-nums">
                  {row[c] === null || row[c] === undefined ? (
                    <span className="text-muted-foreground/40">—</span>
                  ) : typeof row[c] === "boolean" ? (
                    row[c] ? "Yes" : "No"
                  ) : (
                    String(row[c])
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function AskCopilot({ seedMessage }: { seedMessage?: string }) {
  const [question, setQuestion] = useState("")
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState<AskResult | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [showSql, setShowSql] = useState(false)
  const [showTable, setShowTable] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    inputRef.current?.focus()
  }, [])

  useEffect(() => {
    if (seedMessage) {
      setQuestion(seedMessage)
      inputRef.current?.focus()
    }
  }, [seedMessage])

  async function handleAsk(q?: string) {
    const query = q ?? question
    if (!query.trim() || loading) return
    setQuestion(query)
    setLoading(true)
    setError(null)
    setResult(null)
    setShowSql(false)
    setShowTable(false)

    try {
      const res = await fetch("/api/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: query }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || "Request failed")
      setResult(data)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong")
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="flex flex-col h-full p-4 sm:p-6 max-w-4xl mx-auto space-y-5 overflow-y-auto">
      <div className="flex items-start gap-3">
        <div className="flex items-center justify-center w-8 h-8 rounded-md bg-primary/10 ring-1 ring-primary/25 shrink-0">
          <Sparkles className="h-4 w-4 text-primary" />
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-base font-semibold text-foreground">Ask Copilot</h1>
            <span className="text-[10px] uppercase tracking-wider text-muted-foreground border border-border rounded px-1.5 py-0.5">
              Suggest · Read
            </span>
          </div>
          <p className="text-xs text-muted-foreground mt-0.5">
            Read-only Q&amp;A over your CRM data. It does not draft outbound mail, move stages, or change records.
          </p>
        </div>
      </div>

      <div className="flex gap-2">
        <input
          ref={inputRef}
          value={question}
          onChange={e => setQuestion(e.target.value)}
          onKeyDown={e => {
            if (e.key === "Enter" && !e.nativeEvent.isComposing) {
              e.preventDefault()
              handleAsk()
            }
          }}
          placeholder="Which deals haven't moved in 2 weeks?"
          className="flex-1 bg-secondary/40 border border-border rounded-md px-4 py-3 text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-2 focus:ring-ring/40 focus:border-primary/50 transition-all"
          disabled={loading}
        />
        <button
          type="button"
          onClick={() => handleAsk()}
          disabled={loading || !question.trim()}
          className="flex items-center gap-2 px-4 py-3 rounded-md bg-primary hover:bg-primary/90 disabled:opacity-40 disabled:cursor-not-allowed text-primary-foreground text-sm font-medium transition-colors"
        >
          {loading ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Send className="h-4 w-4" />
          )}
          Ask
        </button>
      </div>

      {!result && !loading && !error && (
        <div className="space-y-3">
          <p className="text-xs text-muted-foreground uppercase tracking-wider font-medium">Try asking</p>
          <div className="flex flex-wrap gap-2">
            {SUGGESTIONS.map(s => (
              <button
                key={s}
                type="button"
                onClick={() => handleAsk(s)}
                className="px-3 py-1.5 rounded-full text-xs bg-secondary/50 border border-border text-muted-foreground hover:text-foreground hover:border-border hover:bg-secondary transition-all"
              >
                {s}
              </button>
            ))}
          </div>
        </div>
      )}

      {loading && (
        <div className="flex items-center gap-3 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin text-primary" />
          <span>Thinking...</span>
        </div>
      )}

      {error && (
        <div className="rounded-md border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {error}
        </div>
      )}

      {result && (
        <div className="space-y-4">
          <div className="rounded-md border border-border bg-card p-5 space-y-1">
            <div className="flex items-center gap-2 mb-2">
              <Sparkles className="h-3.5 w-3.5 text-primary" />
              <span className="text-xs font-medium text-primary uppercase tracking-wider">Answer</span>
              <span className="text-[10px] text-muted-foreground border border-border rounded px-1.5 py-0.5">Read</span>
            </div>
            <p className="text-sm text-foreground leading-relaxed whitespace-pre-wrap">{result.answer}</p>
            {result.row_count > 0 && (
              <p className="text-xs text-muted-foreground pt-1 tabular-nums">
                {result.row_count} row{result.row_count !== 1 ? "s" : ""} returned
              </p>
            )}
          </div>

          {result.rows.length > 0 && (
            <div className="space-y-2">
              <button
                type="button"
                onClick={() => setShowTable(v => !v)}
                className="flex items-center gap-2 text-xs text-muted-foreground hover:text-foreground transition-colors"
              >
                {showTable ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                {showTable ? "Hide" : "Show"} raw data ({result.rows.length} rows)
              </button>
              {showTable && <ResultTable rows={result.rows} />}
            </div>
          )}

          <div className="space-y-2">
            <button
              type="button"
              onClick={() => setShowSql(v => !v)}
              className="flex items-center gap-2 text-xs text-muted-foreground hover:text-foreground transition-colors"
            >
              {showSql ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
              {showSql ? "Hide" : "Show"} SQL
            </button>
            {showSql && (
              <pre className="rounded-md border border-border bg-secondary/30 px-4 py-3 text-xs text-muted-foreground overflow-x-auto whitespace-pre-wrap font-mono">
                {result.sql}
              </pre>
            )}
          </div>

          <button
            type="button"
            onClick={() => { setResult(null); setQuestion(""); inputRef.current?.focus() }}
            className="text-xs text-muted-foreground hover:text-foreground transition-colors underline underline-offset-2"
          >
            Ask another question
          </button>
        </div>
      )}
    </div>
  )
}
