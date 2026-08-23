import Anthropic from '@anthropic-ai/sdk'
import { trackedAICall } from './ai-usage'

const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY })

const MODEL = 'claude-sonnet-5'

interface GenerateOptions {
  project?: string
  feature?: string
  maxTokens?: number
  temperature?: number
}

function repairJSON(str: string): string {
  let s = str
  // Remove trailing commas before } or ]
  s = s.replace(/,\s*([}\]])/g, '$1')
  // Try to close unterminated strings: find last unclosed quote
  const openQuotes = (s.match(/"/g) || []).length
  if (openQuotes % 2 !== 0) {
    // Find the last newline or end, insert a closing quote
    const lastNewline = s.lastIndexOf('\n')
    if (lastNewline > s.lastIndexOf('"')) {
      s = s.slice(0, lastNewline) + '"' + s.slice(lastNewline)
    } else {
      s += '"'
    }
  }
  // Close any unclosed braces/brackets
  let braces = 0, brackets = 0
  let inString = false
  for (let i = 0; i < s.length; i++) {
    if (s[i] === '"' && (i === 0 || s[i - 1] !== '\\')) inString = !inString
    if (inString) continue
    if (s[i] === '{') braces++
    if (s[i] === '}') braces--
    if (s[i] === '[') brackets++
    if (s[i] === ']') brackets--
  }
  while (brackets > 0) { s += ']'; brackets-- }
  while (braces > 0) { s += '}'; braces-- }
  return s
}

export async function generateWithClaude(
  systemPrompt: string,
  userPrompt: string,
  options: GenerateOptions = {}
): Promise<Record<string, unknown>> {
  const { project = 'boxford-crm', feature = 'proposals', maxTokens = 4096 } = options

  const result = await trackedAICall(
    {
      provider: 'anthropic',
      model: MODEL,
      operation: 'text-generation',
      project,
      feature,
    },
    async () => {
      const response = await anthropic.messages.create({
        model: MODEL,
        max_tokens: maxTokens,
        system: [
          {
            type: 'text',
            text: systemPrompt,
            cache_control: { type: 'ephemeral' },
          },
        ],
        messages: [{ role: 'user', content: userPrompt }],
      })

      const textBlock = response.content.find(b => b.type === 'text')
      const content = textBlock?.type === 'text' ? textBlock.text.trim() : ''
      const jsonStr = content.replace(/^```json?\n?/i, '').replace(/\n?```$/i, '')

      let parsed: Record<string, unknown>
      try {
        parsed = JSON.parse(jsonStr)
      } catch {
        // Attempt repair
        try {
          parsed = JSON.parse(repairJSON(jsonStr))
        } catch {
          // Retry: ask Claude to fix the broken JSON
          const fixResponse = await anthropic.messages.create({
            model: MODEL,
            max_tokens: maxTokens,
            messages: [
              { role: 'user', content: `The following JSON is malformed. Fix it and return ONLY the corrected JSON, no explanation:\n\n${jsonStr.slice(0, 14000)}` },
            ],
          })
          const fixBlock = fixResponse.content.find(b => b.type === 'text')
          const fixContent = fixBlock?.type === 'text' ? fixBlock.text.trim() : ''
          const fixStr = fixContent.replace(/^```json?\n?/i, '').replace(/\n?```$/i, '')
          parsed = JSON.parse(fixStr)
        }
      }

      return {
        result: parsed,
        inputTokens: response.usage.input_tokens,
        outputTokens: response.usage.output_tokens,
      }
    }
  )

  return result
}
