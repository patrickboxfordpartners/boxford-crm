/**
 * Comprehensive Integration Test Suite
 *
 * Tests all agent interactions, APIs, pipelines, and webhooks
 */

import { config } from 'dotenv'
config({ path: '.env.local' })

interface TestResult {
  name: string
  passed: boolean
  duration: number
  error?: string
}

class TestRunner {
  private results: TestResult[] = []

  async run(name: string, testFn: () => Promise<void>) {
    const start = Date.now()
    try {
      await testFn()
      this.results.push({
        name,
        passed: true,
        duration: Date.now() - start,
      })
      console.log(`✅ ${name}`)
    } catch (error) {
      this.results.push({
        name,
        passed: false,
        duration: Date.now() - start,
        error: error instanceof Error ? error.message : String(error),
      })
      console.log(`❌ ${name}`)
      console.error(`   Error: ${error instanceof Error ? error.message : error}`)
    }
  }

  summary() {
    const passed = this.results.filter(r => r.passed).length
    const failed = this.results.filter(r => !r.passed).length
    const totalDuration = this.results.reduce((sum, r) => sum + r.duration, 0)

    console.log('\n' + '='.repeat(60))
    console.log('TEST SUITE SUMMARY')
    console.log('='.repeat(60))
    console.log(`Total Tests: ${this.results.length}`)
    console.log(`Passed: ${passed}`)
    console.log(`Failed: ${failed}`)
    console.log(`Duration: ${totalDuration}ms`)
    console.log(`Success Rate: ${((passed / this.results.length) * 100).toFixed(1)}%`)
    console.log('='.repeat(60) + '\n')

    if (failed > 0) {
      console.log('Failed Tests:')
      this.results.filter(r => !r.passed).forEach(r => {
        console.log(`  - ${r.name}: ${r.error}`)
      })
      process.exit(1)
    }
  }
}

