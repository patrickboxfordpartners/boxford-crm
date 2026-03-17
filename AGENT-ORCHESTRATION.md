# Agent Orchestration System

Complete implementation of agent workflow automation, pipelines, and monitoring.

## Overview

The agent orchestration system provides:
1. **REST APIs** for triggering agents and creating handoffs
2. **Client library** for type-safe agent interactions
3. **Processing pipelines** for common workflows (leads, reviews)
4. **Webhook handlers** for external events
5. **Status monitoring** for active agents and executions

---

## Architecture

```
┌─────────────────┐
│  External Event │ (Form submission, review, etc.)
└────────┬────────┘
         │
         ├─→ Webhook Handler (/api/webhooks/*)
         │   ├─ Store event in DB
         │   └─ Trigger agent pipeline
         │
         ├─→ Agent Orchestration API (/api/agents/*)
         │   ├─ /trigger  → Start agent execution
         │   ├─ /handoff  → Create agent-to-agent handoff
         │   └─ /status   → Monitor active agents
         │
         ├─→ Processing Pipeline (lib/pipelines/*)
         │   ├─ Coordinate multiple agents
         │   ├─ Manage handoffs
         │   └─ Return results
         │
         └─→ Database & Logs
             ├─ Execution tracking
             ├─ Handoff logs
             └─ Audit trail
```

---

## API Reference

### POST /api/agents/trigger

Trigger an agent workflow programmatically.

**Request:**
```json
{
  "agent": "Trigger-Cartographer",
  "input": {
    "event_type": "lead_submission",
    "data": {...}
  },
  "workflow_id": "optional-custom-id"
}
```

**Response:**
```json
{
  "success": true,
  "execution_id": "1234567890-abc123",
  "status": "pending",
  "message": "Agent Trigger-Cartographer workflow triggered"
}
```

**Supported Agents:**
- `Trigger-Cartographer`
- `Domain-Cartographer`
- `reputation-signal-engine`
- `Opportunity-Engine`
- `Credibility-Harvester`
- `Context-Hydrator`
- `Context-Window-Manager`
- `Synthesis-Engine`
- `Decision-Governor`
- `Autonomy-Monitor`
- `Quality-Bar-Enforcer`
- `Persona-Integrity-Auditor`
- `Scenario-Forecaster`
- `SDR-Shadow-Agent`
- `Naming-Engine`
- `Boxford-Consulting-Engine`
- `Memory-Arbiter`
- `Workflow-Router`
- `state-sentinel`

---

### POST /api/agents/handoff

Create a handoff from one agent to another.

**Request:**
```json
{
  "from_agent": "Trigger-Cartographer",
  "to_agent": "reputation-signal-engine",
  "reason": "Event requires signal classification",
  "context": {
    "summary": "5-star review posted",
    "related_entities": ["review", "google"],
    "supporting_evidence": ["Rating: 5/5", "Positive sentiment"]
  },
  "recommended_next_step": "Classify sentiment and extract themes"
}
```

**Response:**
```json
{
  "success": true,
  "handoff_id": "1234567890-xyz789",
  "status": "pending",
  "message": "Handoff from Trigger-Cartographer to reputation-signal-engine created",
  "recommended_next_step": "Classify sentiment and extract themes"
}
```

---

### GET /api/agents/status

Get status of active and recent agent executions.

**Response:**
```json
{
  "active_executions": 2,
  "recent_handoffs": 5,
  "executions": [
    {
      "id": "1234567890-abc123",
      "agent": "Trigger-Cartographer",
      "status": "completed",
      "started_at": "2026-03-17T10:30:00Z",
      "completed_at": "2026-03-17T10:30:02Z",
      "duration_ms": 2000
    }
  ],
  "handoffs": [
    {
      "id": "1234567890-xyz789",
      "from": "Trigger-Cartographer",
      "to": "reputation-signal-engine",
      "timestamp": "2026-03-17T10:30:00Z",
      "reason": "Event requires signal classification",
      "status": "pending"
    }
  ]
}
```

---

### POST /api/webhooks/reviews

Receive review notifications from external platforms.

**Request:**
```json
{
  "platform": "google",
  "rating": 5,
  "review_text": "Anne was incredibly responsive...",
  "reviewer_name": "John Smith",
  "review_url": "https://google.com/reviews/...",
  "posted_at": "2026-03-17T10:00:00Z"
}
```

**Response:**
```json
{
  "success": true,
  "review_id": "uuid-here",
  "pipeline": {
    "execution_ids": ["exec1", "exec2", "exec3"],
    "handoff_ids": ["hand1", "hand2"],
    "sentiment": 0.92,
    "themes": ["responsiveness", "speed_to_close"],
    "recommended_action": "testimonial_request"
  }
}
```

---

## Client Library Usage

### Triggering Agents

```typescript
import { triggerAgent } from '@/lib/agents'

const result = await triggerAgent({
  agent: 'Opportunity-Engine',
  input: {
    signal: { sentiment: 0.85, intent: 'high' },
    lead: { email: 'user@example.com', budget: 500000 }
  }
})

console.log(result.execution_id)
```

### Creating Handoffs

