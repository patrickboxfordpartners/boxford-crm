/**
 * AI Usage Tracking & Cost Management
 * Wraps all AI API calls to log usage, calculate costs, and enforce caps
 */

import { sql } from './db'

// Provider pricing (USD per million tokens or per image)
const PRICING = {
  anthropic: {
    'claude-sonnet-4-20250514': { input: 3.0, output: 15.0 },
    'claude-sonnet-4.5': { input: 3.0, output: 15.0 },
    'claude-opus-4': { input: 15.0, output: 75.0 },
    'claude-haiku-4': { input: 0.8, output: 4.0 },
  },
  openai: {
    'gpt-4': { input: 30.0, output: 60.0 },
    'gpt-4-turbo': { input: 10.0, output: 30.0 },
    'gpt-3.5-turbo': { input: 0.5, output: 1.5 },
    'dall-e-3': { perImage: 0.04 }, // 1024x1024 standard
  },
  xai: {
    'grok-3': { input: 2.0, output: 10.0 },
  },
  replicate: {
    'stable-diffusion': { perImage: 0.0023 }, // ~$0.0023/image
  },
} as const

type Provider = keyof typeof PRICING
type Model = string
type Operation = 'text-generation' | 'image-generation' | 'embedding'

interface UsageLogParams {
  provider: Provider
  model: Model
  operation: Operation
  inputTokens?: number
  outputTokens?: number
  imagesGenerated?: number
  project?: string
  feature?: string
  userId?: string
  customerId?: string
  metadata?: Record<string, unknown>
}

/**
 * Calculate cost in USD based on provider, model, and usage
 */
function calculateCost(params: UsageLogParams): number {
  const { provider, model, operation, inputTokens = 0, outputTokens = 0, imagesGenerated = 0 } = params

  if (operation === 'image-generation' && imagesGenerated > 0) {
    const pricing = (PRICING[provider] as any)[model]
    if (pricing?.perImage) {
      return imagesGenerated * pricing.perImage
    }
    return 0
  }

  // Text generation cost
  const pricing = (PRICING[provider] as any)[model]
  if (!pricing) return 0

  const inputCost = (inputTokens / 1_000_000) * pricing.input
  const outputCost = (outputTokens / 1_000_000) * pricing.output
  return inputCost + outputCost
}

/**
 * Log AI usage to database
 */
export async function logAIUsage(params: UsageLogParams): Promise<void> {
  const cost = calculateCost(params)

  await sql`
    INSERT INTO ai_usage_logs (
      provider, model, operation,
      input_tokens, output_tokens, images_generated,
      cost_usd,
      project, feature, user_id, customer_id, metadata
    ) VALUES (
      ${params.provider},
      ${params.model},
      ${params.operation},
      ${params.inputTokens || null},
      ${params.outputTokens || null},
      ${params.imagesGenerated || null},
      ${cost},
      ${params.project || null},
      ${params.feature || null},
      ${params.userId || null},
      ${params.customerId || null},
      ${JSON.stringify(params.metadata || {})}
    )
  `
}

/**
 * Check if project is within monthly usage cap
 * Returns { allowed: boolean, currentSpend: number, cap: number, percent: number }
 */
export async function checkUsageCap(project: string): Promise<{
  allowed: boolean
  currentSpend: number
  cap: number
  percent: number
  shouldAlert: boolean
}> {
  // Get cap config
  const capRows = await sql`
    SELECT monthly_cap_usd, alert_threshold_pct, block_threshold_pct
    FROM ai_usage_caps
    WHERE project = ${project}
  `

  if (capRows.length === 0) {
    // No cap configured, allow
    return { allowed: true, currentSpend: 0, cap: 0, percent: 0, shouldAlert: false }
  }

  const { monthly_cap_usd, alert_threshold_pct, block_threshold_pct } = capRows[0]
  const cap = parseFloat(monthly_cap_usd)

  // Get current month spend
  const now = new Date()
  const firstOfMonth = new Date(now.getFullYear(), now.getMonth(), 1)

  const usageRows = await sql`
    SELECT COALESCE(SUM(cost_usd), 0) as total_spend
    FROM ai_usage_logs
    WHERE project = ${project}
      AND created_at >= ${firstOfMonth.toISOString()}
  `

  const currentSpend = parseFloat(usageRows[0].total_spend)
  const percent = (currentSpend / cap) * 100

  return {
    allowed: percent < block_threshold_pct,
    currentSpend,
    cap,
    percent,
    shouldAlert: percent >= alert_threshold_pct && percent < block_threshold_pct,
  }
}

/**
 * Get usage summary for a project
 */
export async function getUsageSummary(project: string, days = 30) {
  const since = new Date()
  since.setDate(since.getDate() - days)

  const rows = await sql`
    SELECT
      provider,
      model,
      operation,
      COUNT(*) as call_count,
      SUM(input_tokens) as total_input_tokens,
      SUM(output_tokens) as total_output_tokens,
      SUM(images_generated) as total_images,
      SUM(cost_usd) as total_cost
    FROM ai_usage_logs
    WHERE project = ${project}
      AND created_at >= ${since.toISOString()}
    GROUP BY provider, model, operation
    ORDER BY total_cost DESC
  `

  return rows.map(r => ({
    provider: r.provider,
    model: r.model,
    operation: r.operation,
    callCount: parseInt(r.call_count),
    totalInputTokens: parseInt(r.total_input_tokens) || 0,
    totalOutputTokens: parseInt(r.total_output_tokens) || 0,
    totalImages: parseInt(r.total_images) || 0,
    totalCost: parseFloat(r.total_cost),
  }))
}

/**
 * Wrapped AI call that enforces caps and logs usage
 */
export async function trackedAICall<T>(
  params: UsageLogParams,
  apiCall: () => Promise<{ result: T; inputTokens?: number; outputTokens?: number; imagesGenerated?: number }>
): Promise<T> {
  const project = params.project || 'unknown'

  // Check cap before making the call
  const capCheck = await checkUsageCap(project)
  if (!capCheck.allowed) {
    throw new Error(
      `AI usage cap exceeded for ${project}. Current spend: $${capCheck.currentSpend.toFixed(2)} / $${capCheck.cap.toFixed(2)}`
    )
  }

  // Make the API call
  const { result, inputTokens, outputTokens, imagesGenerated } = await apiCall()

  // Log usage
  await logAIUsage({
    ...params,
    inputTokens: inputTokens || params.inputTokens,
    outputTokens: outputTokens || params.outputTokens,
    imagesGenerated: imagesGenerated || params.imagesGenerated,
  })

  // Alert if threshold crossed
  if (capCheck.shouldAlert) {
    console.warn(
      `⚠️  AI usage alert: ${project} at ${capCheck.percent.toFixed(1)}% of monthly cap ($${capCheck.currentSpend.toFixed(2)} / $${capCheck.cap.toFixed(2)})`
    )
    // TODO: Send email alert
  }

  return result
}
