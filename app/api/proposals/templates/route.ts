import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { sql } from '@/lib/db'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const category = request.nextUrl.searchParams.get('category')

  const rows = category
    ? await sql`SELECT * FROM proposal_templates WHERE is_active = true AND category = ${category} ORDER BY name`
    : await sql`SELECT * FROM proposal_templates WHERE is_active = true ORDER BY category, name`

  return NextResponse.json({ templates: rows })
}

export async function POST(request: NextRequest) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  try {
    const { name, slug, category, description, template_data } = await request.json()

    if (!name || !slug || !category) {
      return NextResponse.json({ error: 'name, slug, and category are required' }, { status: 400 })
    }

    const result = await sql`
      INSERT INTO proposal_templates (name, slug, category, description, template_data)
      VALUES (${name}, ${slug}, ${category}, ${description || null}, ${JSON.stringify(template_data || {})})
      RETURNING *`

    return NextResponse.json({ template: result[0] }, { status: 201 })
  } catch (error) {
    console.error('POST /api/proposals/templates error:', error)
    return NextResponse.json({ error: 'Failed to create template' }, { status: 500 })
  }
}