```typescript
import { createHandoff } from '@/lib/agents'

const handoff = await createHandoff({
  from_agent: 'reputation-signal-engine',
  to_agent: 'Opportunity-Engine',
  reason: 'High-intent signal requires opportunity evaluation',
  context: {
    summary: '5-star review with strong testimonial themes',
    related_entities: ['review', 'testimonial'],
    supporting_evidence: ['Rating: 5/5', 'Mentions responsiveness']
  },
  recommended_next_step: 'Evaluate testimonial request timing'
})

console.log(handoff.handoff_id)
```

### Monitoring Status

```typescript
import { getAgentStatus } from '@/lib/agents'

const status = await getAgentStatus()

console.log(`Active: ${status.active_executions}`)
status.executions.forEach(exec => {
  console.log(`${exec.agent} [${exec.status}] ${exec.duration_ms}ms`)
})
```

### Running Agent Chains

```typescript
import { triggerAgentChain } from '@/lib/agents'

const results = await triggerAgentChain(
  ['Trigger-Cartographer', 'reputation-signal-engine', 'Opportunity-Engine'],
  { event: 'review_posted', rating: 5 }
)

// Each agent's output becomes input for next
console.log(results)
```

---

## Processing Pipelines

### Lead Processing Pipeline

Automatically orchestrates:
1. Trigger-Cartographer → Event routing
2. reputation-signal-engine → Signal classification
3. Opportunity-Engine → Opportunity evaluation
4. SDR-Shadow-Agent → Draft generation
5. Quality-Bar-Enforcer → Quality review
6. Decision-Governor → Autonomy determination

```typescript
import { processLead } from '@/lib/pipelines/lead-processing'

const result = await processLead({
  name: 'John Doe',
  email: 'john@example.com',
  phone: '(603) 555-0100',
  source: 'website',
  budget_min: 500000,
  budget_max: 750000
})

console.log(result.decision) // 'HITL_REQUIRED' or 'AUTO_EXECUTE'
```

### Review Processing Pipeline

Automatically orchestrates:
1. Trigger-Cartographer → Event routing
2. reputation-signal-engine → Sentiment + theme extraction
3. Opportunity-Engine → Testimonial/referral opportunity
4. SDR-Shadow-Agent → Response draft generation

**Trigger via webhook:**
```bash
curl -X POST http://localhost:3000/api/webhooks/reviews \
  -H "Content-Type: application/json" \
  -d '{
    "platform": "google",
    "rating": 5,
    "review_text": "Anne was great!",
    "reviewer_name": "John Smith"
  }'
```

---

## Database Schema

### Reviews Table

```sql
CREATE TABLE reviews (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  platform TEXT NOT NULL,
  rating INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
  review_text TEXT NOT NULL,
  reviewer_name TEXT,
  review_url TEXT,
  posted_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  status TEXT NOT NULL DEFAULT 'pending_review',
  processed_at TIMESTAMP WITH TIME ZONE,
  sentiment_score NUMERIC(3,2),
  themes TEXT[] DEFAULT '{}',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);
```

---

## Testing

Run the test suite:

```bash
npx tsx test-agent-orchestration.ts
```

**Tests:**
1. Trigger single agent
2. Create handoff
3. Get agent status
4. Process lead through pipeline
5. Process review webhook

---

## Monitoring

### In-Memory Tracking

Executions and handoffs are tracked in-memory with:
- 1-hour retention window
- Automatic cleanup every 10 minutes
- Status: `pending`, `running`, `completed`, `failed`

### Logs

All agent activity is logged:
```
[Pipeline] Step 1: Trigger-Cartographer
[AGENT HANDOFF] Trigger-Cartographer → reputation-signal-engine: Event requires classification
[Pipeline] Step 2: reputation-signal-engine
[Pipeline] Complete in 2340ms - Decision: HITL_REQUIRED
```

### Future: Dashboard

Coming soon:
- Real-time agent activity visualization
- Execution timelines
- Handoff graphs
- Performance metrics

---

## Configuration

### Environment Variables

```bash
# Required for agent API authentication
INTEGRATION_API_KEY="your-api-key-here"

# Optional: Agent API base URL (for client library)
NEXT_PUBLIC_REALTY_CRM_URL="https://realty-crm-anne-metthe.vercel.app"
```

---

## Next Steps

**Phase 2 Complete:** ✅ Agent orchestration API + pipelines

**Phase 3 (Visibility & Control):**
- [ ] Agent coordination dashboard
- [ ] Decision logs viewer
- [ ] Memory inspector UI
- [ ] Real-time monitoring

**Phase 4 (Advanced Features):**
- [ ] Lead scoring visualization
- [ ] Webhook simulator
- [ ] Performance analytics
- [ ] Agent performance optimization

---

## Troubleshooting

### "Unauthorized" error

Check that `INTEGRATION_API_KEY` is set in `.env.local` and matches the key used in requests.

### Agent executions not appearing in status

Executions are retained for 1 hour. Check timing and ensure agent was triggered successfully.

### Pipeline timeout

Default timeout is 30 seconds per agent. Check individual agent performance and adjust if needed.

---

**Last Updated:** 2026-03-17
**Status:** Phase 1 & 2 Complete ✅
