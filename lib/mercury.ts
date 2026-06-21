const BASE = 'https://api.mercury.com/api/v1'
const AR_BASE = 'https://api.mercury.com/api/v1/ar'

export interface MercuryAccount {
  id: string
  name: string
  kind: string
  status: string
  availableBalance: number
  currentBalance: number
  accountNumber: string
  routingNumber: string
}

export interface MercuryTransaction {
  id: string
  amount: number
  direction: 'credit' | 'debit'
  status: 'pending' | 'sent' | 'cancelled' | 'failed'
  postedAt: string | null
  createdAt: string
  counterpartyName: string | null
  counterpartyId: string | null
  note: string | null
  externalMemo: string | null
  bankDescription: string | null
  kind: string
}

async function mercuryPost<T>(path: string, apiKey: string, body: unknown): Promise<T> {
  const res = await fetch(path, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15_000),
  })
  if (!res.ok) {
    const text = await res.text().catch(() => res.statusText)
    throw new Error(`Mercury API POST ${path} → ${res.status}: ${text}`)
  }
  return res.json() as Promise<T>
}

async function mercuryGet<T>(path: string, apiKey: string, query?: Record<string, string>): Promise<T> {
  const url = new URL(BASE + path)
  if (query) {
    for (const [k, v] of Object.entries(query)) url.searchParams.set(k, v)
  }
  const res = await fetch(url.toString(), {
    headers: { Authorization: `Bearer ${apiKey}`, Accept: 'application/json' },
    signal: AbortSignal.timeout(15_000),
  })
  if (!res.ok) throw new Error(`Mercury API ${path} → ${res.status} ${res.statusText}`)
  return res.json() as Promise<T>
}

export async function getMercuryAccounts(apiKey: string): Promise<MercuryAccount[]> {
  const data = await mercuryGet<{ accounts: MercuryAccount[] }>('/accounts', apiKey)
  return data.accounts ?? []
}

export async function getMercuryTransactions(
  apiKey: string,
  accountId: string,
  start: string,
  end: string,
  limit = 500,
): Promise<MercuryTransaction[]> {
  const data = await mercuryGet<{ transactions: MercuryTransaction[] }>(
    `/account/${accountId}/transactions`,
    apiKey,
    { start, end, limit: String(limit), status: 'sent' },
  )
  return data.transactions ?? []
}

export interface MercuryCashSummary {
  accounts: Array<{
    id: string
    name: string
    kind: string
    availableBalance: number
    currentBalance: number
  }>
  totalCash: number
  period: { start: string; end: string }
  cashIn: number
  cashOut: number
  netFlow: number
  topInbound: Array<{ name: string; total: number }>
  topOutbound: Array<{ name: string; total: number }>
  recentTransactions: Array<{
    id: string
    date: string
    amount: number
    direction: 'credit' | 'debit'
    counterparty: string
    note: string | null
    status: string
  }>
}

export async function getMercuryCashSummary(
  apiKey: string,
  daysBack = 30,
): Promise<MercuryCashSummary> {
  const accounts = await getMercuryAccounts(apiKey)

  const end = new Date()
  const start = new Date(end.getTime() - daysBack * 86400 * 1000)
  const startStr = start.toISOString().split('T')[0]
  const endStr = end.toISOString().split('T')[0]

  // Fetch transactions for all deposit accounts in parallel
  const depositAccounts = accounts.filter(a => a.status === 'active' && a.kind !== 'treasury')
  const txnResults = await Promise.allSettled(
    depositAccounts.map(a => getMercuryTransactions(apiKey, a.id, startStr, endStr))
  )

  const allTxns: MercuryTransaction[] = []
  for (const result of txnResults) {
    if (result.status === 'fulfilled') allTxns.push(...result.value)
  }

  let cashIn = 0
  let cashOut = 0
  const inboundTotals: Record<string, number> = {}
  const outboundTotals: Record<string, number> = {}

  for (const txn of allTxns) {
    const abs = Math.abs(txn.amount)
    const party = txn.counterpartyName || txn.bankDescription || 'Unknown'
    if (txn.direction === 'credit') {
      cashIn += abs
      inboundTotals[party] = (inboundTotals[party] || 0) + abs
    } else {
      cashOut += abs
      outboundTotals[party] = (outboundTotals[party] || 0) + abs
    }
  }

  const topInbound = Object.entries(inboundTotals)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([name, total]) => ({ name, total }))

  const topOutbound = Object.entries(outboundTotals)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([name, total]) => ({ name, total }))

  const recentTransactions = allTxns
    .sort((a, b) => new Date(b.postedAt || b.createdAt).getTime() - new Date(a.postedAt || a.createdAt).getTime())
    .slice(0, 20)
    .map(t => ({
      id: t.id,
      date: t.postedAt || t.createdAt,
      amount: Math.abs(t.amount),
      direction: t.direction,
      counterparty: t.counterpartyName || t.bankDescription || 'Unknown',
      note: t.note || t.externalMemo || null,
      status: t.status,
    }))

  const totalCash = accounts.reduce((sum, a) => sum + (a.availableBalance || 0), 0)

  return {
    accounts: accounts.map(a => ({
      id: a.id,
      name: a.name,
      kind: a.kind,
      availableBalance: a.availableBalance,
      currentBalance: a.currentBalance,
    })),
    totalCash,
    period: { start: startStr, end: endStr },
    cashIn,
    cashOut,
    netFlow: cashIn - cashOut,
    topInbound,
    topOutbound,
    recentTransactions,
  }
}

