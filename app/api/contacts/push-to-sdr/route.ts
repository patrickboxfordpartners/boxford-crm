import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { sql } from '@/lib/db'

export const dynamic = 'force-dynamic'

// Pushes a CRM contact into the aggressive-sdr pipeline.
// The aggressive-sdr app must have BOXFORD_CRM_WEBHOOK_URL configured pointing
// back to /api/webhooks/sdr for the results to flow back in.

const SDR_API_URL = process.env.AGGRESSIVE_SDR_API_URL || 'https://aggressive-sdr.vercel.app'
const SDR_API_KEY = process.env.AGGRESSIVE_SDR_API_KEY || process.env.INTEGRATION_API_KEY

export async function POST(request: NextRequest) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  try {
    const { contactId } = await request.json()
    if (!contactId) return NextResponse.json({ error: 'contactId required' }, { status: 400 })

    const contacts = await sql`SELECT * FROM contacts WHERE id = ${contactId}`
    if (contacts.length === 0) return NextResponse.json({ error: 'Contact not found' }, { status: 404 })

    const contact = contacts[0]

    // Log the push as activity
    await sql`
      INSERT INTO activities (contact_id, type, description, date)
      VALUES (${contactId}, 'system', 'Contact pushed to aggressive-sdr qualification pipeline', CURRENT_DATE)`

    // Push to SDR pipeline (fire-and-forget if SDR_API_URL is configured)
    if (SDR_API_URL && SDR_API_KEY) {
      fetch(`${SDR_API_URL}/api/leads`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': SDR_API_KEY,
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
      }).catch(err => console.warn('[push-to-sdr] SDR API call failed (non-blocking):', err.message))
    }

    return NextResponse.json({
      success: true,
      message: `${contact.name} pushed to SDR pipeline`,
      note: SDR_API_URL ? 'SDR pipeline notified' : 'SDR_API_URL not configured — activity logged only',
    })
  } catch (error) {
    console.error('POST /api/contacts/push-to-sdr error:', error)
    return NextResponse.json({ error: 'Failed to push to SDR' }, { status: 500 })
  }
}
