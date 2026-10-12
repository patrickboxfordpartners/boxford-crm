/**
 * Stages the pipeline board renders. A deal whose stage is not in this list
 * stays in the database and disappears from the board.
 */
export const BOARD_STAGES = ['lead', 'qualified', 'proposal', 'negotiation', 'closed', 'lost'] as const

export type BoardStage = (typeof BOARD_STAGES)[number]

const STAGE_GATES: Record<string, Record<string, string>> = {
  meeting: {
    lead: 'qualified',
    // Rows already parked on "discovery" (not a board column) move to proposal,
    // the next visible stage the old gate used after discovery.
    discovery: 'proposal',
  },
  email: {
    // Advance lead → qualified only on the first email. See nextStageForActivity.
    lead: 'qualified',
  },
}

export function isBoardStage(stage: string): stage is BoardStage {
  return (BOARD_STAGES as readonly string[]).includes(stage)
}

export function activityTypeMayAdvance(activityType: string): boolean {
  return Object.prototype.hasOwnProperty.call(STAGE_GATES, activityType)
}

/**
 * Next pipeline stage for a logged activity, or null when the deal should stay put.
 *
 * emailCountIncludingCurrent is the number of email activities stored for the
 * contact, including the one just inserted. An email moves a lead only when
 * that count is 0 or 1 (this email is the first touch).
 */
export function nextStageForActivity(
  activityType: string,
  currentStage: string,
  options?: { emailCountIncludingCurrent?: number }
): BoardStage | null {
  const gates = STAGE_GATES[activityType]
  if (!gates) return null

  if (activityType === 'email' && currentStage === 'lead') {
    const count = options?.emailCountIncludingCurrent
    // Missing or non-numeric counts are not treated as a first touch.
    if (count === undefined || !Number.isFinite(count) || count > 1) return null
  }

  const next = gates[currentStage]
  if (!next || !isBoardStage(next)) return null
  return next
}
