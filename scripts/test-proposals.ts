/**
 * Test script to generate and email sample proposals
 * Run with: npx tsx scripts/test-proposals.ts
 */

import { config } from 'dotenv'
config({ path: '.env.local' })

import { neon } from '@neondatabase/serverless'

const DATABASE_URL = process.env.DATABASE_URL
if (!DATABASE_URL) {
  console.error('❌ DATABASE_URL not found in .env.local')
  process.exit(1)
}

const sql = neon(DATABASE_URL)

const POSTMARK_API_KEY = process.env.POSTMARK_API_KEY
if (!POSTMARK_API_KEY) {
  console.error('❌ POSTMARK_API_KEY not found in .env.local')
  process.exit(1)
}

import { sendEmail, buildProposalEmail } from '../lib/email'

async function generateTestProposals() {
  console.log('🚀 Generating test proposals...\n')

  // Proposal 1: With website analysis
  console.log('📊 Proposal #1: With website (boxfordpartners.com)')
  const proposal1 = await sql`
    INSERT INTO proposals (
      company_name,
      contact_name,
      contact_email,
      company_url,
      brief,
      status,
      proposal_data,
      analysis_data
    ) VALUES (
      'Test Company Alpha',
      'Patrick Mitchell',
      'patricktmitchell@me.com',
      'https://boxfordpartners.com',
      'Established consulting firm wanting to modernize their website and add AI-powered features. Strong brand but outdated tech stack.',
      'draft',
      '{"executiveSummary":"This is a test proposal with website analysis.","currentState":{"overview":"Test overview","strengths":["Test strength 1","Test strength 2"],"issues":["Test issue 1","Test issue 2"]},"proposedSolution":{"overview":"Test solution","phases":[{"name":"Phase 1","description":"Test phase","deliverables":["Deliverable 1"],"timeline":"4 weeks"}]},"pricing":[{"name":"Foundation","price":"$5,000","timeline":"4 weeks","description":"Basic modernization","deliverables":["Website refresh","Performance optimization"],"highlighted":false},{"name":"Growth","price":"$12,000","timeline":"6 weeks","description":"Full rebuild with AI","deliverables":["Complete redesign","AI integration","Analytics setup"],"highlighted":true},{"name":"Enterprise","price":"$25,000","timeline":"8 weeks","description":"Full transformation","deliverables":["Everything in Growth","CRM integration","Marketing automation"],"highlighted":false}],"whyBoxford":["Outcome-focused approach","Proven track record","End-to-end delivery"],"nextSteps":["Review proposal","Schedule discovery call","Sign agreement","Begin work"]}',
      '{"url":"https://boxfordpartners.com","scores":{"overall":65,"seo":70,"performance":60,"mobile":75,"security":80,"content":55},"techStack":["Next.js","Vercel"],"analytics":["Google Analytics"],"issues":[{"category":"Performance","severity":"warning","detail":"Could be faster"}]}'
    ) RETURNING id`

  const proposal1Id = proposal1[0].id
  console.log(`  ✓ Created proposal: ${proposal1Id}`)

  // Send email for proposal 1
  const trackingUrl1 = `http://localhost:3000/api/proposals/view/${proposal1Id}`
  const { html: html1, text: text1 } = buildProposalEmail(
    'Test Company Alpha',
    'Patrick Mitchell',
    trackingUrl1,
    'This is test proposal #1 - WITH website analysis. You should see site metrics and health score mentioned in the email and proposal.'
  )

  console.log('  📧 Sending email via Postmark...')
  const result1 = await sendEmail({
    to: 'patricktmitchell@me.com',
    subject: 'Test Proposal #1 (With Website) — Boxford Partners',
    htmlBody: html1,
    textBody: text1,
    tag: 'test-proposal',
  })

  if (result1.success) {
    console.log(`  ✓ Email sent! Message ID: ${result1.messageId}`)
    await sql`UPDATE proposals SET status = 'sent' WHERE id = ${proposal1Id}`
  } else {
    console.log(`  ✗ Email failed: ${result1.error}`)
  }

  console.log()

  // Proposal 2: Without website (greenfield)
  console.log('🌱 Proposal #2: Without website (greenfield)')
  const proposal2 = await sql`
    INSERT INTO proposals (
      company_name,
      contact_name,
      contact_email,
      company_url,
      brief,
      status,
      proposal_data,
      analysis_data
    ) VALUES (
      'Test Company Beta',
      'Patrick Mitchell',
      'patricktmitchell@me.com',
      NULL,
      'New local service business with no website. Strong word-of-mouth reputation but wants online presence for lead generation and credibility.',
      'draft',
      '{"executiveSummary":"This is a test proposal for a greenfield build - no existing website.","currentState":{"overview":"Test greenfield overview","strengths":["Strong reputation","Clear service offering","Ready to scale"],"issues":["No online presence means missing 70% of customers","Relying on word-of-mouth limits growth","No way to capture leads outside referrals"]},"proposedSolution":{"overview":"Build from scratch with modern stack","phases":[{"name":"Phase 1","description":"Foundation build","deliverables":["Landing page","Lead capture","Analytics"],"timeline":"3 weeks"}]},"pricing":[{"name":"Foundation","price":"$3,500","timeline":"3 weeks","description":"Landing page + lead gen","deliverables":["Professional landing page","Contact forms","Google Analytics"],"highlighted":false},{"name":"Growth","price":"$8,500","timeline":"5 weeks","description":"Full marketing site","deliverables":["Multi-page site","Blog setup","SEO optimization"],"highlighted":true},{"name":"Enterprise","price":"$18,000","timeline":"7 weeks","description":"Full platform","deliverables":["Everything in Growth","CRM integration","Booking system"],"highlighted":false}],"whyBoxford":["Greenfield expertise","Fast delivery","Modern tech stack"],"nextSteps":["Review proposal","Discuss brand/content","Approve design","Launch"]}',
      '{"url":"","scores":{"overall":0,"seo":0,"performance":0,"mobile":0,"security":0,"content":0},"techStack":["No website provided"],"analytics":[],"issues":[]}'
    ) RETURNING id`

  const proposal2Id = proposal2[0].id
  console.log(`  ✓ Created proposal: ${proposal2Id}`)

  // Send email for proposal 2
  const trackingUrl2 = `http://localhost:3000/api/proposals/view/${proposal2Id}`
  const { html: html2, text: text2 } = buildProposalEmail(
    'Test Company Beta',
    'Patrick Mitchell',
    trackingUrl2,
    'This is test proposal #2 - NO website (greenfield). You should see the proposal framed as a new build opportunity, not an audit.'
  )

  console.log('  📧 Sending email via Postmark...')
  const result2 = await sendEmail({
    to: 'patricktmitchell@me.com',
    subject: 'Test Proposal #2 (Greenfield) — Boxford Partners',
    htmlBody: html2,
    textBody: text2,
    tag: 'test-proposal',
  })

  if (result2.success) {
    console.log(`  ✓ Email sent! Message ID: ${result2.messageId}`)
    await sql`UPDATE proposals SET status = 'sent' WHERE id = ${proposal2Id}`
  } else {
    console.log(`  ✗ Email failed: ${result2.error}`)
  }

  console.log()
  console.log('✅ Done! Check patricktmitchell@me.com for both emails.')
  console.log()
  console.log('📬 You should receive:')
  console.log('   1. Test Proposal #1 (With Website) - includes site analysis')
  console.log('   2. Test Proposal #2 (Greenfield) - no website, greenfield framing')
  console.log()
  console.log('🔗 Proposal URLs:')
  console.log(`   Proposal #1: http://localhost:3000/proposals/${proposal1Id}`)
  console.log(`   Proposal #2: http://localhost:3000/proposals/${proposal2Id}`)
}

generateTestProposals()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('Error:', err)
    process.exit(1)
  })
