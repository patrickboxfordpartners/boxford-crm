import { NextRequest, NextResponse } from "next/server"
import { auth } from "@clerk/nextjs/server"
import { sql } from "@/lib/db"

export const dynamic = "force-dynamic"

export async function GET(_req: NextRequest) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  const payments = await sql`
    SELECT id, stripe_id, stripe_customer_id, type, status, amount_cents, currency, description, stripe_created_at
    FROM stripe_payments
    WHERE contact_id IS NULL
    ORDER BY stripe_created_at DESC
    LIMIT 200
  `

  return NextResponse.json({ payments })
}

export async function POST(req: NextRequest) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  const { paymentId, contactId } = await req.json() as { paymentId: string; contactId: string }
  if (!paymentId || !contactId) {
    return NextResponse.json({ error: "paymentId and contactId required" }, { status: 400 })
  }

  await sql`UPDATE stripe_payments SET contact_id = ${contactId} WHERE id = ${paymentId}`

  return NextResponse.json({ success: true })
}
