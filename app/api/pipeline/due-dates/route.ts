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
    SELECT id::text AS contact_id, next_action_date::text AS next_action_date
    FROM contacts
    WHERE id = ANY(${contactIds})
      AND next_action_date IS NOT NULL
  ` as Array<{ contact_id: string; next_action_date: string }>

  const map: Record<string, string> = {}
  rows.forEach(r => {
    map[r.contact_id] = String(r.next_action_date).split("T")[0]
  })

  return NextResponse.json({ map })
}
