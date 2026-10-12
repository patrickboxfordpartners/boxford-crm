export const WORKSPACES = ['Real Estate', 'Consulting', 'Product', 'GravitasIndex'] as const

export type WorkspaceName = (typeof WORKSPACES)[number]

export function knownWorkspace(value: unknown): WorkspaceName | null {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  return (WORKSPACES as readonly string[]).includes(trimmed) ? (trimmed as WorkspaceName) : null
}

/** Accept the snake_case field the activities route stores, or the camelCase the contact panel used to send. */
export function activityContactId(
  body: { contact_id?: unknown; contactId?: unknown } | null | undefined
): string | null {
  if (!body || typeof body !== 'object') return null
  const raw = body.contact_id ?? body.contactId
  if (typeof raw !== 'string') return null
  const id = raw.trim()
  return id.length > 0 ? id : null
}

/**
 * Workspace for tasks extracted from an activity.
 * An explicit known workspace wins. Otherwise use the contact's workspace.
 * Real Estate is only the fallback when neither is known — not the default
 * for every request that omitted the field.
 */
export function activityWorkspace(explicit: unknown, contactWorkspace: unknown): WorkspaceName {
  return knownWorkspace(explicit) ?? knownWorkspace(contactWorkspace) ?? 'Real Estate'
}

export function activityLogBody(input: {
  contactId: string
  type: string
  description: string
  workspace?: string | null
}): { contact_id: string; type: string; description: string; workspace?: WorkspaceName } {
  const body: { contact_id: string; type: string; description: string; workspace?: WorkspaceName } = {
    contact_id: input.contactId,
    type: input.type,
    description: input.description,
  }
  const workspace = knownWorkspace(input.workspace)
  if (workspace) body.workspace = workspace
  return body
}