// ── Accounts Receivable ──────────────────────────────────────────────────────

export interface MercuryCustomer {
  id: string
  name: string
  email: string
}

export async function findOrCreateMercuryCustomer(
  apiKey: string,
  name: string,
  email: string,
): Promise<MercuryCustomer> {
  // List customers and find by email
  const data = await mercuryGet<{ customers: Array<{ id: string; name: string; email: string; deletedAt: string | null }> }>(
    '/ar/customers',
    apiKey,
  ).catch(() => ({ customers: [] }))

  const existing = (data.customers ?? []).find(
    c => c.email.toLowerCase() === email.toLowerCase() && !c.deletedAt,
  )
  if (existing) return { id: existing.id, name: existing.name, email: existing.email }

  const created = await mercuryPost<{ id: string; name: string; email: string }>(
    `${AR_BASE}/customers`,
    apiKey,
    { name, email },
  )
  return { id: created.id, name: created.name, email: created.email }
}

export interface MercuryLineItem {
  description: string
  quantity: number
  unitAmount: number  // dollars (not cents)
}

export interface MercuryInvoiceParams {
  apiKey: string
  destinationAccountId: string
  customerId: string
  invoiceNumber: string
  invoiceDate: string   // YYYY-MM-DD
  dueDate: string       // YYYY-MM-DD
  lineItems: MercuryLineItem[]
  payerMemo?: string | null
  internalNote?: string | null
  sendEmail?: boolean
}

export interface MercuryInvoice {
  id: string
  slug: string
  status: string
  amount: number
  invoiceNumber: string
  paymentPageUrl: string
}

export async function createMercuryInvoice(params: MercuryInvoiceParams): Promise<MercuryInvoice> {
  const {
    apiKey, destinationAccountId, customerId, invoiceNumber,
    invoiceDate, dueDate, lineItems, payerMemo, internalNote, sendEmail = true,
  } = params

  const result = await mercuryPost<{
    id: string; slug: string; status: string; amount: number; invoiceNumber: string
  }>(
    `${AR_BASE}/invoices`,
    apiKey,
    {
      destinationAccountId,
      customerId,
      invoiceNumber: invoiceNumber || null,
      invoiceDate,
      dueDate,
      achDebitEnabled: true,
      creditCardEnabled: false,
      useRealAccountNumber: false,
      ccEmails: [],
      lineItems: lineItems.map(l => ({
        description: l.description,
        quantity: l.quantity,
        unitAmount: l.unitAmount,
      })),
      payerMemo: payerMemo || null,
      internalNote: internalNote || null,
      sendEmailOption: sendEmail ? 'SendNow' : 'DontSend',
    },
  )

  return {
    id: result.id,
    slug: result.slug,
    status: result.status,
    amount: result.amount,
    invoiceNumber: result.invoiceNumber,
    paymentPageUrl: `https://app.mercury.com/pay/${result.slug}`,
  }
}

export async function cancelMercuryInvoice(apiKey: string, invoiceId: string): Promise<void> {
  await mercuryPost<unknown>(`${AR_BASE}/invoices/${invoiceId}/cancel`, apiKey, {})
}
