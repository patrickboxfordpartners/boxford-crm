import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { sql } from '@/lib/db'
import { resolveSdrTarget, sdrPushResult, type SdrPushDecision } from '@/lib/sdr-push'

export const dynamic = 'force-dynamic'

// Pushes a CRM contact into the aggressive-sdr pipeline.
// The aggressive-sdr app must have BOXFORD_CRM_WEBHOOK_URL configured pointing
// back to /api/webhooks/sdr for the results to flow back in.

export async function POST(request: NextRequest) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  try {
    const { contactId } = await request.json()
    if (!contactId) return NextResponse.json({ error: 'contactId required' }, { status: 400 })

    const contacts = await sql`SELECT * FROM contacts WHERE id = ${contactId}`
    if (contacts.length === 0) return NextResponse.json({ error: 'Contact not found' }, { status: 404 })

    const contact = contacts[0]
    const target = resolveSdrTarget({
      url: process.env.AGGRESSIVE_SDR_API_URL,
      key: process.env.AGGRESSIVE_SDR_API_KEY || process.env.INTEGRATION_API_KEY,
    })

    let decision: SdrPushDecision = sdrPushResult({ keyPresent: Boolean(target.key) })
    if (target.key) {
      try {
        const sdrRes = await fetch(`${target.url}/api/leads`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-api-key': target.key,
          },
          body: JSON.stringify({
            name: contact.name,
            email: contact.email,
            phone: contact.phone,
            company: contact.company,
            title: contact.title,
            company_url: contact.metadata?.company_url || null,
            source: 'boxford-crm',
            workspace: contact.workspace,
            notes: contact.notes,
            // Webhook back to this CRM
            result_webhook: `${process.env.NEXT_PUBLIC_APP_URL || 'https://boxford-crm.vercel.app'}/api/webhooks/sdr`,
            result_api_key: process.env.INTEGRATION_API_KEY,
          }),
        })
        decision = sdrPushResult({ keyPresent: true, httpStatus: sdrRes.status })
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err)
        console.warn('[push-to-sdr] SDR API call failed:', message)
        decision = sdrPushResult({ keyPresent: true, networkError: true })
      }
    }

    await sql`
      INSERT INTO activities (contact_id, type, description, date)
      VALUES (${contactId}, 'system', ${decision.activity}, CURRENT_DATE)`

    return NextResponse.json({
      success: decision.success,
      message: decision.success
        ? `${contact.name} pushed to SDR pipeline`
        : `${contact.name} was not pushed to the SDR pipeline`,
      note: decision.note,
      ...(decision.success ? {} : { error: decision.note }),
    }, { status: decision.status })
  } catch (error) {
    console.error('POST /api/contacts/push-to-sdr error:', error)
    return NextResponse.json({ error: 'Failed to push to SDR' }, { status: 500 })
  }
}
