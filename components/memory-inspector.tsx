'use client'

import { useState, useEffect } from 'react'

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
}

export function MemoryInspector() {
  const [entries, setEntries] = useState<MemoryEntry[]>([])
  const [stats, setStats] = useState<any>(null)
  const [filter, setFilter] = useState<string>('all')
  const [search, setSearch] = useState<string>('')
  const [loading, setLoading] = useState(true)
  const [editingEntry, setEditingEntry] = useState<MemoryEntry | null>(null)

  useEffect(() => {
    fetchMemory()
  }, [filter, search])

  async function fetchMemory() {
    try {
      const params = new URLSearchParams()
      if (filter !== 'all') params.append('filter', filter)
      if (search) params.append('search', search)

      const response = await fetch(`/api/agents/memory?${params}`, {
        headers: {
          'x-api-key': process.env.NEXT_PUBLIC_INTEGRATION_API_KEY || '',
        },
      })

      if (response.ok) {
        const data = await response.json()
        setEntries(data.entries)
        setStats(data.stats)
      }
    } catch (error) {
      console.error('Failed to fetch memory:', error)
    } finally {
      setLoading(false)
    }
  }

  async function handleDelete(id: string) {
    if (!confirm('Delete this memory entry?')) return

    try {
      const response = await fetch(`/api/agents/memory?id=${id}`, {
        method: 'DELETE',
        headers: {
          'x-api-key': process.env.NEXT_PUBLIC_INTEGRATION_API_KEY || '',
        },
      })

      if (response.ok) {
        fetchMemory()
      }
    } catch (error) {
      console.error('Failed to delete entry:', error)
    }
  }

  async function handleUpdate(entry: MemoryEntry) {
    try {
      const response = await fetch('/api/agents/memory', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': process.env.NEXT_PUBLIC_INTEGRATION_API_KEY || '',
        },
        body: JSON.stringify({
          id: entry.id,
          value: entry.value,
          tags: entry.tags,
        }),
      })

      if (response.ok) {
        setEditingEntry(null)
        fetchMemory()
      }
    } catch (error) {
      console.error('Failed to update entry:', error)
    }
  }

  if (loading) {
    return <div className="p-8 text-center text-gray-500">Loading memory...</div>
  }

  return (
    <div className="space-y-6 p-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Memory Inspector</h1>
          <p className="text-sm text-gray-500">
            View and manage Memory-Arbiter state
          </p>
        </div>
        {stats && (
          <div className="rounded-lg border border-gray-200 bg-gray-50 p-4">
            <div className="text-sm font-medium text-gray-600">Total Entries</div>
            <div className="text-2xl font-bold text-gray-900">{stats.total_entries}</div>
          </div>
        )}
      </div>

      {/* Stats */}
      {stats && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
          <StatCard label="Facts" value={stats.by_type.facts} color="blue" />
          <StatCard label="Patterns" value={stats.by_type.patterns} color="green" />
          <StatCard label="Preferences" value={stats.by_type.preferences} color="purple" />
          <StatCard label="Config" value={stats.by_type.config} color="gray" />
        </div>
      )}

      {/* Filters */}
      <div className="flex items-center gap-4">
        <div className="flex gap-2">
          {['all', 'facts', 'patterns', 'preferences'].map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={`rounded-lg px-4 py-2 text-sm font-medium ${
                filter === f
                  ? 'bg-blue-100 text-blue-700'
                  : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
              }`}
            >
              {f.charAt(0).toUpperCase() + f.slice(1)}
            </button>
          ))}
        </div>
        <input
          type="text"
          placeholder="Search memory..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="flex-1 rounded-lg border border-gray-300 px-4 py-2 text-sm focus:border-blue-500 focus:outline-none"
        />
      </div>

      {/* Memory Entries */}
      {entries.length === 0 ? (
        <div className="rounded-lg border border-gray-200 bg-gray-50 p-8 text-center text-gray-500">
          No memory entries found
        </div>
      ) : (
        <div className="space-y-3">
          {entries.map((entry) => (
            <MemoryEntryCard
              key={entry.id}
              entry={entry}
              isEditing={editingEntry?.id === entry.id}
              onEdit={() => setEditingEntry(entry)}
              onSave={() => handleUpdate(editingEntry!)}
              onCancel={() => setEditingEntry(null)}
              onDelete={() => handleDelete(entry.id)}
              onChange={(updates) => setEditingEntry({ ...editingEntry!, ...updates })}
            />
          ))}
        </div>
      )}

      {editingEntry && (
        <EditModal
          entry={editingEntry}
          onSave={() => handleUpdate(editingEntry)}
          onCancel={() => setEditingEntry(null)}
          onChange={(updates) => setEditingEntry({ ...editingEntry, ...updates })}
        />
      )}
    </div>
  )
}

