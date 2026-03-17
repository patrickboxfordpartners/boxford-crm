/**
 * Agent Orchestration Client Library
 *
 * Provides type-safe interface for triggering agent workflows,
 * creating handoffs, and monitoring agent execution.
 */

const API_BASE = process.env.NEXT_PUBLIC_REALTY_CRM_URL || (typeof window === 'undefined' ? 'http://localhost:3000' : '')
const API_KEY = process.env.INTEGRATION_API_KEY || ''

export type AgentName =
  | 'Trigger-Cartographer'
  | 'Domain-Cartographer'
  | 'reputation-signal-engine'
  | 'Opportunity-Engine'
  | 'Credibility-Harvester'
  | 'Context-Hydrator'
  | 'Context-Window-Manager'
  | 'Synthesis-Engine'
  | 'Decision-Governor'
  | 'Autonomy-Monitor'
  | 'Quality-Bar-Enforcer'
  | 'Persona-Integrity-Auditor'
  | 'Scenario-Forecaster'
  | 'SDR-Shadow-Agent'
  | 'Naming-Engine'
  | 'Boxford-Consulting-Engine'
  | 'Memory-Arbiter'
  | 'Workflow-Router'
  | 'state-sentinel'

export type AgentStatus = 'pending' | 'running' | 'completed' | 'failed'
export type HandoffStatus = 'pending' | 'accepted' | 'rejected'

export interface TriggerAgentParams {
  agent: AgentName
  input: any
  workflow_id?: string
}

export interface TriggerAgentResponse {
  success: boolean
  execution_id: string
  status: AgentStatus
  message: string
}

export interface HandoffParams {
  from_agent: AgentName
  to_agent: AgentName
  reason: string
  context?: any
  recommended_next_step?: string
}

export interface HandoffResponse {
  success: boolean
  handoff_id: string
  status: HandoffStatus
  message: string
  recommended_next_step?: string
}

export interface AgentExecution {
  id: string
  agent: string
  status: AgentStatus
  started_at: string
  completed_at?: string
  duration_ms: number
}

export interface AgentHandoff {
  id: string
  from: string
  to: string
  timestamp: string
  reason: string
  status: HandoffStatus
}

export interface AgentStatusResponse {
  active_executions: number
  recent_handoffs: number
  executions: AgentExecution[]
  handoffs: AgentHandoff[]
}

/**
 * Triggers an agent workflow programmatically
 */
export async function triggerAgent(params: TriggerAgentParams): Promise<TriggerAgentResponse> {
  const response = await fetch(`${API_BASE}/api/agents/trigger`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': API_KEY,
    },
    body: JSON.stringify(params),
  })

  if (!response.ok) {
    const error = await response.json()
    throw new Error(`Agent trigger failed: ${error.error || response.statusText}`)
  }

  return response.json()
}

/**
 * Creates a handoff from one agent to another
 */
export async function createHandoff(params: HandoffParams): Promise<HandoffResponse> {
  const response = await fetch(`${API_BASE}/api/agents/handoff`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': API_KEY,
    },
    body: JSON.stringify(params),
  })

  if (!response.ok) {
    const error = await response.json()
    throw new Error(`Handoff creation failed: ${error.error || response.statusText}`)
  }

  return response.json()
}

/**
 * Gets status of active and recent agent executions
 */
export async function getAgentStatus(): Promise<AgentStatusResponse> {
  const response = await fetch(`${API_BASE}/api/agents/status`, {
    method: 'GET',
    headers: {
      'x-api-key': API_KEY,
    },
  })

  if (!response.ok) {
    const error = await response.json()
    throw new Error(`Status fetch failed: ${error.error || response.statusText}`)
  }

  return response.json()
}

/**
 * Helper: Trigger agent workflow chain
 *
 * Triggers multiple agents in sequence, passing output of each as input to next
 */
export async function triggerAgentChain(
  agents: AgentName[],
  initialInput: any
): Promise<any[]> {
  const results: any[] = []
  let currentInput = initialInput

  for (const agent of agents) {
    const response = await triggerAgent({
      agent,
      input: currentInput,
    })

    // Wait for completion (poll status)
    const output = await pollExecution(response.execution_id)
    results.push(output)

    // Use output as input for next agent
    currentInput = output
  }

  return results
}

/**
 * Helper: Poll execution until complete
 */
async function pollExecution(executionId: string, maxAttempts = 30): Promise<any> {
  for (let i = 0; i < maxAttempts; i++) {
    const status = await getAgentStatus()
    const execution = status.executions.find(e => e.id === executionId)

    if (!execution) {
      throw new Error(`Execution ${executionId} not found`)
    }

    if (execution.status === 'completed') {
      return execution
    }

    if (execution.status === 'failed') {
      throw new Error(`Execution ${executionId} failed`)
    }

    // Wait 1 second before next poll
    await new Promise(resolve => setTimeout(resolve, 1000))
  }

  throw new Error(`Execution ${executionId} timed out after ${maxAttempts} attempts`)
}

/**
 * Helper: Create standard handoff object
 */
export function createHandoffObject(
  from_agent: AgentName,
  to_agent: AgentName,
  reason: string,
  context: {
    summary: string
    related_entities: string[]
    supporting_evidence: string[]
  },
  recommended_next_step: string
) {
  return {
    handoff: {
      from_agent,
      to_agent,
      timestamp: new Date().toISOString(),
      reason,
      context,
      recommended_next_step,
    },
  }
}
