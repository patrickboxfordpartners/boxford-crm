import { inngest } from '@/lib/inngest'
import { sql } from '@/lib/db'
import { sendEmail } from '@/lib/email'

// 1. Cal.com booking created → create follow-up task
export const onBookingCreated = inngest.createFunction(
  { id: 'calcom-booking-follow-up', name: 'Cal.com: Queue follow-up task', triggers: [{ event: 'calcom/booking.created' }] },
  async ({ event }: { event: { data: { contactId: string; contactName: string; contactEmail: string; eventTitle: string; startTime: string | null } } }) => {
    const { contactId, contactName, eventTitle, startTime } = event.data

    const dueDate = startTime
      ? new Date(new Date(startTime).getTime() + 24 * 60 * 60 * 1000).toISOString().split('T')[0]
      : new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().split('T')[0]

    const description = `Follow up with ${contactName} after: ${eventTitle}`

    await sql`
      INSERT INTO tasks (description, due_date, priority, linked_contact_id, workspace)
      VALUES (${description}, ${dueDate}, 'high', ${contactId}, 'Consulting')
    `

    return { ok: true, task: description, dueDate }
  }
)

// 2. Contract completed → auto-draft invoice
export const onContractCompleted = inngest.createFunction(
  { id: 'contract-completed-draft-invoice', name: 'Contract: Draft invoice on completion', triggers: [{ event: 'contract/completed' }] },
  async ({ event }: { event: { data: { contractId: string; contactId: string; title: string; valueCents: number | null } } }) => {
    const { contractId, contactId, title, valueCents } = event.data

    if (!valueCents || valueCents <= 0) {
      return { ok: true, skipped: 'no value on contract' }
    }

    const contact = await sql`SELECT id, workspace FROM contacts WHERE id = ${contactId} LIMIT 1`
    if (contact.length === 0) return { ok: false, error: 'contact not found' }

    const workspace = (contact[0].workspace as string) || 'Consulting'

    const seq = await sql`SELECT nextval('invoice_number_seq') AS n`
    const invoiceNumber = `INV-${String(seq[0].n).padStart(4, '0')}`

    const lineItems = JSON.stringify([
      { description: title, quantity: 1, unit_price_cents: valueCents, total_cents: valueCents },
    ])

    await sql`
      INSERT INTO invoices (
        contact_id, workspace, invoice_number, title,
        subtotal_cents, tax_cents, total_cents,
        status, line_items, notes
      ) VALUES (
        ${contactId}, ${workspace}, ${invoiceNumber}, ${`Services: ${title}`},
        ${valueCents}, 0, ${valueCents},
        'draft', ${lineItems}, ${`Auto-drafted from contract ${contractId}`}
      )
    `

    await sql`
      INSERT INTO activities (contact_id, type, description)
      VALUES (${contactId}, 'system', ${`Invoice ${invoiceNumber} auto-drafted from completed contract: "${title}"`})
    `

    return { ok: true, invoiceNumber }
  }
)

// 3. Proposal accepted → advance pipeline to negotiation
export const onProposalAccepted = inngest.createFunction(
  { id: 'proposal-accepted-advance-pipeline', name: 'Proposal: Advance pipeline stage', triggers: [{ event: 'proposal/accepted' }] },
  async ({ event }: { event: { data: { proposalId: string; contactId: string; pipelineItemId: string | null; tierName: string | null; tierPrice: string | null } } }) => {
    const { proposalId, contactId, pipelineItemId, tierName, tierPrice } = event.data

    if (!pipelineItemId) {
      const proposal = await sql`SELECT company_name, brief FROM proposals WHERE id = ${proposalId} LIMIT 1`
      if (proposal.length === 0) return { ok: false, error: 'proposal not found' }

      const dealName = `${proposal[0].company_name}${tierName ? ` — ${tierName}` : ''}`
      const dealValue = tierPrice ? parseInt(tierPrice.replace(/\D/g, ''), 10) || null : null

      await sql`
        INSERT INTO pipeline_items (contact_id, stage, deal_name, deal_value, next_action)
        VALUES (${contactId}, 'negotiation', ${dealName}, ${dealValue}, 'Send contract')
      `
    } else {
      await sql`
        UPDATE pipeline_items
        SET stage = 'negotiation', next_action = 'Send contract', updated_at = NOW()
        WHERE id = ${pipelineItemId} AND stage NOT IN ('negotiation', 'closed')
      `
    }

    await sql`
      INSERT INTO activities (contact_id, type, description)
      VALUES (${contactId}, 'system', ${`Proposal accepted${tierName ? `: ${tierName}` : ''} — pipeline advanced to Negotiation`})
    `

    return { ok: true, stage: 'negotiation' }
  }
)

