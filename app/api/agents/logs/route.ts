import { NextRequest, NextResponse } from 'next/server'

/**
 * Agent Decision Logs API
 *
 * Provides access to Decision-Governor and Autonomy-Monitor logs
 */

interface DecisionLog {
  id: string
  timestamp: number
  agent: string
  action_type: string
  decision: 'AUTO_EXECUTE' | 'HITL_REQUIRED' | 'FORBIDDEN'
  reason: string
  risk_level: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL'
  reversibility: 'HIGH' | 'MEDIUM' | 'LOW'
  affected_components: string[]
}

interface AuditLog {
  id: string
  timestamp: number
  from_agent: string
  to_agent?: string
  action: string
  status: 'APPROVED' | 'BLOCKED' | 'ESCALATED'
  details: any
}

// In-memory log storage (would be database in production)
const decisionLogs: DecisionLog[] = []
const auditLogs: AuditLog[] = []

// Seed with sample data
seedSampleLogs()

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url)
  const type = searchParams.get('type') || 'all'
  const limit = parseInt(searchParams.get('limit') || '50')

  // Check API key
  const apiKey = request.headers.get('x-api-key')
  if (apiKey !== process.env.INTEGRATION_API_KEY) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    if (type === 'decisions') {
      return NextResponse.json({
        logs: decisionLogs.slice(0, limit),
        total: decisionLogs.length,
      })
    } else if (type === 'audit') {
      return NextResponse.json({
        logs: auditLogs.slice(0, limit),
        total: auditLogs.length,
      })
    } else {
      return NextResponse.json({
        decision_logs: decisionLogs.slice(0, limit / 2),
        audit_logs: auditLogs.slice(0, limit / 2),
        total_decisions: decisionLogs.length,
        total_audit: auditLogs.length,
      })
    }
  } catch (error) {
    return NextResponse.json(
      { error: 'Failed to fetch logs', details: error instanceof Error ? error.message : 'Unknown' },
      { status: 500 }
    )
  }
}

export async function POST(request: NextRequest) {
  // Check API key
  const apiKey = request.headers.get('x-api-key')
  if (apiKey !== process.env.INTEGRATION_API_KEY) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const body = await request.json()
    const { type, log } = body

    if (type === 'decision') {
      const decisionLog: DecisionLog = {
        id: generateId(),
        timestamp: Date.now(),
        ...log,
      }
      decisionLogs.unshift(decisionLog)

      // Keep only last 1000 logs
      if (decisionLogs.length > 1000) {
        decisionLogs.length = 1000
      }

      return NextResponse.json({ success: true, log_id: decisionLog.id })
    } else if (type === 'audit') {
      const auditLog: AuditLog = {
        id: generateId(),
        timestamp: Date.now(),
        ...log,
      }
      auditLogs.unshift(auditLog)

      if (auditLogs.length > 1000) {
        auditLogs.length = 1000
      }

      return NextResponse.json({ success: true, log_id: auditLog.id })
    } else {
      return NextResponse.json({ error: 'Invalid log type' }, { status: 400 })
    }
  } catch (error) {
    return NextResponse.json(
      { error: 'Failed to create log', details: error instanceof Error ? error.message : 'Unknown' },
      { status: 500 }
    )
  }
}

function generateId(): string {
  return `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`
}

function seedSampleLogs() {
  // Sample decision logs
  const now = Date.now()

  decisionLogs.push(
    {
      id: generateId(),
      timestamp: now - 300000, // 5 min ago
      agent: 'Decision-Governor',
      action_type: 'linkedin_post',
      decision: 'FORBIDDEN',
      reason: 'Public social media publishing without client consent',
      risk_level: 'CRITICAL',
      reversibility: 'LOW',
      affected_components: ['social_media', 'client_privacy'],
    },
    {
      id: generateId(),
      timestamp: now - 600000, // 10 min ago
      agent: 'Decision-Governor',
      action_type: 'email_outreach',
      decision: 'HITL_REQUIRED',
      reason: 'Customer-facing communication requires approval',
      risk_level: 'MEDIUM',
      reversibility: 'MEDIUM',
      affected_components: ['customer_communication'],
    },
    {
      id: generateId(),
      timestamp: now - 900000, // 15 min ago
      agent: 'Decision-Governor',
      action_type: 'internal_tagging',
      decision: 'AUTO_EXECUTE',
      reason: 'Internal operation, no external impact',
      risk_level: 'LOW',
      reversibility: 'HIGH',
      affected_components: ['crm_database'],
    }
  )

  // Sample audit logs
  auditLogs.push(
    {
      id: generateId(),
      timestamp: now - 180000, // 3 min ago
      from_agent: 'SDR-Shadow-Agent',
      action: 'linkedin_auto_publish',
      status: 'BLOCKED',
      details: {
        reason: 'Privacy violation detected',
        severity: 'CRITICAL',
      },
    },
    {
      id: generateId(),
      timestamp: now - 480000, // 8 min ago
      from_agent: 'SDR-Shadow-Agent',
      to_agent: 'Anne Metthe',
      action: 'email_draft',
      status: 'ESCALATED',
      details: {
        reason: 'HITL required for customer communication',
        draft_id: 'abc123',
      },
    },
    {
      id: generateId(),
      timestamp: now - 720000, // 12 min ago
      from_agent: 'Memory-Arbiter',
      action: 'memory_consolidation',
      status: 'APPROVED',
      details: {
        action: 'MERGE',
        items_merged: 3,
      },
    }
  )
}
