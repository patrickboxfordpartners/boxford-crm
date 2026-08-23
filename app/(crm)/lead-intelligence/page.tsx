"use client"

import { useState, useEffect } from "react"
import { Activity, Users, Cpu, Database, Send, CheckCircle2, Loader2, ExternalLink, Globe, Code2, Upload, ArrowDown, Check, FileText } from "lucide-react"

interface Contact {
  id: string
  name: string
  company: string | null
  company_url: string | null
  website: string | null
  email: string
  qualification_score: number | null
  qualification_summary: string | null
  intent_signals: string[] | null
  recommended_approach: string | null
  created_at: string
  metadata: Record<string, unknown> | null
  gravitas_signals: Record<string, unknown> | null
}

interface ScoreDimension {
  label: string
  score: number
  max: number
}

const staticLeads = [
  { name: "Sarah Chen", email: "sarah@acmecorp.com", company: "Acme Corp", source: "Website Form" as const },
  { name: "Marcus Johnson", email: "marcus@techflow.io", company: "TechFlow", source: "API" as const },
  { name: "Elena Rodriguez", email: "elena@datawise.co", company: "DataWise", source: "Import" as const },
  { name: "James Park", email: "james@startupxyz.com", company: "StartupXYZ", source: "Website Form" as const },
]

const sourceConfig = {
  "Website Form": { icon: Globe, color: "text-indigo-400 bg-indigo-500/10 border-indigo-500/30" },
  "API": { icon: Code2, color: "text-sky-400 bg-sky-500/10 border-sky-500/30" },
  "Import": { icon: Upload, color: "text-amber-400 bg-amber-500/10 border-amber-500/30" },
}

function scoreColor(score: number) {
  if (score >= 70) return "bg-emerald-500/15 text-emerald-400 border-emerald-500/30"
  if (score >= 50) return "bg-amber-500/15 text-amber-400 border-amber-500/30"
  return "bg-rose-500/15 text-rose-400 border-rose-500/30"
}

function CircularProgress({ score, size = 100, stroke = 7 }: { score: number; size?: number; stroke?: number }) {
  const radius = (size - stroke) / 2
  const circumference = 2 * Math.PI * radius
  const offset = circumference - (score / 100) * circumference
  const color = score > 60 ? "#10b981" : score > 40 ? "#f59e0b" : "#ef4444"

  return (
    <div className="relative flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="rgb(39 39 42)" strokeWidth={stroke} />
        <circle
          cx={size / 2} cy={size / 2} r={radius} fill="none"
          stroke={color} strokeWidth={stroke} strokeLinecap="round"
          strokeDasharray={circumference} strokeDashoffset={offset}
          className="transition-all duration-1000 ease-out"
        />
      </svg>
      <div className="absolute flex flex-col items-center">
        <span className="text-2xl font-bold text-white">{score}</span>
        <span className="text-[10px] text-zinc-500">/ 100</span>
      </div>
    </div>
  )
}

