/**
 * Shared state and utilities for agent orchestration API
 *
 * Agent execution is currently stub-only — the API contract is stable
 * but actual AI dispatch (e.g., Claude API) is not yet wired up.
 * Executions and handoffs are tracked in-memory for status reporting.
 */

export interface AgentExecution {
  id: string
  agent: string
  status: 'pending' | 'running' | 'completed' | 'failed'
  startedAt: number
  completedAt?: number
  input: unknown
  output?: unknown
  error?: string
}

export interface AgentHandoff {
  id: string
  from_agent: string
  to_agent: string
  timestamp: number
  reason: string
  context: unknown
  status: 'pending' | 'accepted' | 'rejected'
}

export const executions = new Map<string, AgentExecution>()
export const handoffs = new Map<string, AgentHandoff>()

// Cleanup old executions (>1 hour)
setInterval(() => {
  const oneHourAgo = Date.now() - (60 * 60 * 1000)
  for (const [id, execution] of executions.entries()) {
    if (execution.completedAt && execution.completedAt < oneHourAgo) {
      executions.delete(id)
    }
  }
  for (const [id, handoff] of handoffs.entries()) {
    if (handoff.timestamp < oneHourAgo) {
      handoffs.delete(id)
    }
  }
}, 10 * 60 * 1000)

export function generateId(): string {
  return `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`
}

const VALID_AGENTS = [
  'Trigger-Cartographer', 'Domain-Cartographer', 'reputation-signal-engine',
  'Opportunity-Engine', 'Credibility-Harvester', 'Context-Hydrator',
  'Context-Window-Manager', 'Synthesis-Engine', 'Decision-Governor',
  'Autonomy-Monitor', 'Quality-Bar-Enforcer', 'Persona-Integrity-Auditor',
  'Scenario-Forecaster', 'SDR-Shadow-Agent', 'Naming-Engine',
  'Boxford-Consulting-Engine', 'Memory-Arbiter', 'Workflow-Router',
  'state-sentinel',
] as const

export type AgentName = typeof VALID_AGENTS[number]

export function isValidAgent(name: string): name is AgentName {
  return VALID_AGENTS.includes(name as AgentName)
}
