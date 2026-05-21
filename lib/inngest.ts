import { Inngest } from 'inngest'

export const inngest = new Inngest({ id: 'boxford-crm' })

// Typed event definitions
export type Events = {
  'calcom/booking.created': {
    data: {
      contactId: string
      contactName: string
      contactEmail: string
      eventTitle: string
      startTime: string | null
    }
  }
  'contract/completed': {
    data: {
      contractId: string
      contactId: string
      title: string
      valueCents: number | null
    }
  }
  'proposal/accepted': {
    data: {
      proposalId: string
      contactId: string
      pipelineItemId: string | null
      tierName: string | null
      tierPrice: string | null
    }
  }
  'invoice/overdue': {
    data: {
      invoiceId: string
      contactId: string
      invoiceNumber: string
      title: string
      totalCents: number
      dueDate: string
    }
  }
}
