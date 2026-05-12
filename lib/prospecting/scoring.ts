export function calculateProspectScore(
  auditScore: number | null,
  signals: Array<{ relevanceScore: number; createdAt: string }>
): { score: number; rationale: string } {
  if (!auditScore && signals.length === 0) {
    return { score: 0, rationale: 'No audit or signals yet' }
  }

  const auditComponent = auditScore !== null
    ? (100 - auditScore) * 0.4
    : 0

  const avgRelevance = signals.length > 0
    ? signals.reduce((sum, s) => sum + s.relevanceScore, 0) / signals.length
    : 0
  const signalComponent = avgRelevance * 0.4

  const now = Date.now()
  const recentSignals = signals.filter(s =>
    now - new Date(s.createdAt).getTime() < 7 * 24 * 60 * 60 * 1000
  )
  const recencyBonus = Math.min(recentSignals.length * 20, 100) * 0.2

  const score = Math.round(auditComponent + signalComponent + recencyBonus)

  const parts: string[] = []
  if (auditScore !== null) parts.push(`Site score ${auditScore}/100`)
  if (signals.length > 0) parts.push(`${signals.length} signal(s), avg relevance ${Math.round(avgRelevance)}`)
  if (recentSignals.length > 0) parts.push(`${recentSignals.length} recent`)

  return { score, rationale: parts.join('; ') }
}
