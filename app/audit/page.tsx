"use client"

import { useState } from "react"

interface SiteAnalysis {
  url: string
  title: string
  description: string
  techStack: string[]
  analytics: string[]
  socialLinks: string[]
  issues: { category: string; severity: "critical" | "warning" | "info"; detail: string }[]
  mobile: { hasViewport: boolean; hasResponsiveHints: boolean }
  seo: { hasTitle: boolean; hasDescription: boolean; hasOgTags: boolean; hasCanonical: boolean; hasRobotsTxt: boolean; hasSitemap: boolean; hasSchema: boolean; h1Count: number; h2Count: number; titleLength: number; descriptionLength: number }
  performance: { htmlSize: number; externalScripts: number; externalStylesheets: number; imageCount: number; imagesWithoutAlt: number; hasLazyLoading: boolean; hasWebP: boolean }
  security: { ssl: boolean; hasHSTS: boolean; hasCSP: boolean; hasXFrame: boolean }
  content: { hasContactInfo: boolean; hasCookieBanner: boolean; hasLiveChat: boolean; hasBlog: boolean; hasEmailCapture: boolean; hasCTA: boolean; copyrightYear: string | null }
  ssl: boolean
  loadTimeMs: number
  scores: { seo: number; performance: number; mobile: number; security: number; content: number; overall: number }
}

function scoreColor(score: number) {
  if (score >= 80) return "text-green-600"
  if (score >= 60) return "text-amber-600"
  return "text-red-600"
}

function scoreBg(score: number) {
  if (score >= 80) return "bg-green-50 border-green-200"
  if (score >= 60) return "bg-amber-50 border-amber-200"
  return "bg-red-50 border-red-200"
}

function severityBadge(severity: string) {
  if (severity === "critical") return "bg-red-100 text-red-700"
  if (severity === "warning") return "bg-amber-100 text-amber-700"
  return "bg-gray-100 text-gray-600"
}

export default function AuditPage() {
  const [url, setUrl] = useState("")
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState<SiteAnalysis | null>(null)
  const [error, setError] = useState("")

  async function runAudit(e: React.FormEvent) {
    e.preventDefault()
    if (!url.trim()) return

    setLoading(true)
    setError("")
    setResult(null)

    try {
      const res = await fetch("/api/audit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: url.trim() }),
      })
      if (!res.ok) throw new Error(`Failed: ${res.status}`)
      const data = await res.json()
      setResult(data)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Audit failed")
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="max-w-4xl mx-auto p-8">
      <h1 className="text-2xl font-bold mb-2">Site Audit</h1>
      <p className="text-gray-500 mb-6">Run a quick digital health check on any URL.</p>

      <form onSubmit={runAudit} className="flex gap-3 mb-8">
        <input
          type="text"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="https://example.com"
          className="flex-1 px-4 py-2 bg-white text-gray-900 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500 placeholder:text-gray-400"
        />
        <button
          type="submit"
          disabled={loading}
          className="px-6 py-2 bg-emerald-600 text-white font-medium rounded-lg hover:bg-emerald-700 disabled:opacity-50"
        >
          {loading ? "Scanning..." : "Audit"}
        </button>
      </form>

      {error && <p className="text-red-600 mb-4">{error}</p>}

      {result && (
        <div className="space-y-6">
          {/* Overall Score */}
          <div className="flex items-center gap-6">
            <div className={`w-20 h-20 rounded-full border-4 flex items-center justify-center ${scoreBg(result.scores.overall)}`}>
              <span className={`text-3xl font-bold ${scoreColor(result.scores.overall)}`}>{result.scores.overall}</span>
            </div>
            <div>
              <p className="font-semibold text-lg">{result.title || result.url}</p>
              <p className="text-sm text-gray-500">
                {result.issues.filter(i => i.severity === "critical").length} critical
                {" "}&middot;{" "}
                {result.issues.filter(i => i.severity === "warning").length} warnings
                {" "}&middot;{" "}
                {result.issues.filter(i => i.severity === "info").length} notes
              </p>
            </div>
          </div>

          {/* Score Cards */}
          <div className="grid grid-cols-5 gap-3">
            {[
              ["SEO", result.scores.seo],
              ["Speed", result.scores.performance],
              ["Mobile", result.scores.mobile],
              ["Security", result.scores.security],
              ["Conversion", result.scores.content],
            ].map(([label, score]) => (
              <div key={label as string} className={`text-center p-3 rounded-lg border ${scoreBg(score as number)}`}>
                <div className={`text-2xl font-bold ${scoreColor(score as number)}`}>{score as number}</div>
                <div className="text-xs text-gray-500 mt-1">{label as string}</div>
              </div>
            ))}
          </div>

          {/* Tech + Analytics */}
          <div className="grid grid-cols-2 gap-6">
            <div>
              <h3 className="text-xs font-bold uppercase text-gray-500 mb-2">Tech Stack</h3>
              <div className="flex flex-wrap gap-1">
                {result.techStack.map(t => (
                  <span key={t} className="px-2 py-0.5 bg-gray-100 rounded text-sm">{t}</span>
                ))}
              </div>
            </div>
            <div>
              <h3 className="text-xs font-bold uppercase text-gray-500 mb-2">Analytics</h3>
              <div className="flex flex-wrap gap-1">
                {result.analytics.length ? result.analytics.map(a => (
                  <span key={a} className="px-2 py-0.5 bg-green-50 border border-green-200 rounded text-sm text-green-700">{a}</span>
                )) : <span className="text-red-600 font-medium text-sm">None detected</span>}
              </div>
            </div>
          </div>

          {/* Performance */}
          <div className="grid grid-cols-4 gap-4 p-4 bg-gray-50 rounded-lg border">
            <div>
              <div className="text-xs text-gray-500">Load Time</div>
              <div className={`font-bold ${result.loadTimeMs > 3000 ? "text-red-600" : "text-green-600"}`}>{(result.loadTimeMs / 1000).toFixed(2)}s</div>
            </div>
            <div>
              <div className="text-xs text-gray-500">HTML Size</div>
              <div className="font-bold">{(result.performance.htmlSize / 1024).toFixed(0)}KB</div>
            </div>
            <div>
              <div className="text-xs text-gray-500">Ext. Scripts</div>
              <div className={`font-bold ${result.performance.externalScripts > 15 ? "text-red-600" : ""}`}>{result.performance.externalScripts}</div>
            </div>
            <div>
              <div className="text-xs text-gray-500">Images</div>
              <div className="font-bold">{result.performance.imageCount} ({result.performance.imagesWithoutAlt} no alt)</div>
            </div>
          </div>

          {/* Issues */}
          {result.issues.length > 0 && (
            <div>
              <h3 className="text-sm font-bold uppercase text-gray-500 mb-3">Issues</h3>
              <div className="space-y-2">
                {result.issues.map((issue, i) => (
                  <div key={i} className="flex items-start gap-2 text-sm">
                    <span className={`px-2 py-0.5 rounded text-xs font-semibold shrink-0 ${severityBadge(issue.severity)}`}>
                      {issue.category}
                    </span>
                    <span className="text-gray-700">{issue.detail}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
