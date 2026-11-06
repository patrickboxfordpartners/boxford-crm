"use client"

import { Suspense, useEffect, useRef, useState } from "react"
import { useSearchParams } from "next/navigation"
import { useCRM, type Task } from "@/lib/crm-context"
import { CheckSquare, Plus, Calendar, User, Check, X } from "lucide-react"

// ── Priority config ────────────────────────────────────────────
type Priority = 'low' | 'medium' | 'high'

const PRIORITY_DOT: Record<Priority, string> = {
  low:    'bg-emerald-400',
  medium: 'bg-amber-400',
  high:   'bg-red-400',
}

const PRIORITY_ORDER: Record<Priority, number> = {
  high: 0, medium: 1, low: 2,
}

function priorityOf(task: Task): Priority {
  const p = (task as unknown as { priority?: string }).priority
  if (p === 'high' || p === 'medium' || p === 'low') return p
  return 'medium'
}

function sortTasks(list: Task[]): Task[] {
  return [...list].sort((a, b) => {
    // Incomplete first
    if (a.completed !== b.completed) return a.completed ? 1 : -1
    // Then priority
    const pa = PRIORITY_ORDER[priorityOf(a)]
    const pb = PRIORITY_ORDER[priorityOf(b)]
    if (pa !== pb) return pa - pb
    // Then due date
    return (a.dueDate || '').localeCompare(b.dueDate || '')
  })
}

