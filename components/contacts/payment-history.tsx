"use client"

import { useState, useEffect } from "react"

export interface PaymentData {
  payments: Array<{
    id: string
    stripe_id: string
    type: string
    status: string
    amount_cents: number
    currency: string
    description: string | null
    stripe_created_at: string
  }>
  subscriptions: Array<{
    id: string
    stripe_id: string
    status: string
    amount_cents: number
    currency: string
    interval: string
    current_period_start: string
    current_period_end: string
  }>
}

export function PaymentHistory({ contactId }: { contactId: string }) {
  const [data, setData] = useState<PaymentData | null>(null)
  const [open, setOpen] = useState(true)

  useEffect(() => {
    fetch(`/api/contacts/${contactId}/payments`)
      .then(r => r.json())
      .then(setData)
      .catch(() => {})
  }, [contactId])

  if (!data || (data.payments.length === 0 && data.subscriptions.length === 0)) return null

  function fmt(cents: number): string {
    const sign = cents < 0 ? '-' : ''
    const abs = Math.abs(cents)
    return `${sign}$${(abs / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
  }

  return (
    <div className="border-t border-border/50">
      <button
        onClick={() => setOpen(o => !o)}
        className="w-full flex items-center justify-between px-4 py-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground hover:text-foreground transition-colors"
      >
        <span>Stripe Payments</span>
        <svg className={`h-3.5 w-3.5 transition-transform ${open ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      {open && (
        <div className="px-4 pb-4 space-y-3">
          {/* Active subscriptions */}
          {data.subscriptions.filter(s => s.status === 'active').length > 0 && (
            <div className="space-y-2">
              <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">Active Subscriptions</p>
              {data.subscriptions
                .filter(s => s.status === 'active')
                .map(sub => (
                  <div key={sub.id} className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800">
                    <div className="flex items-center justify-between">
                      <span className="text-xs px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 font-semibold uppercase tracking-wider">
                        Active
                      </span>
                      <span className="text-sm font-bold text-emerald-700 dark:text-emerald-300">
                        {fmt(sub.amount_cents)}/{sub.interval}
                      </span>
                    </div>
                    <p className="text-[10px] text-muted-foreground mt-1">
                      Period: {new Date(sub.current_period_start).toLocaleDateString()} – {new Date(sub.current_period_end).toLocaleDateString()}
                    </p>
                  </div>
                ))}
            </div>
          )}

          {/* Payment history */}
          {data.payments.length > 0 && (
            <div className="space-y-2">
              <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">Payment History</p>
              {data.payments.map(payment => (
                <div key={payment.id} className="p-3 rounded-lg bg-secondary/40 border border-border/50 flex items-center justify-between">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <span className={`text-[10px] px-2 py-0.5 rounded-md font-semibold uppercase tracking-wider ${
                        payment.type === 'charge'
                          ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                          : 'bg-red-500/15 text-red-600 dark:text-red-400'
                      }`}>
                        {payment.type}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {new Date(payment.stripe_created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                      </span>
                    </div>
                    {payment.description && (
                      <p className="text-xs text-foreground/80 truncate">{payment.description}</p>
                    )}
                  </div>
                  <div className="text-right ml-3 shrink-0">
                    <p className={`text-sm font-bold ${
                      payment.type === 'charge' ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'
                    }`}>
                      {fmt(payment.amount_cents)}
                    </p>
                    <p className="text-[10px] text-muted-foreground uppercase">{payment.status}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
