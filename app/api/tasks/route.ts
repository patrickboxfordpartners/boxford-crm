import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { sql } from '@/lib/db'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { searchParams } = new URL(request.url)
  const workspace = searchParams.get('workspace')
  const completed = searchParams.get('completed')
  const pipelineItemId = searchParams.get('pipeline_item_id')

  try {
    const tasks = await sql`
      SELECT t.*, c.name AS linked_contact_name
      FROM tasks t
      LEFT JOIN contacts c ON c.id = t.linked_contact_id
      WHERE (${workspace}::text IS NULL OR t.workspace = ${workspace})
        AND (${completed}::text IS NULL OR t.completed = ${completed === 'true'})
        AND (${pipelineItemId}::text IS NULL OR t.pipeline_item_id = ${pipelineItemId}::uuid)
      ORDER BY t.completed ASC, t.due_date ASC
    `
    return NextResponse.json({ tasks })
  } catch (error) {
    console.error('GET /api/tasks error:', error)
    return NextResponse.json({ error: 'Failed to fetch tasks' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  try {
    const { description, due_date, workspace, linked_contact_id, priority, assigned_to, start_date, pipeline_item_id } = await request.json()
    if (!description || !due_date) {
      return NextResponse.json({ error: 'description and due_date required' }, { status: 400 })
    }
    const result = await sql`
      INSERT INTO tasks (description, due_date, workspace, linked_contact_id, priority, assigned_to, start_date, pipeline_item_id)
      VALUES (
        ${description},
        ${due_date},
        ${workspace || null},
        ${linked_contact_id || null},
        ${priority || 'medium'},
        ${assigned_to || null},
        ${start_date || null},
        ${pipeline_item_id || null}
      )
      RETURNING *`
    return NextResponse.json({ task: result[0] })
  } catch (error) {
    console.error('POST /api/tasks error:', error)
    return NextResponse.json({ error: 'Failed to create task' }, { status: 500 })
  }
}

export async function PATCH(request: NextRequest) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const id = new URL(request.url).searchParams.get('id')
  if (!id) return NextResponse.json({ error: 'id required' }, { status: 400 })

  try {
    const body = await request.json()
    const result = await sql`
      UPDATE tasks SET
        description       = COALESCE(${body.description ?? null}, description),
        due_date          = COALESCE(${body.due_date ?? null}, due_date),
        completed         = COALESCE(${body.completed ?? null}, completed),
        workspace         = COALESCE(${body.workspace ?? null}, workspace),
        linked_contact_id = COALESCE(${body.linked_contact_id ?? null}, linked_contact_id),
        priority          = COALESCE(${body.priority ?? null}, priority),
        assigned_to       = COALESCE(${body.assigned_to ?? null}, assigned_to),
        start_date        = COALESCE(${body.start_date ?? null}, start_date),
        pipeline_item_id  = COALESCE(${body.pipeline_item_id ?? null}, pipeline_item_id),
        updated_at        = NOW()
      WHERE id = ${id}
      RETURNING *`
    if (!result.length) return NextResponse.json({ error: 'Not found' }, { status: 404 })
    return NextResponse.json({ task: result[0] })
  } catch (error) {
    console.error('PATCH /api/tasks error:', error)
    return NextResponse.json({ error: 'Failed to update task' }, { status: 500 })
  }
}

export async function DELETE(request: NextRequest) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const id = new URL(request.url).searchParams.get('id')
  if (!id) return NextResponse.json({ error: 'id required' }, { status: 400 })

  try {
    await sql`DELETE FROM tasks WHERE id = ${id}`
    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('DELETE /api/tasks error:', error)
    return NextResponse.json({ error: 'Failed to delete task' }, { status: 500 })
  }
}