// ── Add Task inline form ───────────────────────────────────────
function AddTaskForm({ onClose }: { onClose: () => void }) {
  const { addTask } = useCRM()
  const [description, setDescription] = useState('')
  const [dueDate, setDueDate] = useState('')
  const [priority, setPriority] = useState<Priority>('medium')
  const [saving, setSaving] = useState(false)

  const save = async () => {
    if (!description.trim() || !dueDate) return
    setSaving(true)
    await addTask({
      description: description.trim(),
      dueDate,
      completed: false,
      priority,
    } as unknown as Omit<Task, 'id'>)
    setSaving(false)
    onClose()
  }

  return (
    <div className="px-6 py-4 border-b border-border/50 bg-card/50 space-y-3">
      <div className="flex items-center justify-between">
        <p className="text-xs font-semibold text-foreground">New Task</p>
        <button onClick={onClose} className="p-1 rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary/50">
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
      <input
        autoFocus
        value={description}
        onChange={e => setDescription(e.target.value)}
        onKeyDown={e => e.key === 'Enter' && save()}
        placeholder="Task description..."
        className="w-full px-3 py-2 text-sm rounded-lg bg-secondary/50 border border-border text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary"
      />
      <div className="flex items-center gap-3">
        <input
          type="date"
          value={dueDate}
          onChange={e => setDueDate(e.target.value)}
          className="flex-1 px-3 py-1.5 text-sm rounded-lg bg-secondary/50 border border-border text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
        />
        <div className="flex items-center gap-1.5">
          {(['low', 'medium', 'high'] as Priority[]).map(p => (
            <button
              key={p}
              onClick={() => setPriority(p)}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-all capitalize ${
                priority === p
                  ? 'bg-secondary text-foreground ring-1 ring-border'
                  : 'text-muted-foreground hover:text-foreground hover:bg-secondary/50'
              }`}
            >
              <span className={`w-2 h-2 rounded-full shrink-0 ${PRIORITY_DOT[p]}`} />
              {p}
            </button>
          ))}
        </div>
        <button
          onClick={save}
          disabled={!description.trim() || !dueDate || saving}
          className="px-4 py-1.5 text-sm font-medium rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
        >
          {saving ? 'Saving...' : 'Add'}
        </button>
      </div>
    </div>
  )
}

export function TasksView() {
  return (
    <Suspense fallback={<div className="flex-1 flex items-center justify-center text-sm text-muted-foreground">Loading tasks…</div>}>
      <TasksViewInner />
    </Suspense>
  )
}

function TasksViewInner() {
  const { tasks, toggleTask } = useCRM()
  const searchParams = useSearchParams()
  const deepLinkId = searchParams.get("id")
  const [filter, setFilter] = useState<"all" | "today" | "overdue" | "completed">("all")
  const [showAddForm, setShowAddForm] = useState(false)
  const deepLinkHandled = useRef<string | null>(null)
  const [highlightId, setHighlightId] = useState<string | null>(null)

  // Deep-link from Today / Needs Attention: /tasks?id= — reveal the task
  // (switching filters if needed) and mark its row for a pulse highlight.
  // Do not latch until the task is actually present: the CRM tasks list
  // loads asynchronously, and latching on the empty list would lose the link.
  useEffect(() => {
    if (!deepLinkId || deepLinkHandled.current === deepLinkId) return
    if (!tasks.some(t => t.id === deepLinkId)) return
    deepLinkHandled.current = deepLinkId
    setFilter("all")
    setHighlightId(deepLinkId)
    const timer = setTimeout(() => setHighlightId(null), 4000)
    return () => clearTimeout(timer)
  }, [deepLinkId, tasks])

  const today = new Date().toISOString().split("T")[0]
  const now = new Date()

  const filtered = sortTasks(tasks.filter((t) => {
    if (filter === "completed") return t.completed
    if (filter === "today") return !t.completed && t.dueDate === today
    if (filter === "overdue") return !t.completed && new Date(t.dueDate) < now
    return true
  }))

  const overdueCount = tasks.filter((t) => !t.completed && new Date(t.dueDate) < now).length

  if (tasks.length === 0 && !showAddForm) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center gap-4 p-8 animate-fade-in">
        <div className="relative">
          <div className="w-20 h-20 rounded-2xl bg-secondary/50 border border-border/50 flex items-center justify-center backdrop-blur-sm">
            <CheckSquare className="h-10 w-10 text-muted-foreground" />
          </div>
          <div className="absolute -top-1 -right-1 w-7 h-7 rounded-lg bg-primary/10 border border-primary/30 flex items-center justify-center">
            <Plus className="h-4 w-4 text-primary" />
          </div>
        </div>
        <div className="text-center space-y-2 max-w-md">
          <h3 className="text-lg font-semibold text-foreground">No Tasks Yet</h3>
          <p className="text-sm text-muted-foreground leading-relaxed">
            Create tasks to stay organized and track follow-ups. Link tasks to contacts and never miss an opportunity.
          </p>
        </div>
        <button
          onClick={() => setShowAddForm(true)}
          className="mt-2 px-5 py-2.5 text-sm font-medium rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 transition-all shadow-lg shadow-primary/20 flex items-center gap-2"
        >
          <Plus className="h-4 w-4" />
          Create First Task
        </button>
      </div>
    )
  }

  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      <div className="px-6 py-4 border-b border-border/50 bg-card/30 flex items-center justify-between">
        <div className="flex items-center gap-2">
          {(["all", "today", "overdue", "completed"] as const).map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={`px-3.5 py-2 text-[10px] font-semibold uppercase tracking-wider rounded-lg transition-all ${
                filter === f
                  ? "bg-primary/10 text-primary ring-1 ring-primary/30"
                  : "text-muted-foreground hover:text-foreground hover:bg-secondary/50"
              }`}
            >
              {f === "all" ? "All" : f === "today" ? "Due Today" : f === "overdue" ? `Overdue${overdueCount > 0 ? ` (${overdueCount})` : ""}` : "Completed"}
            </button>
          ))}
        </div>
        <button
          onClick={() => setShowAddForm(v => !v)}
          className="px-4 py-2.5 text-sm font-medium rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 transition-all shadow-lg shadow-primary/20 flex items-center gap-2"
        >
          <Plus className="h-4 w-4" />
          Add Task
        </button>
      </div>

      {showAddForm && <AddTaskForm onClose={() => setShowAddForm(false)} />}

      <div className="flex-1 overflow-y-auto">
        <div className="divide-y divide-border/30">
          {filtered.map((task) => {
            const isOverdue = !task.completed && new Date(task.dueDate) < now
            const priority = priorityOf(task)
            const assignedTo = (task as unknown as { assignedTo?: string }).assignedTo
            return (
              <div
                key={task.id}
                id={`task-row-${task.id}`}
                className={`px-6 py-4 flex items-start gap-4 hover:bg-secondary/30 transition-all group ${
                  highlightId === task.id ? "ring-2 ring-primary/50 bg-primary/5 rounded-lg" : ""
                }`}
              >
                {/* Priority dot */}
                <div className={`w-2 h-2 rounded-full mt-2 shrink-0 ${task.completed ? 'bg-muted-foreground/30' : PRIORITY_DOT[priority]}`} />

                <button
                  onClick={() => toggleTask(task.id)}
                  className={`w-5 h-5 rounded-lg border-2 flex items-center justify-center shrink-0 mt-0.5 transition-all ${
                    task.completed
                      ? "bg-primary border-primary shadow-sm"
                      : "border-border hover:border-primary/50 hover:bg-primary/5"
                  }`}
                >
                  {task.completed && <Check className="h-3.5 w-3.5 text-primary-foreground" />}
                </button>
                <div className="flex-1 min-w-0">
                  <p className={`text-sm font-medium leading-relaxed ${task.completed ? "line-through text-muted-foreground" : "text-foreground"}`}>
                    {task.description}
                  </p>
                  {highlightId === task.id && !task.completed && (
                    <button
                      onClick={() => toggleTask(task.id)}
                      className="mt-2 text-xs font-medium text-primary hover:underline"
                    >
                      <Check className="inline h-3 w-3 mr-0.5 -mt-0.5" />
                      Mark complete
                    </button>
                  )}
                  <div className="flex items-center gap-2 mt-1 flex-wrap">
                    {task.linkedContactName && (
                      <div className="flex items-center gap-1.5 px-2 py-1 rounded-lg bg-secondary/50 border border-border/50">
                        <User className="h-3 w-3 text-primary" />
                        <span className="text-xs font-medium text-foreground/90">{task.linkedContactName}</span>
                      </div>
                    )}
                    {assignedTo && (
                      <span className="text-[10px] px-2 py-1 rounded-md bg-secondary/50 text-muted-foreground border border-border/50">
                        {assignedTo}
                      </span>
                    )}
                  </div>
                </div>
                <div className={`flex items-center gap-2 text-xs font-medium shrink-0 px-3 py-1.5 rounded-lg ring-1 ${
                  isOverdue
                    ? "bg-red-500/15 text-red-400 ring-red-500/30"
                    : task.completed
                    ? "bg-secondary text-muted-foreground ring-border"
                    : "bg-primary/5 text-foreground/80 ring-border"
                }`}>
                  <Calendar className="h-3.5 w-3.5" />
                  <span>{task.dueDate}</span>
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
