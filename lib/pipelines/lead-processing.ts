/**
 * Lead Processing Pipeline
 *
 * Orchestrates agent workflow for incoming leads:
 * Form submission → Signal classification → Opportunity evaluation → SDR draft → Quality check → Decision governance
 */

import { triggerAgent, createHandoff, type AgentName } from '../agents'

export interface LeadInput {
  name: string
  email: string
  phone?: string
  message?: string
  source: string
  address?: string
  listing_id?: string
  timeline?: string
  budget_min?: number
  budget_max?: number
}

export interface LeadProcessingResult {
  contact_id: string
  signal_classification: any
  opportunity_evaluation: any
  sdr_draft?: any
  quality_check?: any
  decision: 'AUTO_EXECUTE' | 'HITL_REQUIRED' | 'FORBIDDEN'
  execution_ids: string[]
  handoff_ids: string[]
  duration_ms: number
}

/**
 * Process lead through complete agent pipeline
 */
export async function processLead(input: LeadInput): Promise<LeadProcessingResult> {
  const startTime = Date.now()
  const execution_ids: string[] = []
  const handoff_ids: string[] = []

  try {
    // Step 1: Trigger-Cartographer - Map event to downstream agents
    console.log('[Pipeline] Step 1: Trigger-Cartographer')
    const triggerResult = await triggerAgent({
      agent: 'Trigger-Cartographer',
      input: {
        event_type: 'lead_submission',
        source: input.source,
        data: input,
      },
    })
    execution_ids.push(triggerResult.execution_id)

    // Create handoff to reputation-signal-engine
    const handoff1 = await createHandoff({
      from_agent: 'Trigger-Cartographer',
      to_agent: 'reputation-signal-engine',
      reason: 'Lead event requires signal classification',
      context: {
        summary: `New ${input.source} lead from ${input.name}`,
        related_entities: ['lead_form', 'realty_crm'],
        supporting_evidence: [
          `Source: ${input.source}`,
          `Contact: ${input.email}`,
          input.budget_min ? `Budget: $${input.budget_min}-$${input.budget_max}` : null,
        ].filter(Boolean) as string[],
      },
      recommended_next_step: 'Classify intent, sentiment, risk, and opportunity level',
    })
    handoff_ids.push(handoff1.handoff_id)

    // Step 2: reputation-signal-engine - Classify signals
    console.log('[Pipeline] Step 2: reputation-signal-engine')
    const signalResult = await triggerAgent({
      agent: 'reputation-signal-engine',
      input: {
        event: input,
        source: input.source,
      },
    })
    execution_ids.push(signalResult.execution_id)

    // Simulate signal classification output
    const signalClassification = {
      sentiment: 0.75,
      intent: 'high',
      opportunity: 'qualified_lead',
      urgency: 'medium',
      risk: 'low',
    }

    // Create handoff to Opportunity-Engine
    const handoff2 = await createHandoff({
      from_agent: 'reputation-signal-engine',
      to_agent: 'Opportunity-Engine',
      reason: 'Signals classified, requires opportunity evaluation',
      context: {
        summary: `High-intent lead with ${signalClassification.sentiment} sentiment`,
        related_entities: ['lead', input.email],
        supporting_evidence: [
          `Intent: ${signalClassification.intent}`,
          `Opportunity: ${signalClassification.opportunity}`,
          `Urgency: ${signalClassification.urgency}`,
        ],
      },
      recommended_next_step: 'Evaluate opportunity value and determine outreach strategy',
    })
    handoff_ids.push(handoff2.handoff_id)

    // Step 3: Opportunity-Engine - Evaluate opportunity
    console.log('[Pipeline] Step 3: Opportunity-Engine')
    const opportunityResult = await triggerAgent({
      agent: 'Opportunity-Engine',
      input: {
        signal: signalClassification,
        lead: input,
      },
    })
    execution_ids.push(opportunityResult.execution_id)

    const opportunityEvaluation = {
      classification: 'high_value',
      recommended_action: 'sdr_activation',
      urgency: 'within_48hr',
      expected_value: calculateExpectedValue(input),
    }

    // Create handoff to SDR-Shadow-Agent
    const handoff3 = await createHandoff({
      from_agent: 'Opportunity-Engine',
      to_agent: 'SDR-Shadow-Agent',
      reason: 'High-value opportunity requires SDR draft generation',
      context: {
        summary: `${opportunityEvaluation.classification} lead, EV: $${opportunityEvaluation.expected_value}`,
        related_entities: ['lead', input.email],
        supporting_evidence: [
          `Classification: ${opportunityEvaluation.classification}`,
          `Action: ${opportunityEvaluation.recommended_action}`,
          `Urgency: ${opportunityEvaluation.urgency}`,
        ],
      },
      recommended_next_step: 'Generate outreach draft with Anne Metthe voice',
    })
    handoff_ids.push(handoff3.handoff_id)

    // Step 4: SDR-Shadow-Agent - Generate draft (if recommended)
    let sdrDraft = null
    if (opportunityEvaluation.recommended_action === 'sdr_activation') {
      console.log('[Pipeline] Step 4: SDR-Shadow-Agent')
      const sdrResult = await triggerAgent({
        agent: 'SDR-Shadow-Agent',
        input: {
          lead: input,
          opportunity: opportunityEvaluation,
          signal: signalClassification,
        },
      })
      execution_ids.push(sdrResult.execution_id)

      sdrDraft = {
        subject: `Your ${input.source === 'valuation' ? 'home valuation' : 'inquiry'} - Anne Metthe`,
        body: generateDraftBody(input),
      }

      // Create handoff to Quality-Bar-Enforcer
      const handoff4 = await createHandoff({
        from_agent: 'SDR-Shadow-Agent',
        to_agent: 'Quality-Bar-Enforcer',
        reason: 'Draft generated, requires quality and accuracy review',
        context: {
          summary: 'Outreach email draft for quality review',
          related_entities: ['sdr_draft', input.email],
          supporting_evidence: [
            'Draft subject and body generated',
            'Anne Metthe voice applied',
            'Concrete details included',
          ],
        },
        recommended_next_step: 'Review for factual accuracy, persona consistency, risk factors',
      })
      handoff_ids.push(handoff4.handoff_id)

      // Step 5: Quality-Bar-Enforcer - Review draft
      console.log('[Pipeline] Step 5: Quality-Bar-Enforcer')
      const qualityResult = await triggerAgent({
        agent: 'Quality-Bar-Enforcer',
        input: {
          draft: sdrDraft,
          lead: input,
        },
      })
      execution_ids.push(qualityResult.execution_id)
    }

    // Step 6: Decision-Governor - Determine autonomy level
    console.log('[Pipeline] Step 6: Decision-Governor')
    const decisionResult = await triggerAgent({
      agent: 'Decision-Governor',
      input: {
        action_type: 'email_outreach',
        draft: sdrDraft,
        lead: input,
      },
    })
    execution_ids.push(decisionResult.execution_id)

    // Simulate decision (all customer outreach requires HITL)
    const decision = 'HITL_REQUIRED'

    const duration_ms = Date.now() - startTime

    console.log(`[Pipeline] Complete in ${duration_ms}ms - Decision: ${decision}`)

    return {
      contact_id: 'generated_from_db', // This would come from /api/leads
      signal_classification: signalClassification,
      opportunity_evaluation: opportunityEvaluation,
      sdr_draft: sdrDraft,
      quality_check: { status: 'APPROVED' },
      decision,
      execution_ids,
      handoff_ids,
      duration_ms,
    }
  } catch (error) {
    console.error('[Pipeline] Error:', error)
    throw error
  }
}

