"use client"

import { useState, useEffect } from "react"

export interface ContactFinancialSummary {
  total_contract_value_cents: number
  total_collected_cents: number
  balance_owed_cents: number
  active_retainer: boolean
  retainer_amount_cents: number | null
  proposal_count: number
  accepted_count: number
  invoice_total_cents: number
  invoice_paid_cents: number
}

export function FinancialSummaryCard({ contactId }: { contactId: string }) {
  const [data, setData] = useState<ContactFinancialSummary | null>(null)
  const [open, setOpen] = useState(true)

  useEffect(() => {
    fetch(`/api/contacts/${contactId}/financial-summary`)
      .then(r => r.json())
      .then(setData)
      .catch(() => {})
  }, [contactId])

  if (!data || data.proposal_count === 0) return null

  function fmt(cents: number): string {
    return `$${(cents / 100).toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`
  }

  return (
    <div className="border-t border-border/50">
      <button
        onClick={() => setOpen(o => !o)}
        className="w-full flex items-center justify-between px-4 py-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground hover:text-foreground transition-colors"
      >
        <span>Financials</span>
        <svg className={`h-3.5 w-3.5 transition-transform ${open ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      {open && (
        <div className="px-4 pb-4 space-y-2">
          <div className="grid grid-cols-2 gap-2">
            <div className="p-3 rounded-lg bg-secondary/40">
              <p className="text-[10px] text-muted-foreground mb-0.5">Contract Value</p>
              <p className="text-sm font-semibold">{fmt(data.total_contract_value_cents)}</p>
            </div>
            <div className="p-3 rounded-lg bg-secondary/40">
              <p className="text-[10px] text-muted-foreground mb-0.5">Collected</p>
              <p className="text-sm font-semibold text-emerald-600 dark:text-emerald-400">{fmt(data.total_collected_cents)}</p>
            </div>
            {data.balance_owed_cents > 0 && (
              <div className="p-3 rounded-lg bg-secondary/40">
                <p className="text-[10px] text-muted-foreground mb-0.5">Balance Owed</p>
                <p className="text-sm font-semibold text-amber-600 dark:text-amber-400">{fmt(data.balance_owed_cents)}</p>
              </div>
            )}
            {data.active_retainer && data.retainer_amount_cents && (
              <div className="p-3 rounded-lg bg-purple-50 dark:bg-purple-950/30 border border-purple-200 dark:border-purple-800">
                <p className="text-[10px] text-purple-600 dark:text-purple-400 mb-0.5">Retainer / mo</p>
                <p className="text-sm font-semibold text-purple-700 dark:text-purple-300">{fmt(data.retainer_amount_cents)}</p>
              </div>
            )}
          </div>
          <p className="text-[10px] text-muted-foreground px-1">
            {data.accepted_count} of {data.proposal_count} proposal{data.proposal_count !== 1 ? 's' : ''} accepted
            {data.invoice_total_cents > 0 && ` · ${fmt(data.invoice_paid_cents)} of ${fmt(data.invoice_total_cents)} invoiced`}
          </p>
        </div>
      )}
    </div>
  )
}
