"use client"

import { useEffect, useState } from "react"
import { GitMerge, Trophy, DollarSign, TrendingUp, Plus, X, Check } from "lucide-react"
import { useCRM } from "@/lib/crm-context"

interface ReferralRow {
  id: string
  referrer_name: string
  referrer_email: string
  referred_name: string
  referred_email: string
  referred_workspace: string
  deal_value: number | null
  status: string
  reward_amount: number | null
  reward_paid_at: string | null
  created_at: string
}

interface LeaderboardEntry {
  id: string
  name: string
  email: string
  total_referrals: number
  closed_referrals: number
  total_closed_value: number
  total_rewards_paid: number
}

const STATUS_COLORS: Record<string, string> = {
  pending:   "bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400",
  qualified: "bg-blue-100 text-blue-700 dark:bg-blue-900 dark:text-blue-300",
  closed:    "bg-green-100 text-green-700 dark:bg-green-900 dark:text-green-300",
  paid:      "bg-emerald-100 text-emerald-700 dark:bg-emerald-900 dark:text-emerald-300",
}

function fmt(n: number): string {
  if (n >= 1000) return `$${(n / 1000).toFixed(0)}K`
  return `$${n.toLocaleString()}`
}

export function ReferralsView() {
  const { contacts } = useCRM()
  const [referrals, setReferrals] = useState<ReferralRow[]>([])
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([])
  const [loading, setLoading] = useState(true)
  const [showAdd, setShowAdd] = useState(false)
  const [form, setForm] = useState({ referrer_id: '', referred_id: '', deal_value: '', notes: '' })
  const [saving, setSaving] = useState(false)

  useEffect(() => { load() }, [])

  async function load() {
    try {
      const res = await fetch('/api/referrals')
      const data = await res.json()
      setReferrals(data.referrals || [])
      setLeaderboard(data.leaderboard || [])
    } finally {
      setLoading(false)
    }
  }

  async function createReferral() {
    if (!form.referrer_id || !form.referred_id) return
    setSaving(true)
    await fetch('/api/referrals', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...form, deal_value: form.deal_value ? parseInt(form.deal_value) : null }),
    })
    setShowAdd(false)
    setForm({ referrer_id: '', referred_id: '', deal_value: '', notes: '' })
    load()
    setSaving(false)
  }

  async function updateStatus(id: string, status: string) {
    await fetch(`/api/referrals?id=${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    })
    load()
  }

  if (loading) {
    return <div className="flex-1 flex items-center justify-center text-muted-foreground text-sm">Loading...</div>
  }

  return (
    <div className="flex-1 overflow-y-auto p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-semibold">Referrals</h2>
          <p className="text-sm text-muted-foreground mt-0.5">Track who sent you business and reward them</p>
        </div>
        <button
          onClick={() => setShowAdd(true)}
          className="flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 transition-colors"
        >
          <Plus className="h-4 w-4" />
          Log Referral
        </button>
      </div>

      {/* Leaderboard */}
      {leaderboard.length > 0 && (
        <div className="p-4 rounded-lg bg-card border border-border">
          <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-4 flex items-center gap-2">
            <Trophy className="h-3.5 w-3.5 text-yellow-500" />
            Top Referrers
          </h3>
          <div className="space-y-2">
            {leaderboard.slice(0, 5).map((entry, i) => (
              <div key={entry.id} className="flex items-center justify-between p-3 rounded-lg bg-secondary/50 border border-border/50">
                <div className="flex items-center gap-3">
                  <span className="text-xs font-bold text-muted-foreground w-5">{i + 1}</span>
                  <div>
                    <p className="text-sm font-medium">{entry.name}</p>
                    <p className="text-xs text-muted-foreground">{entry.total_referrals} referrals · {entry.closed_referrals} closed</p>
                  </div>
                </div>
                <div className="text-right">
                  <p className="text-sm font-semibold text-emerald-500">{fmt(entry.total_closed_value)}</p>
                  <p className="text-xs text-muted-foreground">closed value</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Referral table */}
      <div className="bg-card rounded-lg border border-border overflow-hidden">
        <div className="px-4 py-3 border-b border-border bg-secondary/30">
          <h3 className="text-sm font-semibold">All Referrals</h3>
        </div>
        {referrals.length === 0 ? (
          <div className="p-12 text-center text-muted-foreground">
            <GitMerge className="h-8 w-8 mx-auto mb-3 opacity-30" />
            <p className="text-sm">No referrals logged yet.</p>
          </div>
        ) : (
          <div className="divide-y divide-border">
            {referrals.map(r => (
              <div key={r.id} className="flex items-center justify-between px-4 py-3 hover:bg-secondary/30 transition-colors gap-4">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-medium">{r.referred_name}</span>
                    <span className="text-xs text-muted-foreground">referred by</span>
                    <span className="text-sm font-medium text-primary">{r.referrer_name}</span>
                  </div>
                  <div className="flex items-center gap-2 mt-0.5">
                    <span className="text-xs text-muted-foreground">{r.referred_workspace}</span>
                    {r.deal_value && <span className="text-xs font-mono text-emerald-500">{fmt(r.deal_value)}</span>}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <select
                    value={r.status}
                    onChange={e => updateStatus(r.id, e.target.value)}
                    className={`text-xs px-2 py-1 rounded-md font-medium border-0 ${STATUS_COLORS[r.status]} focus:outline-none cursor-pointer`}
                  >
                    <option value="pending">Pending</option>
                    <option value="qualified">Qualified</option>
                    <option value="closed">Closed</option>
                    <option value="paid">Paid</option>
                  </select>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Add referral modal */}
      {showAdd && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-background/80 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl bg-card border border-border shadow-2xl">
            <div className="flex items-center justify-between px-6 py-4 border-b border-border/50">
              <h2 className="text-base font-semibold">Log Referral</h2>
              <button onClick={() => setShowAdd(false)} className="text-muted-foreground hover:text-foreground p-1 rounded-lg hover:bg-secondary/50">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-muted-foreground mb-1.5 uppercase tracking-wider">Who referred them?</label>
                <select value={form.referrer_id} onChange={e => setForm(f => ({ ...f, referrer_id: e.target.value }))}
                  className="w-full px-3 py-2 text-sm rounded-lg bg-secondary/80 border border-border/50 focus:outline-none focus:ring-2 focus:ring-primary/50">
                  <option value="">Select referrer...</option>
                  {contacts.map(c => <option key={c.id} value={c.id}>{c.name} ({c.email})</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-muted-foreground mb-1.5 uppercase tracking-wider">Who was referred?</label>
                <select value={form.referred_id} onChange={e => setForm(f => ({ ...f, referred_id: e.target.value }))}
                  className="w-full px-3 py-2 text-sm rounded-lg bg-secondary/80 border border-border/50 focus:outline-none focus:ring-2 focus:ring-primary/50">
                  <option value="">Select contact...</option>
                  {contacts.filter(c => c.id !== form.referrer_id).map(c => <option key={c.id} value={c.id}>{c.name} ({c.email})</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-muted-foreground mb-1.5 uppercase tracking-wider">Deal Value (optional)</label>
                <input type="number" placeholder="5000" value={form.deal_value} onChange={e => setForm(f => ({ ...f, deal_value: e.target.value }))}
                  className="w-full px-3 py-2 text-sm rounded-lg bg-secondary/80 border border-border/50 focus:outline-none focus:ring-2 focus:ring-primary/50" />
              </div>
              <div className="flex gap-3 pt-2">
                <button onClick={() => setShowAdd(false)} className="flex-1 px-4 py-2 text-sm rounded-lg border border-border hover:bg-secondary/50">Cancel</button>
                <button onClick={createReferral} disabled={!form.referrer_id || !form.referred_id || saving}
                  className="flex-1 px-4 py-2 text-sm font-medium rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-50">
                  {saving ? 'Saving...' : 'Save'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
