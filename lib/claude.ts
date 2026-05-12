import Anthropic from '@anthropic-ai/sdk'
import { trackedAICall } from './ai-usage'

const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY })

const MODEL = 'claude-sonnet-4-20250514'

interface GenerateOptions {
  project?: string
  feature?: string
  maxTokens?: number
  temperature?: number
}

export async function generateWithClaude(
  systemPrompt: string,
  userPrompt: string,
  options: GenerateOptions = {}
): Promise<Record<string, unknown>> {
  const { project = 'boxford-crm', feature = 'proposals', maxTokens = 4096, temperature = 0.7 } = options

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
        temperature,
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
      const parsed = JSON.parse(jsonStr)

      return {
        result: parsed,
        inputTokens: response.usage.input_tokens,
        outputTokens: response.usage.output_tokens,
      }
    }
  )

  return result
}
