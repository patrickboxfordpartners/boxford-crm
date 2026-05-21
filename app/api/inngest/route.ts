import { serve } from 'inngest/next'
import { inngest } from '@/lib/inngest'
import {
  onBookingCreated,
  onContractCompleted,
  onProposalAccepted,
  onInvoiceOverdue,
} from '@/inngest/functions'

export const { GET, POST, PUT } = serve({
  client: inngest,
  functions: [
    onBookingCreated,
    onContractCompleted,
    onProposalAccepted,
    onInvoiceOverdue,
  ],
})