function StatCard({ label, value, color }: { label: string; value: number; color: string }) {
  const colors = {
    blue: 'bg-blue-50 text-blue-700 border-blue-200',
    green: 'bg-green-50 text-green-700 border-green-200',
    purple: 'bg-purple-50 text-purple-700 border-purple-200',
    gray: 'bg-gray-50 text-gray-700 border-gray-200',
  }

  return (
    <div className={`rounded-lg border p-4 ${colors[color as keyof typeof colors]}`}>
      <div className="text-sm font-medium opacity-75">{label}</div>
      <div className="mt-1 text-2xl font-bold">{value}</div>
    </div>
  )
}

function MemoryEntryCard({
  entry,
  isEditing,
  onEdit,
  onSave,
  onCancel,
  onDelete,
  onChange,
}: {
  entry: MemoryEntry
  isEditing: boolean
  onEdit: () => void
  onSave: () => void
  onCancel: () => void
  onDelete: () => void
  onChange: (updates: Partial<MemoryEntry>) => void
}) {
  const typeColors = {
    fact: 'bg-blue-100 text-blue-800',
    pattern: 'bg-green-100 text-green-800',
    preference: 'bg-purple-100 text-purple-800',
    config: 'bg-gray-100 text-gray-800',
  }

  return (
    <div className="rounded-lg border border-gray-200 bg-white p-4">
      <div className="flex items-start justify-between">
        <div className="flex-1">
          <div className="flex items-center gap-2">
            <span className="font-mono text-sm font-medium text-gray-900">{entry.key}</span>
            <span className={`rounded px-2 py-0.5 text-xs font-medium ${typeColors[entry.type]}`}>
              {entry.type}
            </span>
          </div>
          <div className="mt-2 rounded bg-gray-50 p-2 font-mono text-sm text-gray-700">
            {typeof entry.value === 'object'
              ? JSON.stringify(entry.value, null, 2)
              : String(entry.value)}
          </div>
          <div className="mt-2 flex items-center gap-4 text-xs text-gray-500">
            <span>Source: {entry.source}</span>
            <span>Accessed: {entry.access_count}x</span>
            <span>Last: {new Date(entry.last_accessed).toLocaleString()}</span>
          </div>
          {entry.tags.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1">
              {entry.tags.map((tag) => (
                <span key={tag} className="rounded bg-blue-50 px-2 py-0.5 text-xs text-blue-700">
                  {tag}
                </span>
              ))}
            </div>
          )}
        </div>
        <div className="flex gap-2">
          <button
            onClick={onEdit}
            className="rounded p-2 text-gray-400 hover:bg-gray-100 hover:text-gray-600"
          >
            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"
              />
            </svg>
          </button>
          <button
            onClick={onDelete}
            className="rounded p-2 text-gray-400 hover:bg-red-100 hover:text-red-600"
          >
            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
              />
            </svg>
          </button>
        </div>
      </div>
    </div>
  )
}

function EditModal({
  entry,
  onSave,
  onCancel,
  onChange,
}: {
  entry: MemoryEntry
  onSave: () => void
  onCancel: () => void
  onChange: (updates: Partial<MemoryEntry>) => void
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50">
      <div className="w-full max-w-2xl rounded-lg bg-white p-6">
        <h2 className="mb-4 text-lg font-semibold">Edit Memory Entry</h2>
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700">Key</label>
            <input
              type="text"
              value={entry.key}
              disabled
              className="mt-1 w-full rounded border border-gray-300 bg-gray-50 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700">Value</label>
            <textarea
              value={typeof entry.value === 'object' ? JSON.stringify(entry.value, null, 2) : String(entry.value)}
              onChange={(e) => {
                try {
                  const parsed = JSON.parse(e.target.value)
                  onChange({ value: parsed })
                } catch {
                  onChange({ value: e.target.value })
                }
              }}
              className="mt-1 w-full rounded border border-gray-300 px-3 py-2 font-mono text-sm"
              rows={6}
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700">Tags (comma-separated)</label>
            <input
              type="text"
              value={entry.tags.join(', ')}
              onChange={(e) => onChange({ tags: e.target.value.split(',').map(t => t.trim()).filter(Boolean) })}
              className="mt-1 w-full rounded border border-gray-300 px-3 py-2 text-sm"
            />
          </div>
        </div>
        <div className="mt-6 flex justify-end gap-3">
          <button
            onClick={onCancel}
            className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
          >
            Cancel
          </button>
          <button
            onClick={onSave}
            className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
          >
            Save Changes
          </button>
        </div>
      </div>
    </div>
  )
}
