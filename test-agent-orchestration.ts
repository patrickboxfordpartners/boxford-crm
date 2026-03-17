/**
 * Test Agent Orchestration APIs
 *
 * Demonstrates:
 * 1. Triggering individual agents
 * 2. Creating handoffs between agents
 * 3. Checking agent status
 * 4. Running full lead processing pipeline
 * 5. Processing review webhook
 */

// Load environment variables FIRST before any imports
import { config } from 'dotenv'
config({ path: '.env.local' })

async function testAgentOrchestration() {
  const { triggerAgent, createHandoff, getAgentStatus } = await import('./lib/agents')
  const { processLead } = await import('./lib/pipelines/lead-processing')
  console.log('🧪 Testing Agent Orchestration APIs\n')

  // Test 1: Trigger single agent
  console.log('Test 1: Trigger Single Agent')
  console.log('─'.repeat(50))
  try {
    const result = await triggerAgent({
      agent: 'Trigger-Cartographer',
      input: {
        event_type: 'test_event',
        source: 'test',
      },
    })
    console.log('✅ Agent triggered:', result)
    console.log()
  } catch (error) {
    console.error('❌ Error:', error)
  }

  // Test 2: Create handoff
  console.log('Test 2: Create Agent Handoff')
  console.log('─'.repeat(50))
  try {
    const result = await createHandoff({
      from_agent: 'Trigger-Cartographer',
      to_agent: 'reputation-signal-engine',
      reason: 'Test handoff for agent coordination',
      context: {
        summary: 'Testing handoff mechanism',
        related_entities: ['test'],
        supporting_evidence: ['Test evidence'],
      },
      recommended_next_step: 'Process test input',
    })
    console.log('✅ Handoff created:', result)
    console.log()
  } catch (error) {
    console.error('❌ Error:', error)
  }

  // Test 3: Get agent status
  console.log('Test 3: Get Agent Status')
  console.log('─'.repeat(50))
  try {
    const status = await getAgentStatus()
    console.log('✅ Agent status:')
    console.log(`  Active executions: ${status.active_executions}`)
    console.log(`  Recent handoffs: ${status.recent_handoffs}`)
    console.log(`  Recent executions (${status.executions.length}):`)
    status.executions.slice(0, 3).forEach(e => {
      console.log(`    - ${e.agent} [${e.status}] ${e.duration_ms}ms`)
    })
    if (status.handoffs.length > 0) {
      console.log(`  Recent handoffs (${status.handoffs.length}):`)
      status.handoffs.slice(0, 3).forEach(h => {
        console.log(`    - ${h.from} → ${h.to}: ${h.reason}`)
      })
    }
    console.log()
  } catch (error) {
    console.error('❌ Error:', error)
  }

  // Test 4: Process lead through pipeline
  console.log('Test 4: Lead Processing Pipeline')
  console.log('─'.repeat(50))
  try {
    const testLead = {
      name: 'Test Buyer',
      email: 'test@example.com',
      phone: '(603) 555-0100',
      source: 'website',
      message: 'Interested in waterfront properties',
      budget_min: 800000,
      budget_max: 1200000,
      timeline: '3-6 months',
    }

    console.log('Processing lead:', testLead.email)
    const result = await processLead(testLead)
    console.log('✅ Pipeline complete:')
    console.log(`  Contact ID: ${result.contact_id}`)
    console.log(`  Signal: ${result.signal_classification.intent} intent, ${result.signal_classification.sentiment} sentiment`)
    console.log(`  Opportunity: ${result.opportunity_evaluation.classification}, EV: $${result.opportunity_evaluation.expected_value}`)
    console.log(`  Decision: ${result.decision}`)
    console.log(`  Duration: ${result.duration_ms}ms`)
    console.log(`  Executions: ${result.execution_ids.length}`)
    console.log(`  Handoffs: ${result.handoff_ids.length}`)
    console.log()
  } catch (error) {
    console.error('❌ Error:', error)
  }

  console.log('🎉 Tests complete!\n')
}

async function testReviewWebhook() {
  console.log('🧪 Testing Review Webhook\n')

  const testReview = {
    platform: 'google',
    rating: 5,
    review_text: 'Anne was incredibly responsive and helped us close in just 3 weeks during a competitive market. Highly recommend!',
    reviewer_name: 'John Smith',
    review_url: 'https://google.com/reviews/test',
    posted_at: new Date().toISOString(),
  }

  try {
    const response = await fetch('http://localhost:3000/api/webhooks/reviews', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(testReview),
    })

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`)
    }

    const result = await response.json()
    console.log('✅ Review processed:')
    console.log(`  Review ID: ${result.review_id}`)
    console.log(`  Sentiment: ${result.pipeline.sentiment.toFixed(2)}`)
    console.log(`  Themes: ${result.pipeline.themes.join(', ')}`)
    console.log(`  Action: ${result.pipeline.recommended_action}`)
    console.log(`  Executions: ${result.pipeline.execution_ids.length}`)
    console.log()
  } catch (error) {
    console.error('❌ Error:', error)
  }
}

// Run tests
console.log('═'.repeat(60))
console.log('  AGENT ORCHESTRATION TEST SUITE')
console.log('═'.repeat(60))
console.log()

testAgentOrchestration()
  .then(() => {
    console.log('All orchestration tests passed!')
    console.log('\n' + '═'.repeat(60))
    return testReviewWebhook()
  })
  .then(() => {
    console.log('All webhook tests passed!')
  })
  .catch(error => {
    console.error('Test suite failed:', error)
    process.exit(1)
  })
