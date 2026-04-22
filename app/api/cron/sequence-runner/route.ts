import { NextRequest, NextResponse } from 'next/server'
import { sql } from '@/lib/db'
import { SESv2Client, SendEmailCommand } from '@aws-sdk/client-sesv2'

export const dynamic = 'force-dynamic'

const ses = new SESv2Client({
  region: process.env.AWS_REGION || 'us-east-1',
  credentials: {
    accessKeyId: process.env.AWS_ACCESS_KEY_ID!,
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY!,
  },
})

const STEP_SUBJECTS: Record<number, string> = {
  1: 'Following up on your proposal',
  2: 'Still here when you\'re ready',
  3: 'Last check-in from Boxford',
}

const STEP_BODY = (step: number, contactName: string, companyName: string, proposalId: string) => {
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://boxford-crm.vercel.app'
  const link = `${baseUrl}/proposals/${proposalId}`
  const firstName = contactName.split(' ')[0]

  if (step === 1) return `Hi ${firstName},

Just wanted to follow up on the proposal I sent over for ${companyName}. Happy to answer any questions or walk through it on a quick call.

View proposal: ${link}

Best,
Patrick
Boxford Partners`

  if (step === 2) return `Hi ${firstName},

Circling back one more time on the Boxford proposal for ${companyName}. No pressure — just want to make sure it landed and you had a chance to review it.

If the timing isn't right, just let me know and I'll follow up later.

View proposal: ${link}

Best,
Patrick`

  return `Hi ${firstName},

This will be my last follow-up on the proposal for ${companyName}. If now isn't the right time, I completely understand — feel free to reach out whenever you're ready.

View proposal: ${link}

Best,
Patrick
Boxford Partners`
}

export async function GET(request: NextRequest) {
  const authHeader = request.headers.get('authorization')
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  // Find due sequences (not yet sent or skipped)
  const due = await sql`
    SELECT s.*, p.status AS proposal_status
    FROM sequences s
    JOIN proposals p ON p.id = s.proposal_id
    WHERE s.sent_at IS NULL
      AND s.skipped_at IS NULL
      AND s.scheduled_at <= NOW()
    ORDER BY s.scheduled_at ASC
    LIMIT 50`

  let sent = 0
  let skipped = 0

  for (const seq of due) {
    // Skip if proposal was accepted/declined/no longer sent
    if (['accepted', 'declined'].includes(seq.proposal_status)) {
      await sql`UPDATE sequences SET skipped_at = NOW(), skip_reason = 'proposal_resolved' WHERE id = ${seq.id}`
      skipped++
      continue
    }

    try {
      const html = `<pre style="font-family:sans-serif;white-space:pre-wrap;font-size:14px;line-height:1.6;max-width:560px;">${STEP_BODY(seq.step, seq.contact_name, seq.company_name, seq.proposal_id)}</pre>`

      await ses.send(new SendEmailCommand({
        FromEmailAddress: 'Patrick Mitchell <hello@boxfordpartners.com>',
        Destination: { ToAddresses: [seq.contact_email] },
        Content: {
          Simple: {
            Subject: { Data: STEP_SUBJECTS[seq.step] || 'Following up' },
            Body: { Html: { Data: html }, Text: { Data: STEP_BODY(seq.step, seq.contact_name, seq.company_name, seq.proposal_id) } },
          },
        },
      }))

      await sql`UPDATE sequences SET sent_at = NOW() WHERE id = ${seq.id}`
      await sql`
        INSERT INTO activities (contact_id, type, description, date)
        SELECT p.contact_id, 'email', ${'Sequence email sent (step ' + seq.step + '): ' + (STEP_SUBJECTS[seq.step] || 'Follow-up')}, CURRENT_DATE
        FROM proposals p WHERE p.id = ${seq.proposal_id} AND p.contact_id IS NOT NULL`

      sent++
    } catch (err) {
      console.error(`[sequence-runner] Failed to send step ${seq.step} for proposal ${seq.proposal_id}:`, err)
    }
  }

  return NextResponse.json({ sent, skipped, processed: due.length })
}
