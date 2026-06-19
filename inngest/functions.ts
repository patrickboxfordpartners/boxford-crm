import { inngest } from '@/lib/inngest'
import { sql } from '@/lib/db'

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

