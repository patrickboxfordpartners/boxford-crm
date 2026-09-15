import { auth } from "@clerk/nextjs/server"
import { NextRequest, NextResponse } from "next/server"
import { sql } from "@/lib/db"

export async function GET(req: NextRequest) {
  try {
    const { userId } = await auth()
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const { searchParams } = new URL(req.url)
    const workspace = searchParams.get("workspace")

    // Fetch contacts with coordinates
    const contactsQuery = workspace
      ? sql`
          SELECT
            c.id, c.name, c.company, c.workspace, c.latitude, c.longitude, c.last_activity_at,
            pi.stage as pipeline_stage
          FROM contacts c
          LEFT JOIN pipeline_items pi ON pi.contact_id = c.id
          WHERE c.latitude IS NOT NULL
            AND c.longitude IS NOT NULL
            AND c.workspace = ${workspace}
          ORDER BY c.last_activity_at DESC NULLS LAST
        `
      : sql`
          SELECT
            c.id, c.name, c.company, c.workspace, c.latitude, c.longitude, c.last_activity_at,
            pi.stage as pipeline_stage
          FROM contacts c
          LEFT JOIN pipeline_items pi ON pi.contact_id = c.id
          WHERE c.latitude IS NOT NULL AND c.longitude IS NOT NULL
          ORDER BY c.last_activity_at DESC NULLS LAST
        `

    const contacts = await contactsQuery

    // Fetch prospects with coordinates
    const prospectsQuery = workspace
      ? sql`
          SELECT
            id, company_name as name, company_name as company, 'Prospecting' as workspace,
            latitude, longitude, last_audit_at as last_activity_at, status as pipeline_stage
          FROM prospect_watchlist
          WHERE latitude IS NOT NULL
            AND longitude IS NOT NULL
            AND status = 'active'
        `
      : sql`
          SELECT
            id, company_name as name, company_name as company, 'Prospecting' as workspace,
            latitude, longitude, last_audit_at as last_activity_at, status as pipeline_stage
          FROM prospect_watchlist
          WHERE latitude IS NOT NULL AND longitude IS NOT NULL AND status = 'active'
        `

    const prospects = await prospectsQuery

    return NextResponse.json({
      contacts,
      prospects,
    })
  } catch (error) {
    console.error("Map data error:", error)
    return NextResponse.json({ error: "Failed to fetch map data" }, { status: 500 })
  }
}
