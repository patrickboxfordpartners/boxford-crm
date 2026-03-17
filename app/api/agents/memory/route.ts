import { NextRequest, NextResponse } from 'next/server'

/**
 * Memory Inspector API
 *
 * Provides access to Memory-Arbiter state and operations
 */

interface MemoryEntry {
  id: string
  key: string
  value: any
  type: 'fact' | 'pattern' | 'preference' | 'config'
  source: string
  created_at: number
  updated_at: number
  access_count: number
  last_accessed: number
  tags: string[]
  related_items: string[]
}

// In-memory storage (would be file system or database in production)
const memoryStore = new Map<string, MemoryEntry>()

// Seed with sample memory
seedSampleMemory()

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url)
  const filter = searchParams.get('filter') // 'all', 'facts', 'patterns', 'preferences'
  const search = searchParams.get('search')

  // Check API key
  const apiKey = request.headers.get('x-api-key')
  if (apiKey !== process.env.INTEGRATION_API_KEY) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    let entries = Array.from(memoryStore.values())

    // Apply filter
    if (filter && filter !== 'all') {
      const typeMap: Record<string, string> = {
        facts: 'fact',
        patterns: 'pattern',
        preferences: 'preference',
      }
      entries = entries.filter(e => e.type === typeMap[filter])
    }

    // Apply search
    if (search) {
      const searchLower = search.toLowerCase()
      entries = entries.filter(
        e =>
          e.key.toLowerCase().includes(searchLower) ||
          JSON.stringify(e.value).toLowerCase().includes(searchLower) ||
          e.tags.some(t => t.toLowerCase().includes(searchLower))
      )
    }

    // Sort by last accessed (most recent first)
    entries.sort((a, b) => b.last_accessed - a.last_accessed)

    return NextResponse.json({
      entries,
      total: entries.length,
      stats: {
        total_entries: memoryStore.size,
        by_type: {
          facts: Array.from(memoryStore.values()).filter(e => e.type === 'fact').length,
          patterns: Array.from(memoryStore.values()).filter(e => e.type === 'pattern').length,
          preferences: Array.from(memoryStore.values()).filter(e => e.type === 'preference').length,
          config: Array.from(memoryStore.values()).filter(e => e.type === 'config').length,
        },
      },
    })
  } catch (error) {
    return NextResponse.json(
      { error: 'Failed to fetch memory', details: error instanceof Error ? error.message : 'Unknown' },
      { status: 500 }
    )
  }
}

export async function POST(request: NextRequest) {
  // Check API key
  const apiKey = request.headers.get('x-api-key')
  if (apiKey !== process.env.INTEGRATION_API_KEY) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const body = await request.json()
    const { key, value, type, tags, source } = body

    if (!key || !value || !type) {
      return NextResponse.json(
        { error: 'Missing required fields: key, value, type' },
        { status: 400 }
      )
    }

    const entry: MemoryEntry = {
      id: generateId(),
      key,
      value,
      type,
      source: source || 'manual',
      created_at: Date.now(),
      updated_at: Date.now(),
      access_count: 0,
      last_accessed: Date.now(),
      tags: tags || [],
      related_items: [],
    }

    memoryStore.set(entry.id, entry)

    return NextResponse.json({
      success: true,
      entry_id: entry.id,
      message: 'Memory entry created',
    })
  } catch (error) {
    return NextResponse.json(
      { error: 'Failed to create memory entry', details: error instanceof Error ? error.message : 'Unknown' },
      { status: 500 }
    )
  }
}

export async function PATCH(request: NextRequest) {
  // Check API key
  const apiKey = request.headers.get('x-api-key')
  if (apiKey !== process.env.INTEGRATION_API_KEY) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const body = await request.json()
    const { id, value, tags } = body

    if (!id) {
      return NextResponse.json({ error: 'Missing required field: id' }, { status: 400 })
    }

    const entry = memoryStore.get(id)
    if (!entry) {
      return NextResponse.json({ error: 'Memory entry not found' }, { status: 404 })
    }

    if (value !== undefined) entry.value = value
    if (tags !== undefined) entry.tags = tags
    entry.updated_at = Date.now()

    memoryStore.set(id, entry)

    return NextResponse.json({
      success: true,
      entry_id: id,
      message: 'Memory entry updated',
    })
  } catch (error) {
    return NextResponse.json(
      { error: 'Failed to update memory entry', details: error instanceof Error ? error.message : 'Unknown' },
      { status: 500 }
    )
  }
}

