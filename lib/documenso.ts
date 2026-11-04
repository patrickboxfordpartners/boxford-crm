/**
 * Documenso client for boxford-crm.
 * Uploads a dynamic PDF and sends it to both signers.
 * Uses boxford-documenso.fly.dev (same instance as stridetc).
 */

const BASE = (process.env.DOCUMENSO_URL ?? 'https://boxford-documenso.fly.dev').replace(/\/$/, '')
const API_KEY = process.env.DOCUMENSO_API_KEY ?? ''

export interface SendContractParams {
  pdfBytes: Uint8Array
  pageCount: number
  title: string
  externalId: string
  clientName: string
  clientEmail: string
}

export interface DocumensoResult {
  documentId: number
}

const HEADERS = () => ({
  Authorization: `Bearer ${API_KEY}`,
})

/**
 * Upload PDF, add two signers (client + Patrick), place signature fields, send.
 * Returns the Documenso document ID.
 */
export async function sendContractForSigning(params: SendContractParams): Promise<DocumensoResult> {
  const { pdfBytes, pageCount, title, externalId, clientName, clientEmail } = params

  // 1. Upload PDF
  const formData = new FormData()
  formData.append('file', new Blob([new Uint8Array(pdfBytes)], { type: 'application/pdf' }), `${externalId}.pdf`)
  formData.append('title', title)
  formData.append('externalId', externalId)

  const uploadRes = await fetch(`${BASE}/api/v1/documents`, {
    method: 'POST',
    headers: HEADERS(),
    body: formData,
  })

  if (!uploadRes.ok) {
    const err = await uploadRes.text().catch(() => uploadRes.statusText)
    throw new Error(`Documenso upload failed (${uploadRes.status}): ${err}`)
  }

  const uploaded = await uploadRes.json() as { id: number }
  const documentId = uploaded.id

  // 2. Add recipients
  const recipientsRes = await fetch(`${BASE}/api/v1/documents/${documentId}/recipients`, {
    method: 'POST',
    headers: { ...HEADERS(), 'Content-Type': 'application/json' },
    body: JSON.stringify([
      { name: clientName, email: clientEmail, role: 'SIGNER', signingOrder: 1 },
      { name: 'Patrick Mitchell', email: 'patrick@boxfordpartners.com', role: 'SIGNER', signingOrder: 2 },
    ]),
  })

  let clientRecipientId: number | null = null
  let patrickRecipientId: number | null = null

  if (recipientsRes.ok) {
    const recipients = await recipientsRes.json() as Array<{ id: number; email: string }>
    for (const r of recipients) {
      if (r.email === clientEmail) clientRecipientId = r.id
      if (r.email === 'patrick@boxfordpartners.com') patrickRecipientId = r.id
    }
  } else {
    console.warn('[documenso] Failed to add recipients, continuing without field placement')
  }

  // 3. Place signature fields on last page (signature blocks are there)
  if (clientRecipientId && patrickRecipientId) {
    const sigPage = pageCount // 1-indexed
    const fields = [
      // Client signature — left block, roughly x=10-48%, y=70-78% from top
      { recipientId: clientRecipientId, type: 'SIGNATURE', pageNumber: sigPage, pageX: 10, pageY: 70, pageWidth: 38, pageHeight: 8 },
      // Client date — left block right side
      { recipientId: clientRecipientId, type: 'DATE', pageNumber: sigPage, pageX: 52, pageY: 70, pageWidth: 14, pageHeight: 8 },
      // Patrick signature — right block
      { recipientId: patrickRecipientId, type: 'SIGNATURE', pageNumber: sigPage, pageX: 57, pageY: 70, pageWidth: 38, pageHeight: 8 },
      // Patrick date
      { recipientId: patrickRecipientId, type: 'DATE', pageNumber: sigPage, pageX: 91, pageY: 70, pageWidth: 14, pageHeight: 8 },
    ]

    const fieldsRes = await fetch(`${BASE}/api/v1/documents/${documentId}/fields`, {
      method: 'POST',
      headers: { ...HEADERS(), 'Content-Type': 'application/json' },
      body: JSON.stringify(fields),
    })

    if (!fieldsRes.ok) {
      console.warn('[documenso] Failed to place signature fields — signers will free-place')
    }
  }

  // 4. Send
  const sendRes = await fetch(`${BASE}/api/v1/documents/${documentId}/send`, {
    method: 'POST',
    headers: { ...HEADERS(), 'Content-Type': 'application/json' },
    body: JSON.stringify({ sendEmail: true }),
  })

  if (!sendRes.ok) {
    const err = await sendRes.text().catch(() => sendRes.statusText)
    throw new Error(`Documenso send failed (${sendRes.status}): ${err}`)
  }

  return { documentId }
}

