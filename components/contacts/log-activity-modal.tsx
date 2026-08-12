"use client"

import { useState } from "react"
import { useCRM, type Contact, type Activity } from "@/lib/crm-context"
import { X } from "lucide-react"

export function LogActivityModal({ contact, onClose }: { contact: Contact; onClose: () => void }) {
  const { logActivity } = useCRM()
  const [type, setType] = useState<Activity["type"]>("call")
  const [description, setDescription] = useState("")
  const [saving, setSaving] = useState(false)

  const submit = async () => {
    if (!description.trim()) return
    setSaving(true)
    await logActivity(contact.id, type, description.trim())
    setSaving(false)
    onClose()
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-background/80 backdrop-blur-sm animate-fade-in">
      <div className="w-full max-w-sm rounded-2xl bg-card border border-border shadow-2xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-border/50">
          <h2 className="text-base font-semibold text-foreground">Log Activity</h2>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground p-1 rounded-lg hover:bg-secondary/50 transition-colors">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="p-6 space-y-4">
          <p className="text-sm text-muted-foreground">Contact: <span className="text-foreground font-medium">{contact.name}</span></p>
          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1.5">Type</label>
            <div className="flex gap-2 flex-wrap">
              {(["call", "email", "meeting", "note", "gravitas"] as Activity["type"][]).map(t => (
                <button
                  key={t}
                  onClick={() => setType(t)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium capitalize transition-all ${
                    type === t
                      ? "bg-primary/15 text-primary ring-1 ring-primary/40"
                      : "bg-secondary/50 text-muted-foreground hover:text-foreground hover:bg-secondary"
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1.5">Notes</label>
            <textarea
              autoFocus
              value={description}
              onChange={e => setDescription(e.target.value)}
              placeholder="What happened?"
              rows={3}
              className="w-full px-3 py-2 text-sm rounded-lg bg-secondary/50 border border-border text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary transition-all resize-none"
            />
          </div>
        </div>
        <div className="flex items-center justify-end gap-2 px-6 py-4 border-t border-border/50">
          <button onClick={onClose} className="px-4 py-2 text-sm rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary/50 transition-colors">
            Cancel
          </button>
          <button
            onClick={submit}
            disabled={!description.trim() || saving}
            className="px-4 py-2 text-sm font-medium rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 transition-all shadow-sm disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {saving ? "Saving..." : "Log Activity"}
          </button>
        </div>
      </div>
    </div>
  )
}
