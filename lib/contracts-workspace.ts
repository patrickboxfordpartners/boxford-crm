// Relative with .ts (not @/) so the plain-node unit suite can import this module.
import { loadExactListRecord } from './exact-list-record.ts'

/** Contract list plus optional exact deep-link outside the current filter/cap. */
export async function loadContractsWorkspace(
  request: typeof fetch,
  options: { status?: string | null; contactId?: string | null; exactId?: string | null } = {},
) {
  const params = new URLSearchParams()
  if (options.status) params.set('status', options.status)
  if (options.contactId) params.set('contact_id', options.contactId)
  const qs = params.toString()
  return loadExactListRecord<{ id: string }>({
    request,
    listUrl: qs ? `/api/contracts?${qs}` : '/api/contracts',
    listKey: 'contracts',
    exactId: options.exactId ?? null,
    exactPath: id => `/api/contracts?id=${encodeURIComponent(id)}`,
    exactKey: 'contract',
  })
}