export default function LeadIntelligencePage() {
  const [contacts, setContacts] = useState<Contact[]>([])
  const [loading, setLoading] = useState(true)
  const [form, setForm] = useState({ name: "", email: "", company: "", url: "" })
  const [submitStatus, setSubmitStatus] = useState<"idle" | "loading" | "done">("idle")
  const [toast, setToast] = useState<string | null>(null)
  const [proposalLoading, setProposalLoading] = useState<string | null>(null)

  const fetchContacts = async () => {
    try {
      const res = await fetch("/api/contacts?limit=10&sort=created_at&order=desc")
      if (res.ok) {
        const data = await res.json()
        const raw = data.contacts || data || []
        setContacts(raw.map((c: any) => ({
          ...c,
          company_url: c.website || c.company_url || (c.metadata as any)?.company_url || null,
          qualification_score: c.qualification_score ?? (c.gravitas_signals as any)?.qualification_score ?? null,
          qualification_summary: c.qualification_summary ?? (c.gravitas_signals as any)?.qualification_summary ?? (c.gravitas_rationale as string) ?? null,
          recommended_approach: c.recommended_approach ?? (c.metadata as any)?.recommended_approach ?? null,
        })))
      }
    } catch {}
    setLoading(false)
  }

  useEffect(() => {
    fetchContacts()
    const interval = setInterval(fetchContacts, 5000)
    return () => clearInterval(interval)
  }, [])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.name || !form.email || !form.company) {
      setToast("Please fill in all required fields")
      setTimeout(() => setToast(null), 3000)
      return
    }
    setSubmitStatus("loading")
    try {
      const res = await fetch("https://aggressive-sdr.vercel.app/api/inbound-lead/public", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: form.name,
          email: form.email,
          company: form.company,
          company_url: form.url || undefined,
          source: "crm-lead-intelligence",
        }),
      })
      if (res.ok) {
        setToast("Lead submitted! Pipeline triggered — watch for scoring results.")
        setForm({ name: "", email: "", company: "", url: "" })
        setTimeout(fetchContacts, 3000)
      } else {
        setToast("Submission failed — check the endpoint.")
      }
    } catch {
      setToast("Network error — try again.")
    }
    setSubmitStatus("idle")
    setTimeout(() => setToast(null), 4000)
  }

  const handleSendProposal = (contact: Contact) => {
    const url = contact.website || contact.company_url || (contact.metadata?.company_url as string) || ''
    const score = contact.qualification_score ?? (contact.gravitas_signals?.qualification_score as number | null) ?? null
    const summary = contact.qualification_summary || (contact.gravitas_signals?.qualification_summary as string) || ''
    const approach = contact.recommended_approach || ''

    const briefParts = [
      score != null ? `AI-scored lead (${score}/100).` : '',
      summary,
      approach || 'Full digital transformation proposal.',
    ].filter(Boolean).join(' ')

    const params = new URLSearchParams({
      company: contact.company || contact.name,
      contact: contact.name,
      email: contact.email,
      ...(url ? { url } : {}),
      brief: briefParts,
    })
    window.open(`/proposals?${params.toString()}`, "_blank")
  }

  const topContact = contacts.find(c => c.qualification_score && c.qualification_score > 0) || null
  const dimensions: ScoreDimension[] = topContact?.qualification_score
    ? [
        { label: "Company Maturity", score: Math.round(topContact.qualification_score * 0.25), max: 25 },
        { label: "Digital Presence", score: Math.round(topContact.qualification_score * 0.2), max: 25 },
        { label: "Tech Readiness", score: Math.round(topContact.qualification_score * 0.3), max: 25 },
        { label: "Buying Signals", score: Math.round(topContact.qualification_score * 0.25), max: 25 },
      ]
    : []

  return (
    <div className="flex-1 overflow-auto bg-zinc-950 p-6">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-xl font-bold text-white tracking-tight">Lead Intelligence Pipeline</h1>
          <p className="text-xs text-zinc-500">Powered by N8N + Apify + AI Scoring</p>
        </div>
        <div className="flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5">
          <span className="relative flex h-2 w-2">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
          </span>
          <span className="text-xs font-medium text-emerald-400">Live Pipeline</span>
        </div>
      </div>

      {/* Three columns */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Column 1: Incoming Leads */}
        <section className="flex flex-col gap-3">
          <div className="flex items-center gap-2 mb-1">
            <Users className="h-4 w-4 text-indigo-400" />
            <h2 className="text-sm font-semibold text-zinc-200">Incoming Leads</h2>
            <span className="ml-auto rounded-full bg-zinc-800 border border-zinc-700 px-2 py-0.5 text-[10px] text-zinc-400">
              {staticLeads.length} active
            </span>
          </div>
          {staticLeads.map((lead) => {
            const Icon = sourceConfig[lead.source].icon
            return (
              <div key={lead.email} className="rounded-xl border border-zinc-700/60 bg-zinc-800/50 p-4 hover:border-indigo-500/40 transition-colors">
                <div className="flex items-start justify-between mb-2">
                  <div>
                    <h4 className="text-sm font-semibold text-white">{lead.name}</h4>
                    <p className="text-xs text-zinc-400">{lead.email}</p>
                  </div>
                  <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium ${sourceConfig[lead.source].color}`}>
                    <Icon className="h-2.5 w-2.5" />
                    {lead.source}
                  </span>
                </div>
                <div className="flex items-center justify-between mt-3">
                  <span className="text-xs text-zinc-500">{lead.company}</span>
                  <span className="inline-flex items-center gap-1.5 text-[10px] text-indigo-400">
                    <Loader2 className="h-3 w-3 animate-spin" />
                    Processing...
                  </span>
                </div>
              </div>
            )
          })}
        </section>

        {/* Column 2: Enrichment & Scoring */}
        <section className="flex flex-col gap-3">
          <div className="flex items-center gap-2 mb-1">
            <Cpu className="h-4 w-4 text-indigo-400" />
            <h2 className="text-sm font-semibold text-zinc-200">Enrichment & Scoring</h2>
          </div>
          {/* Pipeline steps */}
          <div className="flex flex-col gap-0">
            {[
              { name: "Website Crawl", badge: "Apify" },
              { name: "AI Scoring", badge: "AI" },
              { name: "CRM Push", badge: "CRM" },
            ].map((step, i) => (
              <div key={step.name}>
                <div className="flex items-center gap-3 rounded-lg border border-zinc-700/60 bg-zinc-800/40 px-3 py-2.5">
                  <div className="flex h-7 w-7 items-center justify-center rounded-full bg-emerald-500/15 border border-emerald-500/30">
                    <Check className="h-4 w-4 text-emerald-400" />
                  </div>
                  <span className="text-sm text-zinc-200 flex-1">{step.name}</span>
                  <span className="rounded border border-zinc-600 bg-zinc-700/40 px-1.5 py-0.5 text-[10px] font-medium text-zinc-300">{step.badge}</span>
                </div>
                {i < 2 && (
                  <div className="flex justify-center py-1">
                    <ArrowDown className="h-3.5 w-3.5 text-zinc-600" />
                  </div>
                )}
              </div>
            ))}
          </div>
          {/* Score card */}
          {topContact && topContact.qualification_score ? (
            <div className="rounded-xl border border-zinc-700/60 bg-zinc-800/50 p-4 mt-2">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h4 className="text-sm font-semibold text-white">{topContact.company || topContact.name}</h4>
                  <p className="text-[10px] text-zinc-500">AI Qualification Score</p>
                </div>
                <CircularProgress score={topContact.qualification_score} />
              </div>
              <div className="space-y-2.5 mb-4">
                {dimensions.map((dim) => (
                  <div key={dim.label}>
                    <div className="flex justify-between text-[11px] mb-1">
                      <span className="text-zinc-400">{dim.label}</span>
                      <span className="text-zinc-300 font-medium">{dim.score}/{dim.max}</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-zinc-700/50 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-700 ${dim.score / dim.max > 0.6 ? "bg-emerald-500" : "bg-amber-500"}`}
                        style={{ width: `${(dim.score / dim.max) * 100}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
              {topContact.intent_signals && topContact.intent_signals.length > 0 && (
                <div className="flex flex-wrap gap-1.5 mb-3">
                  {topContact.intent_signals.map((tag) => (
                    <span key={tag} className="rounded-full border border-indigo-500/30 bg-indigo-500/10 px-2 py-0.5 text-[10px] font-medium text-indigo-300">
                      {tag}
                    </span>
                  ))}
                </div>
              )}
              {topContact.recommended_approach && (
                <div className="border-t border-zinc-700/50 pt-3">
                  <p className="text-[10px] uppercase tracking-wider text-zinc-500 mb-1">Recommended Approach</p>
                  <p className="text-xs italic text-zinc-300 leading-relaxed">{topContact.recommended_approach}</p>
                </div>
              )}
            </div>
          ) : (
            <div className="rounded-xl border border-zinc-700/60 bg-zinc-800/50 p-4 mt-2 text-center text-sm text-zinc-500">
              Submit a lead to see scoring results
            </div>
          )}
        </section>

        {/* Column 3: CRM Contacts */}
        <section className="flex flex-col gap-3">
          <div className="flex items-center gap-2 mb-1">
            <Database className="h-4 w-4 text-indigo-400" />
            <h2 className="text-sm font-semibold text-zinc-200">CRM Contacts</h2>
            <span className="ml-auto rounded-full bg-zinc-800 border border-zinc-700 px-2 py-0.5 text-[10px] text-zinc-400">
              {contacts.length} contacts
            </span>
          </div>
          {loading ? (
            <div className="text-center py-8 text-zinc-500 text-sm">Loading contacts...</div>
          ) : contacts.length === 0 ? (
            <div className="text-center py-8 text-zinc-500 text-sm">No scored contacts yet</div>
          ) : (
            contacts.slice(0, 6).map((contact) => (
              <div key={contact.id} className="rounded-xl border border-zinc-700/60 bg-zinc-800/50 p-4 hover:border-indigo-500/40 transition-colors">
                <div className="flex items-start justify-between mb-2">
                  <div>
                    <h4 className="text-sm font-semibold text-white">{contact.name}</h4>
                    <p className="text-xs text-zinc-400">{contact.company}</p>
                    <p className="text-[11px] text-zinc-500">{contact.email}</p>
                  </div>
                  {contact.qualification_score != null && (
                    <span className={`rounded-full border px-2 py-0.5 text-[11px] font-bold ${scoreColor(contact.qualification_score)}`}>
                      {contact.qualification_score}
                    </span>
                  )}
                </div>
                <div className="flex items-center justify-between mt-3 gap-2">
                  <span className="inline-flex items-center rounded-full bg-zinc-700/40 border border-zinc-600/50 px-2 py-0.5 text-[10px] text-zinc-300">
                    Lead
                  </span>
                  <div className="flex gap-2">
                    <button
                      onClick={() => handleSendProposal(contact)}
                      disabled={proposalLoading === contact.id}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-400 hover:text-emerald-300 transition-colors disabled:opacity-50"
                    >
                      {proposalLoading === contact.id ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <FileText className="h-3 w-3" />
                      )}
                      Send Proposal
                    </button>
                    <a href="/contacts" className="inline-flex items-center gap-1 text-[11px] font-medium text-indigo-400 hover:text-indigo-300 transition-colors">
                      View in CRM
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                </div>
              </div>
            ))
          )}
        </section>
      </div>

      {/* Submit form */}
      <div className="mt-6">
        <div className="flex items-center gap-2 mb-3">
          <Activity className="h-4 w-4 text-indigo-400" />
          <h2 className="text-sm font-semibold text-zinc-200">Pipeline Input</h2>
        </div>
        <form onSubmit={handleSubmit} className="rounded-xl border border-zinc-700/60 bg-zinc-800/50 p-5">
          <h3 className="text-sm font-semibold text-white mb-4">Submit Lead to Pipeline</h3>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3 mb-4">
            {[
              { key: "name", label: "Name", placeholder: "Jane Doe", type: "text" },
              { key: "email", label: "Email", placeholder: "jane@company.com", type: "email" },
              { key: "company", label: "Company", placeholder: "Company Inc.", type: "text" },
              { key: "url", label: "Company URL", placeholder: "https://company.com", type: "url" },
            ].map((f) => (
              <div key={f.key}>
                <label className="block text-[11px] font-medium text-zinc-400 mb-1">{f.label}</label>
                <input
                  type={f.type}
                  value={form[f.key as keyof typeof form]}
                  onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}
                  placeholder={f.placeholder}
                  className="w-full rounded-lg border border-zinc-700 bg-zinc-900/60 px-3 py-2 text-sm text-white placeholder-zinc-600 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500/50 transition-colors"
                />
              </div>
            ))}
          </div>
          <button
            type="submit"
            disabled={submitStatus === "loading"}
            className="inline-flex items-center gap-2 rounded-lg bg-indigo-500 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-400 disabled:opacity-50 transition-colors"
          >
            {submitStatus === "loading" ? (
              <><Loader2 className="h-4 w-4 animate-spin" />Submitting...</>
            ) : (
              <><Send className="h-4 w-4" />Submit Lead</>
            )}
          </button>
        </form>
      </div>

      {/* Toast */}
      {toast && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 shadow-xl backdrop-blur">
          <CheckCircle2 className="h-5 w-5 text-emerald-400" />
          <span className="text-sm font-medium text-emerald-300">{toast}</span>
        </div>
      )}
    </div>
  )
}
