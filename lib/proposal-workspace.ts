/** Read-only list loading, including exact records older than the list cap. */
export async function loadProposalWorkspace<T extends { id: string; contact_id: string | null }>(
  request: typeof fetch,
  contactId: string | null,
  exactId: string | null,
): Promise<T[]> {
  const response = await request(contactId
    ? `/api/proposals?contact_id=${encodeURIComponent(contactId)}`
    : "/api/proposals")
  if (!response.ok) throw new Error("Could not load proposals")
  const data = await response.json()
  if (!Array.isArray(data.proposals)) throw new Error("Invalid proposal list")
  const list: T[] = data.proposals
  if (exactId && !list.some(p => p.id === exactId)) {
    // Soft-fail enrichment: a stale/deleted/cross-contact deep link must not
    // discard the list that already loaded. Only the primary list request throws.
    try {
      const exactResponse = await request(`/api/proposals?id=${encodeURIComponent(exactId)}`)
      if (!exactResponse.ok) return list
      const { proposal } = await exactResponse.json()
      if (!proposal || proposal.id !== exactId || (contactId && proposal.contact_id !== contactId)) {
        return list
      }
      list.push(proposal)
    } catch {
      return list
    }
  }
  return list
}