// 4. Invoice overdue → log activity + create follow-up task
export const onInvoiceOverdue = inngest.createFunction(
  { id: 'invoice-overdue-follow-up', name: 'Invoice: Flag overdue and queue follow-up', triggers: [{ event: 'invoice/overdue' }] },
  async ({ event }: { event: { data: { invoiceId: string; contactId: string; invoiceNumber: string; title: string; totalCents: number; dueDate: string } } }) => {
    const { invoiceId, contactId, invoiceNumber, title, totalCents, dueDate } = event.data

    await sql`
      UPDATE invoices SET status = 'overdue', updated_at = NOW()
      WHERE id = ${invoiceId} AND status = 'sent'
    `

    const amount = `$${(totalCents / 100).toLocaleString('en-US', { minimumFractionDigits: 2 })}`
    const desc = `Invoice ${invoiceNumber} overdue (${amount}) — due ${new Date(dueDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}: "${title}"`

    await sql`
      INSERT INTO activities (contact_id, type, description)
      VALUES (${contactId}, 'system', ${desc})
    `

    const today = new Date().toISOString().split('T')[0]
    await sql`
      INSERT INTO tasks (description, due_date, priority, linked_contact_id, workspace)
      VALUES (
        ${`Chase overdue invoice ${invoiceNumber}: "${title}" (${amount})`},
        ${today}, 'high', ${contactId}, 'Consulting'
      )
    `

    return { ok: true, invoiceId, status: 'overdue' }
  }
)

// 5. Scheduled: send pending proposal follow-up emails (runs every hour)
export const sendPendingFollowUps = inngest.createFunction(
  {
    id: 'proposal-follow-up-sender',
    name: 'Proposal: Send pending follow-up emails',
    triggers: [{ cron: '0 * * * *' }],
  },
  async () => {
    const now = new Date().toISOString()

    const due = await sql`
      SELECT id, proposal_id, contact_email, contact_name, company_name, step
      FROM sequences
      WHERE scheduled_at <= ${now}
        AND sent_at IS NULL
      LIMIT 50
    `

    if (due.length === 0) return { ok: true, sent: 0 }

    let sent = 0
    for (const row of due) {
      try {
        const subject =
          row.step === 1
            ? `Following up — ${row.company_name} proposal`
            : row.step === 2
            ? `Still thinking it over? — ${row.company_name}`
            : `Last follow-up — ${row.company_name}`

        const firstName = (row.contact_name as string).split(' ')[0]
        const proposalUrl = `https://boxford-crm.vercel.app/proposals/${row.proposal_id}`

        const htmlBody = `<!DOCTYPE html><html><body style="font-family:-apple-system,sans-serif;max-width:560px;margin:40px auto;padding:0 20px;color:#111;">
<p>Hi ${firstName},</p>
<p>I wanted to follow up on the proposal I sent over for ${row.company_name}. Have you had a chance to look it over?</p>
<p>If you have any questions about the scope, pricing, or timeline, I'm happy to jump on a call.</p>
<p><a href="${proposalUrl}" style="display:inline-block;padding:10px 20px;background:#111827;color:#fff;border-radius:8px;text-decoration:none;font-weight:600;">View Proposal</a></p>
<p style="margin-top:24px;color:#6b7280;font-size:13px;">Patrick Mitchell<br>Boxford Partners</p>
</body></html>`

        await sendEmail({
          to: row.contact_email as string,
          subject,
          htmlBody,
          tag: 'proposal-followup',
          trackOpens: true,
        })

        await sql`
          UPDATE sequences SET sent_at = NOW() WHERE id = ${row.id}
        `
        sent++
      } catch (err) {
        console.error(`[follow-up] Failed to send step ${row.step} to ${row.contact_email}:`, err)
      }
    }

    return { ok: true, sent }
  }
)
