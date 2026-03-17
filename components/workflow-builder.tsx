'use client'

import { useState } from 'react'
import type { AgentName } from '@/lib/agents'

interface WorkflowNode {
  id: string
  agent: AgentName
  position: { x: number; y: number }
  config: any
}

interface WorkflowConnection {
  id: string
  from: string
  to: string
  condition?: string
}

interface Workflow {
  id: string
  name: string
  description: string
  trigger: 'webhook' | 'schedule' | 'manual'
  nodes: WorkflowNode[]
  connections: WorkflowConnection[]
  active: boolean
}

const AVAILABLE_AGENTS: AgentName[] = [
  'Trigger-Cartographer',
  'Domain-Cartographer',
  'reputation-signal-engine',
  'Opportunity-Engine',
  'Credibility-Harvester',
  'Context-Hydrator',
  'SDR-Shadow-Agent',
  'Quality-Bar-Enforcer',
  'Decision-Governor',
  'Autonomy-Monitor',
  'Memory-Arbiter',
]

export function WorkflowBuilder() {
  const [workflows, setWorkflows] = useState<Workflow[]>([
    {
      id: 'wf-1',
      name: 'Lead Processing Pipeline',
      description: 'Automated lead qualification and routing',
      trigger: 'webhook',
      active: true,
      nodes: [
        { id: 'n1', agent: 'Trigger-Cartographer', position: { x: 100, y: 100 }, config: {} },
        { id: 'n2', agent: 'reputation-signal-engine', position: { x: 300, y: 100 }, config: {} },
        { id: 'n3', agent: 'Opportunity-Engine', position: { x: 500, y: 100 }, config: {} },
        { id: 'n4', agent: 'SDR-Shadow-Agent', position: { x: 700, y: 100 }, config: {} },
      ],
      connections: [
        { id: 'c1', from: 'n1', to: 'n2' },
        { id: 'c2', from: 'n2', to: 'n3' },
        { id: 'c3', from: 'n3', to: 'n4' },
      ],
    },
  ])

  const [selectedWorkflow, setSelectedWorkflow] = useState<Workflow | null>(workflows[0])
  const [isCreating, setIsCreating] = useState(false)
  const [newWorkflowName, setNewWorkflowName] = useState('')

  function createWorkflow() {
    if (!newWorkflowName.trim()) return

    const newWorkflow: Workflow = {
      id: `wf-${Date.now()}`,
      name: newWorkflowName,
      description: '',
      trigger: 'manual',
      active: false,
      nodes: [],
      connections: [],
    }

    setWorkflows([...workflows, newWorkflow])
    setSelectedWorkflow(newWorkflow)
    setIsCreating(false)
    setNewWorkflowName('')
  }

  function addNode(agent: AgentName) {
    if (!selectedWorkflow) return

    const newNode: WorkflowNode = {
      id: `n-${Date.now()}`,
      agent,
      position: {
        x: 100 + (selectedWorkflow.nodes.length * 200),
        y: 100,
      },
      config: {},
    }

    const updated = {
      ...selectedWorkflow,
      nodes: [...selectedWorkflow.nodes, newNode],
    }

    setWorkflows(workflows.map(w => w.id === updated.id ? updated : w))
    setSelectedWorkflow(updated)
  }

  function removeNode(nodeId: string) {
    if (!selectedWorkflow) return

    const updated = {
      ...selectedWorkflow,
      nodes: selectedWorkflow.nodes.filter(n => n.id !== nodeId),
      connections: selectedWorkflow.connections.filter(c => c.from !== nodeId && c.to !== nodeId),
    }

    setWorkflows(workflows.map(w => w.id === updated.id ? updated : w))
    setSelectedWorkflow(updated)
  }

  function toggleActive(workflowId: string) {
    setWorkflows(workflows.map(w =>
      w.id === workflowId ? { ...w, active: !w.active } : w
    ))
    if (selectedWorkflow?.id === workflowId) {
      setSelectedWorkflow({ ...selectedWorkflow, active: !selectedWorkflow.active })
    }
  }

  return (
    <div className="flex h-screen">
      {/* Sidebar - Workflow List */}
      <div className="w-80 border-r border-gray-200 bg-white p-6">
        <div className="mb-6">
          <h2 className="text-lg font-semibold text-gray-900">Workflows</h2>
          <p className="text-sm text-gray-500">Build custom agent pipelines</p>
        </div>

        <button
          onClick={() => setIsCreating(true)}
          className="mb-4 w-full rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
        >
          + New Workflow
        </button>

        {isCreating && (
          <div className="mb-4 rounded-lg border border-blue-200 bg-blue-50 p-3">
            <input
              type="text"
              value={newWorkflowName}
              onChange={(e) => setNewWorkflowName(e.target.value)}
              placeholder="Workflow name"
              className="mb-2 w-full rounded border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
              autoFocus
            />
            <div className="flex gap-2">
              <button
                onClick={createWorkflow}
                className="flex-1 rounded bg-blue-600 px-3 py-1 text-sm text-white hover:bg-blue-700"
              >
                Create
              </button>
              <button
                onClick={() => {
                  setIsCreating(false)
                  setNewWorkflowName('')
                }}
                className="flex-1 rounded bg-gray-200 px-3 py-1 text-sm text-gray-700 hover:bg-gray-300"
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        <div className="space-y-2">
          {workflows.map((workflow) => (
            <div
              key={workflow.id}
              onClick={() => setSelectedWorkflow(workflow)}
              className={`cursor-pointer rounded-lg border p-3 transition-colors ${
                selectedWorkflow?.id === workflow.id
                  ? 'border-blue-500 bg-blue-50'
                  : 'border-gray-200 bg-white hover:bg-gray-50'
              }`}
            >
              <div className="flex items-start justify-between">
                <div className="flex-1">
                  <div className="font-medium text-gray-900">{workflow.name}</div>
                  <div className="mt-1 flex items-center gap-2">
                    <span className={`inline-block h-2 w-2 rounded-full ${workflow.active ? 'bg-green-500' : 'bg-gray-400'}`} />
                    <span className="text-xs text-gray-500">
                      {workflow.active ? 'Active' : 'Inactive'}
                    </span>
                    <span className="text-xs text-gray-400">•</span>
                    <span className="text-xs text-gray-500">{workflow.nodes.length} steps</span>
                  </div>
                </div>
                <button
                  onClick={(e) => {
                    e.stopPropagation()
                    toggleActive(workflow.id)
                  }}
                  className={`rounded px-2 py-1 text-xs font-medium ${
                    workflow.active
                      ? 'bg-green-100 text-green-700 hover:bg-green-200'
                      : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                  }`}
                >
                  {workflow.active ? 'On' : 'Off'}
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Main Canvas */}
      <div className="flex-1 bg-gray-50">
        {selectedWorkflow ? (
          <div className="flex h-full flex-col">
            {/* Header */}
            <div className="border-b border-gray-200 bg-white p-6">
              <h1 className="text-2xl font-bold text-gray-900">{selectedWorkflow.name}</h1>
              <p className="text-sm text-gray-500">
                {selectedWorkflow.trigger === 'webhook' && 'Triggered by webhook events'}
                {selectedWorkflow.trigger === 'schedule' && 'Runs on a schedule'}
                {selectedWorkflow.trigger === 'manual' && 'Manually triggered'}
              </p>
            </div>

            {/* Agent Palette */}
            <div className="border-b border-gray-200 bg-white p-4">
              <div className="mb-2 text-xs font-medium uppercase tracking-wider text-gray-500">
                Add Agent
              </div>
              <div className="flex flex-wrap gap-2">
                {AVAILABLE_AGENTS.map((agent) => (
                  <button
                    key={agent}
                    onClick={() => addNode(agent)}
                    className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-xs font-medium text-gray-700 hover:bg-gray-50"
                  >
                    + {agent}
                  </button>
                ))}
              </div>
            </div>

            {/* Canvas */}
            <div className="flex-1 overflow-auto p-6">
              {selectedWorkflow.nodes.length === 0 ? (
                <div className="flex h-full items-center justify-center">
                  <div className="text-center">
                    <div className="mb-4 text-6xl">🔧</div>
                    <div className="mb-2 text-lg font-medium text-gray-900">Empty Workflow</div>
                    <div className="text-sm text-gray-500">Add agents from the palette above to build your workflow</div>
                  </div>
                </div>
              ) : (
                <div className="relative min-h-full">
                  {/* Nodes */}
                  {selectedWorkflow.nodes.map((node, index) => (
                    <div
                      key={node.id}
                      className="absolute"
                      style={{ left: node.position.x, top: node.position.y }}
                    >
                      <div className="relative rounded-lg border-2 border-blue-500 bg-white p-4 shadow-lg">
                        <div className="mb-2 flex items-center justify-between">
                          <div className="rounded bg-blue-100 px-2 py-1 text-xs font-medium text-blue-700">
                            Step {index + 1}
                          </div>
                          <button
                            onClick={() => removeNode(node.id)}
                            className="text-gray-400 hover:text-red-600"
                          >
                            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                            </svg>
                          </button>
                        </div>
                        <div className="font-mono text-sm font-medium text-gray-900">{node.agent}</div>
                        {index < selectedWorkflow.nodes.length - 1 && (
                          <div className="absolute -right-14 top-1/2 flex h-0.5 w-12 items-center bg-blue-300">
                            <div className="absolute -right-1 h-0 w-0 border-b-4 border-l-4 border-t-4 border-b-transparent border-l-blue-300 border-t-transparent" />
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="border-t border-gray-200 bg-white p-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-4 text-sm text-gray-600">
                  <div>
                    <span className="font-medium">{selectedWorkflow.nodes.length}</span> agents
                  </div>
                  <div>
                    <span className="font-medium">{selectedWorkflow.connections.length}</span> connections
                  </div>
                </div>
                <div className="flex gap-2">
                  <button className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50">
                    Test Workflow
                  </button>
                  <button className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700">
                    Save Changes
                  </button>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="flex h-full items-center justify-center">
            <div className="text-center">
              <div className="mb-4 text-6xl">👈</div>
              <div className="text-lg font-medium text-gray-900">Select a workflow</div>
              <div className="text-sm text-gray-500">or create a new one to get started</div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
