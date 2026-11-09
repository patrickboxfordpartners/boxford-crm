// Relative with .ts (not @/) so the plain-node unit suite can import this module.
import { loadExactListRecord } from './exact-list-record.ts'

/** Capped invoice list plus optional exact deep-link outside the page/filter. */
export async function loadInvoicesWorkspace(
  request: typeof fetch,
  options: { status?: string | null; contactId?: string | null; exactId?: string | null } = {},
) {
  const params = new URLSearchParams()
  if (options.status && options.status !== 'all') params.set('status', options.status)
  if (options.contactId) params.set('contact_id', options.contactId)
  const qs = params.toString()
  return loadExactListRecord<{ id: string }>({
    request,
    listUrl: qs ? `/api/invoices?${qs}` : '/api/invoices',
    listKey: 'invoices',
    exactId: options.exactId ?? null,
    exactPath: id => `/api/invoices?id=${encodeURIComponent(id)}`,
    exactKey: 'invoice',
  })
}