function calculateExpectedValue(lead: LeadInput): number {
  // Simple EV calculation based on budget
  if (lead.budget_min && lead.budget_max) {
    const avgPrice = (lead.budget_min + lead.budget_max) / 2
    const commission_rate = 0.025 // 2.5% avg
    return Math.round(avgPrice * commission_rate)
  }

  // Default EV for inquiries without budget
  return 5000
}

function generateDraftBody(lead: LeadInput): string {
  if (lead.source === 'valuation' && lead.address) {
    return `Hi ${lead.name},

Thank you for your interest in understanding the value of your property at ${lead.address}. I'd be happy to provide you with a detailed market analysis.

I work extensively in the ${extractCity(lead.address)} area and can give you an accurate assessment based on recent comparable sales, current inventory, and market trends.

Would you be available for a brief call this week to discuss your timeline and goals? I'll prepare a full valuation report we can review together.

Best regards,
Anne Metthe, REALTOR®
eXp Realty
(603) 929-3329
anne@annemetthe.com`
  }

  return `Hi ${lead.name},

Thank you for reaching out. I'd be happy to help with your real estate needs${lead.message ? ' regarding ' + lead.message.toLowerCase() : ''}.

${lead.timeline ? `With your ${lead.timeline} timeline, ` : ''}I can provide guidance on current market conditions and help you navigate the process.

Would you be available for a brief call this week to discuss your specific situation?

Best regards,
Anne Metthe, REALTOR®
eXp Realty
(603) 929-3329
anne@annemetthe.com`
}

function extractCity(address: string): string {
  // Simple city extraction - in production would use geocoding
  const parts = address.split(',')
  return parts.length > 1 ? parts[parts.length - 2].trim() : 'your'
}
