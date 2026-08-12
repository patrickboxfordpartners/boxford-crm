"use client"

import { useState } from "react"
import { Plus, X } from "lucide-react"

export interface SavedView {
  id: string
  name: string
  filters: {
    type?: string
    workspace?: string
    status?: string
  }
}

export function SavedViewsRow({
  views,
  activeViewId,
  onSelect,
  onDelete,
  onSave,
  currentFilters,
}: {
  views: SavedView[]
  activeViewId: string | null
  onSelect: (v: SavedView) => void
  onDelete: (id: string) => void
  onSave: (name: string) => Promise<void>
  currentFilters: { type: string; workspace: string; status: string }
}) {
  const [showSavePopover, setShowSavePopover] = useState(false)
  const [viewName, setViewName] = useState('')
  const [saving, setSaving] = useState(false)

  const save = async () => {
    if (!viewName.trim()) return
    setSaving(true)
    await onSave(viewName.trim())
    setViewName('')
    setShowSavePopover(false)
    setSaving(false)
  }

  return (
    <div className="flex items-center gap-2 flex-wrap">
      {/* All Contacts — always the default */}
      <button
        onClick={() => onSelect({ id: '__all__', name: 'All Contacts', filters: {} })}
        className={`px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wider rounded-lg transition-all ${
          activeViewId === null || activeViewId === '__all__'
            ? 'bg-primary/10 text-primary ring-1 ring-primary/30'
            : 'bg-secondary/80 text-muted-foreground hover:text-foreground hover:bg-secondary border border-border/50'
        }`}
      >
        All Contacts
      </button>

      {views.slice(0, 5).map(v => (
        <div key={v.id} className="relative group flex items-center">
          <button
            onClick={() => onSelect(v)}
            className={`pl-3 pr-7 py-1.5 text-[10px] font-semibold uppercase tracking-wider rounded-lg transition-all ${
              activeViewId === v.id
                ? 'bg-primary/10 text-primary ring-1 ring-primary/30'
                : 'bg-secondary/80 text-muted-foreground hover:text-foreground hover:bg-secondary border border-border/50'
            }`}
          >
            {v.name}
          </button>
          <button
            onClick={e => { e.stopPropagation(); onDelete(v.id) }}
            className="absolute right-1.5 top-1/2 -translate-y-1/2 opacity-0 group-hover:opacity-100 transition-opacity p-0.5 rounded text-muted-foreground hover:text-red-400"
          >
            <X className="h-2.5 w-2.5" />
          </button>
        </div>
      ))}

      {/* Save current view button */}
      <div className="relative">
        <button
          onClick={() => setShowSavePopover(v => !v)}
          className="p-1.5 rounded-lg bg-secondary/80 border border-border/50 text-muted-foreground hover:text-foreground hover:bg-secondary transition-all"
          title="Save current view"
        >
          <Plus className="h-3.5 w-3.5" />
        </button>
        {showSavePopover && (
          <>
            <div className="fixed inset-0 z-40" onClick={() => setShowSavePopover(false)} />
            <div className="absolute left-0 top-full mt-1 w-52 rounded-xl border border-border bg-popover/95 backdrop-blur-sm shadow-xl z-50 p-3 space-y-2">
              <p className="text-xs font-semibold text-foreground">Save current filters</p>
              <p className="text-[10px] text-muted-foreground">
                Type: {currentFilters.type}, Status: {currentFilters.status}, Workspace: {currentFilters.workspace}
              </p>
              <input
                autoFocus
                value={viewName}
                onChange={e => setViewName(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && save()}
                placeholder="View name..."
                className="w-full px-2.5 py-1.5 text-xs rounded-lg bg-background border border-border text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary"
              />
              <button
                onClick={save}
                disabled={!viewName.trim() || saving}
                className="w-full px-3 py-1.5 text-xs font-medium rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
              >
                {saving ? 'Saving...' : 'Save View'}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
