import type { Contact } from "@/lib/crm-context"

/**
 * Pick the fresher of a server row and the locally cached shared record.
 *
 * Two signals decide freshness:
 *  - updatedAt: bumped by every contacts PATCH (field edits included). The
 *    primary signal: a server row newer by a plain field edit must win, even
 *    though the edit never logged an activity. ISO timestamps compare
 *    correctly as strings when both are set.
 *  - lastActivityAt: bumped only by activity logging; kept as the fallback
 *    for records that predate updated_at coverage.
 *
 * A locally edited contact always keeps its shared record: the API snapshot
 * is a read of the row *before* the local edit was saved, so its updatedAt
 * predates the shared record's edit even when the edit has not round-tripped.
 */
export function chooseContact(server: Contact, existing: Contact | undefined, locallyEdited: boolean): Contact {
  if (!existing) return server
  if (locallyEdited) return existing
  if (server.updatedAt && existing.updatedAt) {
    return server.updatedAt > existing.updatedAt ? server : existing
  }
  if (server.updatedAt && !existing.updatedAt) return server
  if (!server.updatedAt && existing.updatedAt) return existing
  if (server.lastActivityAt && (!existing.lastActivityAt || server.lastActivityAt > existing.lastActivityAt)) {
    return server
  }
  return existing
}
