import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { sql } from '@/lib/db'

export const dynamic = 'force-dynamic'

interface Props {
  params: Promise<{ id: string }>
}

export async function GET(request: NextRequest, { params }: Props) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { id } = await params
  const rows = await sql`SELECT * FROM proposal_templates WHERE id = ${id}`
  if (rows.length === 0) return NextResponse.json({ error: 'Template not found' }, { status: 404 })

  return NextResponse.json({ template: rows[0] })
}

export async function PATCH(request: NextRequest, { params }: Props) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { id } = await params
  const body = await request.json()
  const { name, description, template_data, is_active } = body

  const updates: string[] = []
  const values: unknown[] = []

  if (name !== undefined) { updates.push('name'); values.push(name) }
  if (description !== undefined) { updates.push('description'); values.push(description) }
  if (template_data !== undefined) { updates.push('template_data'); values.push(JSON.stringify(template_data)) }
  if (is_active !== undefined) { updates.push('is_active'); values.push(is_active) }

  if (updates.length === 0) {
    return NextResponse.json({ error: 'No fields to update' }, { status: 400 })
  }

  const result = await sql`
    UPDATE proposal_templates
    SET name = COALESCE(${name ?? null}, name),
        description = COALESCE(${description ?? null}, description),
        template_data = COALESCE(${template_data ? JSON.stringify(template_data) : null}::jsonb, template_data),
        is_active = COALESCE(${is_active ?? null}, is_active),
        updated_at = NOW()
    WHERE id = ${id}
    RETURNING *`

  if (result.length === 0) return NextResponse.json({ error: 'Template not found' }, { status: 404 })
  return NextResponse.json({ template: result[0] })
}

export async function DELETE(request: NextRequest, { params }: Props) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { id } = await params
  await sql`UPDATE proposal_templates SET is_active = false, updated_at = NOW() WHERE id = ${id}`
  return NextResponse.json({ success: true })
}
