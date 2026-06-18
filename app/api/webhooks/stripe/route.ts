import { NextRequest, NextResponse } from 'next/server'
import { sql } from '@/lib/db'
import Stripe from 'stripe'
import { SESv2Client, SendEmailCommand } from '@aws-sdk/client-sesv2'
import { generateConsultingContract } from '@/lib/contract-pdf'
import { sendContractForSigning } from '@/lib/documenso'

export const dynamic = 'force-dynamic'

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, {
  apiVersion: '2026-03-25.dahlia',
})

const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET!

const ses = new SESv2Client({
  region: process.env.AWS_REGION || 'us-east-1',
  credentials: {
    accessKeyId: process.env.AWS_ACCESS_KEY_ID!,
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY!,
  },
})

async function sendWelcomeEmail(
  contactName: string, contactEmail: string,
  companyName: string, tierName: string, amountPaid: string, proposalId: string,
  portalUrl: string | null
) {
  const firstName = contactName.split(' ')[0]

  await ses.send(new SendEmailCommand({
    FromEmailAddress: 'Patrick Mitchell <hello@boxfordpartners.com>',
    Destination: { ToAddresses: [contactEmail] },
    Content: {
      Simple: {
        Subject: { Data: `You're in — welcome to Boxford Partners, ${firstName}` },
        Body: {
          Html: {
            Data: `<!DOCTYPE html>
<html>
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#f9fafb;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;">
<table width="100%" cellpadding="0" cellspacing="0" style="padding:40px 20px;">
<tr><td align="center">
<table width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:12px;border:1px solid #e5e7eb;overflow:hidden;">
  <tr>
    <td style="background:#111827;padding:28px 36px;">
      <p style="margin:0;font-size:13px;font-weight:600;color:#9ca3af;letter-spacing:0.08em;text-transform:uppercase;">Boxford Partners</p>
      <p style="margin:4px 0 0;font-size:11px;color:#6b7280;">Technology Consulting &amp; Digital Transformation</p>
    </td>
  </tr>
  <tr>
    <td style="padding:36px;">
      <p style="margin:0 0 16px;font-size:16px;color:#111827;">Hi ${firstName},</p>
      <p style="margin:0 0 16px;font-size:15px;color:#374151;line-height:1.6;">
        Your deposit has been received and we're officially underway. Here's what to expect:
      </p>

      <table width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 24px;border:1px solid #e5e7eb;border-radius:8px;overflow:hidden;">
        <tr style="background:#f9fafb;"><td style="padding:12px 16px;border-bottom:1px solid #f3f4f6;">
          <span style="font-size:11px;font-weight:700;color:#6b7280;text-transform:uppercase;letter-spacing:0.08em;">Payment Confirmed</span>
        </td></tr>
        <tr><td style="padding:14px 16px;">
          <p style="margin:0;font-size:14px;color:#374151;"><strong>${amountPaid}</strong> deposit received for the <strong>${tierName}</strong> engagement</p>
          <p style="margin:4px 0 0;font-size:12px;color:#9ca3af;">For: ${companyName}</p>
        </td></tr>
      </table>

      <p style="margin:0 0 8px;font-size:14px;font-weight:600;color:#111827;">What happens next:</p>
      <table width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 28px;">
        ${[
          ['Within 24 hours', "I'll reach out to schedule a kickoff call and walk through the project plan."],
          ['Kickoff call', "We'll align on priorities, timelines, access requirements, and communication cadence."],
          ['Work begins', "You'll have full visibility into progress throughout the engagement."],
        ].map(([step, detail], i) => `
        <tr>
          <td style="padding:8px 0;vertical-align:top;">
            <table cellpadding="0" cellspacing="0"><tr>
              <td style="width:28px;vertical-align:top;padding-top:1px;">
                <div style="width:22px;height:22px;background:#111827;border-radius:50%;text-align:center;line-height:22px;font-size:11px;font-weight:700;color:#fff;">${i + 1}</div>
              </td>
              <td style="padding-left:10px;">
                <p style="margin:0;font-size:13px;font-weight:600;color:#111827;">${step}</p>
                <p style="margin:2px 0 0;font-size:13px;color:#6b7280;">${detail}</p>
              </td>
            </tr></table>
          </td>
        </tr>`).join('')}
      </table>

      ${portalUrl ? `
      <table cellpadding="0" cellspacing="0" style="margin:0 0 24px;">
        <tr><td style="background:#f0fdf4;border:1px solid #bbf7d0;border-radius:8px;padding:14px 18px;">
          <p style="margin:0 0 6px;font-size:13px;font-weight:600;color:#166534;">Your Client Portal</p>
          <p style="margin:0 0 10px;font-size:12px;color:#15803d;">Track progress, view updates, and stay in the loop throughout the engagement.</p>
          <a href="${portalUrl}" style="font-size:13px;font-weight:600;color:#16a34a;text-decoration:none;">Access Your Portal &rarr;</a>
        </td></tr>
      </table>` : ''}
      <p style="margin:0 0 4px;font-size:13px;color:#374151;">Any questions in the meantime — reply here or reach me directly:</p>
      <p style="margin:0;font-size:13px;color:#374151;"><a href="mailto:patrick@boxfordpartners.com" style="color:#2563eb;">patrick@boxfordpartners.com</a></p>
    </td>
  </tr>
  <tr>
    <td style="padding:20px 36px;border-top:1px solid #f3f4f6;">
      <p style="margin:0;font-size:12px;color:#9ca3af;">Patrick Mitchell &bull; Boxford Partners &bull; <a href="https://boxfordpartners.com" style="color:#9ca3af;">boxfordpartners.com</a></p>
    </td>
  </tr>
</table>
</td></tr>
</table>
</body>
</html>`,
          },
          Text: {
            Data: `Hi ${firstName},\n\nYour deposit has been received — we're officially underway.\n\nPayment: ${amountPaid} deposit for the ${tierName} engagement (${companyName})\n\nWhat happens next:\n1. Within 24 hours — I'll reach out to schedule a kickoff call.\n2. Kickoff call — We'll align on priorities, timelines, and access.\n3. Work begins — Full visibility throughout the engagement.\n\nAny questions: patrick@boxfordpartners.com\n\nPatrick Mitchell\nBoxford Partners`,
          },
        },
      },
    },
  }))
}

