import * as Diff from 'diff'
import { generateWithClaude } from './claude'

export interface VersionDiffResult {
  textDiff: string
  aiAnalysis: {
    summary: string
    keyChanges: Array<{
      category: 'pricing' | 'scope' | 'timeline' | 'terms' | 'tone' | 'team'
      description: string
      impact: 'positive' | 'neutral' | 'negative'
      details: string
    }>
    added: string[]
    removed: string[]
    toneChanges: string
    overallImpact: 'positive' | 'neutral' | 'negative'
    recommendation: string
  }
}

const DIFF_SYSTEM_PROMPT = `You are an expert proposal analyst. You compare two versions of a business proposal and explain what changed in plain English.

Focus on business-relevant changes: pricing, scope, timeline, deliverables, positioning, and tone. Ignore formatting or structural changes that don't affect the substance.

Return ONLY a JSON object:
{
  "summary": "One sentence summarizing the overall change",
  "keyChanges": [
    {
      "category": "pricing | scope | timeline | terms | tone | team",
      "description": "What changed (one line)",
      "impact": "positive | neutral | negative",
      "details": "Specifics — e.g. '$10,000 to $15,000 (50% increase)'"
    }
  ],
  "added": ["Things added in the new version that weren't in the old"],
  "removed": ["Things removed from the old version"],
  "toneChanges": "Description of any shift in positioning, confidence, or approach (or 'No significant tone change')",
  "overallImpact": "positive | neutral | negative",
  "recommendation": "Whether these changes strengthen or weaken the proposal, and any suggestions"
}

Return ONLY JSON, no markdown fences.`

export async function compareVersions(
  versionA: Record<string, unknown>,
  versionB: Record<string, unknown>
): Promise<VersionDiffResult> {
  const textA = JSON.stringify(versionA, null, 2)
  const textB = JSON.stringify(versionB, null, 2)

  const textDiff = Diff.createPatch('proposal.json', textA, textB, 'Version A', 'Version B')

  const userPrompt = `Compare these two proposal versions and explain the changes:

## Version A (Original)
${textA}

## Version B (Revised)
${textB}

Analyze the differences and return the JSON analysis.`

  const aiAnalysis = await generateWithClaude(DIFF_SYSTEM_PROMPT, userPrompt, {
    project: 'boxford-crm',
    feature: 'proposal-diff',
    maxTokens: 2048,
    temperature: 0.3,
  }) as VersionDiffResult['aiAnalysis']

  return { textDiff, aiAnalysis }
}
