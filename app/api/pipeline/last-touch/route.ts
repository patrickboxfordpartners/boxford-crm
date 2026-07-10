import { NextRequest, NextResponse } from "next/server"
import { auth } from "@clerk/nextjs/server"
import { sql } from "@/lib/db"

export const dynamic = "force-dynamic"

export async function POST(req: NextRequest) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  const { contactIds } = await req.json() as { contactIds: string[] }
  if (!Array.isArray(contactIds) || contactIds.length === 0) {
    return NextResponse.json({ map: {} })
  }
  if (contactIds.length > 500) {
    return NextResponse.json({ error: "Too many contact IDs" }, { status: 400 })
  }

  const rows = await sql`
    SELECT contact_id, MAX(created_at)::text AS last_contact_at
    FROM activities
    WHERE contact_id = ANY(${contactIds})
    GROUP BY contact_id
  ` as Array<{ contact_id: string; last_contact_at: string }>

  const map: Record<string, string> = {}
  rows.forEach(r => { map[r.contact_id] = r.last_contact_at })

  return NextResponse.json({ map })
}