async function sendContract(
  proposalId: string,
  contactId: string | null,
  contactName: string,
  contactEmail: string,
  companyName: string,
  tierName: string,
  tierPrice: string,
  depositAmountCents: number,
): Promise<void> {
  // Fetch full proposal data for PDF generation
  const rows = await sql`SELECT proposal_data FROM proposals WHERE id = ${proposalId}`
  if (!rows.length) return

  const proposalData = typeof rows[0].proposal_data === 'string'
    ? JSON.parse(rows[0].proposal_data)
    : rows[0].proposal_data

  const { pdfBytes, pageCount } = await generateConsultingContract({
    companyName,
    contactName,
    contactEmail,
    proposalData,
    selectedTierName: tierName,
    selectedTierPrice: tierPrice,
    depositAmountCents,
    depositPaidAt: new Date(),
  })

  const { documentId } = await sendContractForSigning({
    pdfBytes,
    pageCount,
    title: `Boxford Partners — ${companyName} Consulting Agreement`,
    externalId: proposalId,
    clientName: contactName,
    clientEmail: contactEmail,
  })

  // Record in contracts table
  const created = await sql`
    INSERT INTO contracts (
      contact_id, proposal_id, documenso_document_id, title, status
    ) VALUES (
      ${contactId},
      ${proposalId},
      ${String(documentId)},
      ${`Boxford Partners — ${companyName} Consulting Agreement`},
      'sent'
    )
    RETURNING id`

  const contractId = created[0]?.id as string

  if (contactId && contractId) {
    await sql`
      INSERT INTO activities (contact_id, type, description)
      VALUES (${contactId}, 'system', ${`Contract sent for e-signature: ${companyName} — ${tierName}`})`
  }

  console.log(`[stripe-webhook] Contract sent — documentId=${documentId} contractId=${contractId}`)
}

