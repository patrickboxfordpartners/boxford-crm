import Anthropic from '@anthropic-ai/sdk'
import { trackedAICall } from './ai-usage'

const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY })

export interface DocumentInsightField {
  field: string
  current: string | null
  proposed: string
  confidence: 'high' | 'medium' | 'low'
}

export interface DocumentInsightTask {
  description: string
  due_days: number
  priority: 'high' | 'medium' | 'low'
}

export interface DocumentInsightActivity {
  type: 'call' | 'email' | 'meeting' | 'note'
  description: string
}

export interface DocumentInsightContract {
  title: string
  value_cents: number
  notes: string
}

export interface DocumentInsightPipeline {
  stage: string
  deal_name: string
  deal_value: number
  next_action: string
}

export interface DocumentInsight {
  summary: string
  document_type: string
  contact_fields: DocumentInsightField[]
  tasks: DocumentInsightTask[]
  activities: DocumentInsightActivity[]
  contracts: DocumentInsightContract[]
  pipeline: DocumentInsightPipeline | null
}

const SYSTEM_PROMPT = `You are a CRM data extraction assistant for Boxford Partners, a technology consulting firm.

You analyze documents (contracts, proposals, invoices, briefs, notes) and extract structured CRM data.

Return ONLY a JSON object matching this schema exactly:
{
  "summary": "1-2 sentence description of the document",
  "document_type": "the type of document (e.g. consulting contract, proposal, invoice, brief)",
  "contact_fields": [
    { "field": "name|email|phone|company|title|notes|next_action|website|tags", "current": "current value or null", "proposed": "extracted value", "confidence": "high|medium|low" }
  ],
  "tasks": [
    { "description": "actionable task", "due_days": 7, "priority": "high|medium|low" }
  ],
  "activities": [
    { "type": "call|email|meeting|note", "description": "activity description" }
  ],
  "contracts": [
    { "title": "contract title", "value_cents": 350000, "notes": "key terms" }
  ],
  "pipeline": { "stage": "lead|discovery|proposal|negotiation|closed", "deal_name": "name", "deal_value": 3500, "next_action": "what to do next" } or null
}

Rules:
- Only extract information that is explicitly present in the document
- Zero-hallucination: if a field is not in the document, omit it
- contact_fields: only include fields where you found real data
- tasks: extract explicit action items, deliverables, or follow-ups mentioned in the document
- activities: log that this document was reviewed; add one note activity summarizing it
- contracts: only if the document is or contains a contract/agreement with financial terms
- pipeline: only if the document reveals a deal stage or engagement
- monetary values in cents (e.g. $3,500 = 350000)
- due_days: estimate from context (signing = 3 days, kickoff = 7 days, delivery = 30 days)
- Return ONLY JSON, no markdown fences`

export async function extractDocumentInsight(
  pdfBase64: string,
  contactContext: string,
  fileName: string
): Promise<DocumentInsight> {
  const result = await trackedAICall(
    { provider: 'anthropic', model: 'claude-sonnet-4-20250514', operation: 'text-generation', project: 'boxford-crm', feature: 'document-ingestion' },
    async () => {
      const response = await anthropic.messages.create({
        model: 'claude-sonnet-4-20250514',
        max_tokens: 2048,
        system: SYSTEM_PROMPT,
        messages: [{
          role: 'user',
          content: [
            {
              type: 'document',
              source: { type: 'base64', media_type: 'application/pdf', data: pdfBase64 },
            },
            {
              type: 'text',
              text: `File: ${fileName}\n\nCurrent contact context:\n${contactContext}\n\nExtract CRM data from this document.`,
            },
          ],
        }],
      })

      const textBlock = response.content.find(b => b.type === 'text')
      const content = textBlock?.type === 'text' ? textBlock.text.trim() : '{}'
      const jsonStr = content.replace(/^```json?\n?/i, '').replace(/\n?```$/i, '')
      const parsed = JSON.parse(jsonStr) as DocumentInsight

      return {
        result: parsed,
        inputTokens: response.usage.input_tokens,
        outputTokens: response.usage.output_tokens,
      }
    }
  )

  return result as unknown as DocumentInsight
}