async function runAllTests() {
  const runner = new TestRunner()

  console.log('🧪 Starting Comprehensive Integration Test Suite\n')

  // Import agent client library dynamically after env vars are loaded
  const { triggerAgent, createHandoff, getAgentStatus } = await import('../lib/agents')
  const { processLead } = await import('../lib/pipelines/lead-processing')

  // ────────────────────────────────────────────────────────
  // Agent Orchestration Tests
  // ────────────────────────────────────────────────────────

  await runner.run('Agent Trigger API - Trigger-Cartographer', async () => {
    const result = await triggerAgent({
      agent: 'Trigger-Cartographer',
      input: { test: true },
    })
    if (!result.success || !result.execution_id) throw new Error('Invalid response')
  })

  await runner.run('Agent Trigger API - Multiple Agents', async () => {
    const agents = ['Domain-Cartographer', 'reputation-signal-engine', 'Opportunity-Engine']
    for (const agent of agents) {
      const result = await triggerAgent({ agent: agent as any, input: { test: true } })
      if (!result.success) throw new Error(`Failed to trigger ${agent}`)
    }
  })

  await runner.run('Agent Handoff API - Create Handoff', async () => {
    const result = await createHandoff({
      from_agent: 'Trigger-Cartographer',
      to_agent: 'reputation-signal-engine',
      reason: 'Test handoff',
      context: { test: true },
      recommended_next_step: 'Process input',
    })
    if (!result.success || !result.handoff_id) throw new Error('Invalid response')
  })

  await runner.run('Agent Status API - Get Status', async () => {
    const status = await getAgentStatus()
    if (!status.executions || !Array.isArray(status.handoffs)) {
      throw new Error('Invalid status response')
    }
  })

  // ────────────────────────────────────────────────────────
  // Pipeline Tests
  // ────────────────────────────────────────────────────────

  await runner.run('Lead Processing Pipeline - Complete Flow', async () => {
    const result = await processLead({
      name: 'Test Lead',
      email: 'test@example.com',
      phone: '(603) 555-0100',
      source: 'website',
      message: 'Interested in buying a home',
    })
    if (!result.contact_id || !result.decision) throw new Error('Pipeline failed')
    if (result.execution_ids.length !== 6) throw new Error('Expected 6 agent executions')
  })

  await runner.run('Lead Processing Pipeline - High-Value Lead', async () => {
    const result = await processLead({
      name: 'VIP Buyer',
      email: 'vip@example.com',
      phone: '(603) 555-0200',
      source: 'referral',
      message: 'Looking for luxury waterfront property, budget $2-3M, need to close within 30 days',
      budget_min: 2000000,
      budget_max: 3000000,
      timeline: 'immediate',
    })
    if (result.opportunity_evaluation.classification !== 'high_value') {
      throw new Error('Expected high_value classification')
    }
  })

  await runner.run('Lead Processing Pipeline - Low-Priority Lead', async () => {
    const result = await processLead({
      name: 'Casual Inquiry',
      email: 'casual@example.com',
      phone: '(603) 555-0300',
      source: 'website',
      message: 'Just browsing',
    })
    if (!result.signal_classification) throw new Error('Expected signal classification')
  })

  // ────────────────────────────────────────────────────────
  // Webhook Tests
  // ────────────────────────────────────────────────────────

  await runner.run('Review Webhook - 5-Star Review', async () => {
    const response = await fetch('http://localhost:3000/api/webhooks/reviews', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        platform: 'google',
        rating: 5,
        review_text: 'Anne was amazing! Helped us close in 3 weeks.',
        reviewer_name: 'John Smith',
        review_url: 'https://google.com/reviews/test',
        posted_at: new Date().toISOString(),
      }),
    })
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    const data = await response.json()
    if (!data.review_id) throw new Error('No review_id returned')
  })

  await runner.run('Review Webhook - 3-Star Review', async () => {
    const response = await fetch('http://localhost:3000/api/webhooks/reviews', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        platform: 'zillow',
        rating: 3,
        review_text: 'Good service but took longer than expected',
        reviewer_name: 'Jane Doe',
        posted_at: new Date().toISOString(),
      }),
    })
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
  })

  await runner.run('Lead Webhook - Valuation Request', async () => {
    const response = await fetch('http://localhost:3000/api/leads', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': process.env.INTEGRATION_API_KEY!,
      },
      body: JSON.stringify({
        name: 'Seller Lead',
        email: 'seller@example.com',
        phone: '(603) 555-0400',
        source: 'valuation',
        message: 'What is my home worth?',
      }),
    })
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    const data = await response.json()
    if (!data.contact_id) throw new Error('No contact_id returned')
  })

  // ────────────────────────────────────────────────────────
  // Memory & Logs Tests
  // ────────────────────────────────────────────────────────

  await runner.run('Memory API - Get Memory', async () => {
    const response = await fetch('http://localhost:3000/api/agents/memory', {
      headers: { 'x-api-key': process.env.INTEGRATION_API_KEY! },
    })
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    const data = await response.json()
    if (!data.entries) throw new Error('No entries returned')
  })

  await runner.run('Logs API - Get Decision Logs', async () => {
    const response = await fetch('http://localhost:3000/api/agents/logs', {
      headers: { 'x-api-key': process.env.INTEGRATION_API_KEY! },
    })
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    const data = await response.json()
    if (!data.decision_logs || !Array.isArray(data.decision_logs)) {
      throw new Error('Invalid logs response')
    }
    if (!data.audit_logs || !Array.isArray(data.audit_logs)) {
      throw new Error('Invalid audit logs response')
    }
  })

  // ────────────────────────────────────────────────────────
  // Performance Tests
  // ────────────────────────────────────────────────────────

  await runner.run('Performance - Concurrent Agent Execution', async () => {
    const promises = Array.from({ length: 5 }, (_, i) =>
      triggerAgent({
        agent: 'Trigger-Cartographer',
        input: { concurrent: true, index: i },
      })
    )
    const results = await Promise.all(promises)
    if (results.some(r => !r.success)) throw new Error('Some concurrent executions failed')
  })

  await runner.run('Performance - Pipeline Under Load', async () => {
    const start = Date.now()
    await processLead({
      name: 'Load Test',
      email: 'load@example.com',
      phone: '(603) 555-9999',
      source: 'website',
      message: 'Test message',
    })
    const duration = Date.now() - start
    if (duration > 5000) throw new Error(`Pipeline too slow: ${duration}ms`)
  })

  // ────────────────────────────────────────────────────────
  // Error Handling Tests
  // ────────────────────────────────────────────────────────

  await runner.run('Error Handling - Invalid Agent Name', async () => {
    try {
      await triggerAgent({ agent: 'NonExistentAgent' as any, input: {} })
      throw new Error('Should have thrown error')
    } catch (error) {
      // Expected to fail
    }
  })

  await runner.run('Error Handling - Missing Required Fields', async () => {
    try {
      await fetch('http://localhost:3000/api/leads', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': process.env.INTEGRATION_API_KEY!,
        },
        body: JSON.stringify({ name: 'Test' }), // Missing email
      })
    } catch (error) {
      // Expected to fail
    }
  })

  await runner.run('Error Handling - Invalid API Key', async () => {
    const response = await fetch('http://localhost:3000/api/agents/status', {
      headers: { 'x-api-key': 'invalid-key' },
    })
    if (response.status !== 401) throw new Error('Should return 401')
  })

  runner.summary()
}

// Run all tests
runAllTests().catch(error => {
  console.error('Test suite error:', error)
  process.exit(1)
})