export async function POST(request: NextRequest) {
  const body = await request.text()
  const sig = request.headers.get('stripe-signature')

  if (!sig) {
    return NextResponse.json({ error: 'Missing signature' }, { status: 400 })
  }

  let event: Stripe.Event

  try {
    event = stripe.webhooks.constructEvent(body, sig, webhookSecret)
  } catch (err) {
    console.error('Stripe webhook signature verification failed:', err)
    return NextResponse.json({ error: 'Invalid signature' }, { status: 400 })
  }

  if (event.type === 'customer.subscription.created') {
    const subscription = event.data.object as Stripe.Subscription
    const proposalId = subscription.metadata?.proposal_id
    if (proposalId) {
      await sql`
        UPDATE proposals SET
          stripe_subscription_id = ${subscription.id},
          retainer_started_at = NOW(),
          updated_at = NOW()
        WHERE id = ${proposalId}`
      console.log(`[stripe-webhook] Retainer started for proposal ${proposalId}: ${subscription.id}`)
    }
    return NextResponse.json({ received: true })
  }

  if (event.type === 'checkout.session.completed') {
    const session = event.data.object as Stripe.Checkout.Session

    const proposalId = session.metadata?.proposal_id
    if (!proposalId) return NextResponse.json({ received: true })

    const paymentType = session.metadata?.payment_type || 'deposit'
    const tierName = session.metadata?.tier_name || ''
    const tierPrice = session.metadata?.tier_price || ''
    const companyName = session.metadata?.company_name || ''
    const contactName = session.metadata?.contact_name || ''
    const amountPaid = session.amount_total ? `$${(session.amount_total / 100).toLocaleString()}` : ''
    const amountCents = session.amount_total || 0

    const rows = await sql`SELECT pipeline_item_id, contact_id, contact_email FROM proposals WHERE id = ${proposalId}`
    if (rows.length === 0) return NextResponse.json({ received: true })

    const { pipeline_item_id, contact_id, contact_email } = rows[0]

    if (paymentType === 'deposit') {
      await sql`
        UPDATE proposals SET
          status = 'accepted',
          deposit_amount_cents = ${amountCents},
          deposit_paid_at = NOW(),
          selected_tier_name = ${tierName},
          selected_tier_price = ${tierPrice},
          updated_at = NOW()
        WHERE id = ${proposalId}`

      if (pipeline_item_id) {
        await sql`
          UPDATE pipeline_items SET
            stage = 'negotiation',
            last_touch = NOW(),
            next_action = ${'Deposit received — begin onboarding'},
            updated_at = NOW()
          WHERE id = ${pipeline_item_id}`
      }

      if (contact_id) {
        await sql`
          INSERT INTO activities (contact_id, type, description, date)
          VALUES (${contact_id}, 'note', ${`Deposit received: ${amountPaid} for ${tierName} tier (${companyName})`}, NOW())`
        await sql`
          UPDATE contacts SET
            last_activity_at = NOW(),
            contact_type = 'client',
            next_action = ${'Onboard — deposit paid'}
          WHERE id = ${contact_id}`
      }

      // Welcome email + portal token
      if (contact_email && contact_id) {
        const portalResult = await sql`
          INSERT INTO portal_tokens (contact_id, label, expires_at)
          VALUES (${contact_id}, ${'Client Portal — ' + companyName}, NULL)
          RETURNING token`
        const portalToken = portalResult[0]?.token
        const portalUrl = portalToken ? `https://boxford-crm.vercel.app/portal/${portalToken}` : null
        sendWelcomeEmail(contactName, contact_email, companyName, tierName, amountPaid, proposalId, portalUrl)
          .catch(err => console.error('[stripe-webhook] welcome email failed:', err))
      } else if (contact_email) {
        sendWelcomeEmail(contactName, contact_email, companyName, tierName, amountPaid, proposalId, null)
          .catch(err => console.error('[stripe-webhook] welcome email failed:', err))
      }

      // Generate + send contract (fire-and-forget)
      if (contact_email) {
        sendContract(
          proposalId,
          contact_id as string | null,
          contactName,
          contact_email as string,
          companyName,
          tierName,
          tierPrice,
          amountCents,
        ).catch(err => console.error('[stripe-webhook] contract send failed:', err))
      }

      console.log(`[stripe-webhook] Deposit received for proposal ${proposalId}: ${amountPaid}`)

    } else if (paymentType === 'final') {
      await sql`UPDATE proposals SET updated_at = NOW() WHERE id = ${proposalId}`

      if (pipeline_item_id) {
        await sql`
          UPDATE pipeline_items SET
            stage = 'closed',
            last_touch = NOW(),
            next_action = ${'Project fully paid — deliver and close'},
            updated_at = NOW()
          WHERE id = ${pipeline_item_id}`
      }

      if (contact_id) {
        await sql`
          INSERT INTO activities (contact_id, type, description, date)
          VALUES (${contact_id}, 'note', ${`Final payment received: ${amountPaid} for ${tierName} (${companyName})`}, NOW())`
        await sql`
          UPDATE contacts SET
            last_activity_at = NOW(),
            next_action = ${'Project complete — deliver and close'}
          WHERE id = ${contact_id}`
      }

      console.log(`[stripe-webhook] Final payment received for proposal ${proposalId}: ${amountPaid}`)
    }
  }

  return NextResponse.json({ received: true })
}