export async function DELETE(request: NextRequest) {
  const { searchParams } = new URL(request.url)
  const id = searchParams.get('id')

  // Check API key
  const apiKey = request.headers.get('x-api-key')
  if (apiKey !== process.env.INTEGRATION_API_KEY) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  if (!id) {
    return NextResponse.json({ error: 'Missing required parameter: id' }, { status: 400 })
  }

  const deleted = memoryStore.delete(id)

  if (!deleted) {
    return NextResponse.json({ error: 'Memory entry not found' }, { status: 404 })
  }

  return NextResponse.json({
    success: true,
    message: 'Memory entry deleted',
  })
}

function generateId(): string {
  return `mem-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`
}

function seedSampleMemory() {
  const now = Date.now()

  const sampleEntries: MemoryEntry[] = [
    {
      id: generateId(),
      key: 'anne.client.markets',
      value: ['Portsmouth', 'Rye', 'New Castle', 'Exeter', 'Bedford', 'Lakes Region'],
      type: 'fact',
      source: 'MEMORY.md',
      created_at: now - 86400000 * 30, // 30 days ago
      updated_at: now - 86400000 * 7, // 7 days ago
      access_count: 45,
      last_accessed: now - 3600000, // 1 hour ago
      tags: ['anne_metthe', 'markets', 'geography'],
      related_items: [],
    },
    {
      id: generateId(),
      key: 'anne.client.contact',
      value: { phone: '(603) 929-3329', email: 'anne@annemetthe.com' },
      type: 'fact',
      source: 'MEMORY.md',
      created_at: now - 86400000 * 30,
      updated_at: now - 86400000 * 30,
      access_count: 120,
      last_accessed: now - 1800000, // 30 min ago
      tags: ['anne_metthe', 'contact'],
      related_items: [],
    },
    {
      id: generateId(),
      key: 'anne.voice.style',
      value: 'Professional, confident, warm but not casual. Understated expert.',
      type: 'preference',
      source: 'Context-Hydrator',
      created_at: now - 86400000 * 14, // 14 days ago
      updated_at: now - 86400000 * 14,
      access_count: 28,
      last_accessed: now - 7200000, // 2 hours ago
      tags: ['anne_metthe', 'voice', 'brand'],
      related_items: [],
    },
    {
      id: generateId(),
      key: 'pattern.review.response_sla',
      value: 'same_day_preferred',
      type: 'pattern',
      source: 'Scenario-Forecaster',
      created_at: now - 86400000 * 7, // 7 days ago
      updated_at: now - 86400000 * 7,
      access_count: 12,
      last_accessed: now - 14400000, // 4 hours ago
      tags: ['reviews', 'sla', 'response_time'],
      related_items: [],
    },
    {
      id: generateId(),
      key: 'pattern.close.typical_timeline',
      value: '3-4 weeks in competitive markets',
      type: 'pattern',
      source: 'Memory-Arbiter',
      created_at: now - 86400000 * 1, // 1 day ago
      updated_at: now - 86400000 * 1,
      access_count: 5,
      last_accessed: now - 21600000, // 6 hours ago
      tags: ['closing', 'timeline', 'competitive_market'],
      related_items: [],
    },
    {
      id: generateId(),
      key: 'config.clerk.environment',
      value: 'test',
      type: 'config',
      source: 'system',
      created_at: now - 86400000 * 45,
      updated_at: now - 86400000 * 45,
      access_count: 2,
      last_accessed: now - 86400000 * 7,
      tags: ['clerk', 'environment', 'todo'],
      related_items: [],
    },
  ]

  sampleEntries.forEach(entry => {
    memoryStore.set(entry.id, entry)
  })
}
