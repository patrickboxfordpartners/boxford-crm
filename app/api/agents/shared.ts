/**
 * Shared state and utilities for agent orchestration API
 */

export interface AgentExecution {
  id: string
  agent: string
  status: 'pending' | 'running' | 'completed' | 'failed'
  startedAt: number
  completedAt?: number
  input: any
  output?: any
  error?: string
}

export interface AgentHandoff {
  id: string
  from_agent: string
  to_agent: string
  timestamp: number
  reason: string
  context: any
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
}, 10 * 60 * 1000) // Every 10 minutes

export function generateId(): string {
  return `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`
}

export async function simulateAgentExecution(agent: string, input: any): Promise<any> {
  // Simulate agent processing delay
  await new Promise(resolve => setTimeout(resolve, Math.random() * 1000 + 500))

  // Simulate agent output
  return {
    agent,
    timestamp: Date.now(),
    result: `Processed by ${agent}`,
    input_summary: typeof input === 'object' ? JSON.stringify(input).slice(0, 100) : String(input),
  }
}
