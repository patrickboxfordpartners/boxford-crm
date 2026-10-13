"use client"

import { useState, useRef, useEffect } from "react"
import { useCRM, type Contact } from "@/lib/crm-context"
import { extractDomain } from "@/lib/utils"
import { CompanyLogo } from "@/components/company-logo"
import {
  Search, Plus, User, ChevronRight, Upload, Download, AlertCircle
} from "lucide-react"

// Import extracted components
import { CommBadge } from "./contacts/comm-badge"
import { SavedViewsRow, type SavedView } from "./contacts/saved-views-row"
import { AddContactModal } from "./contacts/add-contact-modal"
import { LogActivityModal } from "./contacts/log-activity-modal"
import { ContactDetail } from "./contacts/contact-detail"
import { ImportCSVModal } from "./contacts/import-csv-modal"
import { exportCSV } from "./contacts/export-csv"

const GRAVITAS_BADGE = {
  opportunity: "bg-emerald-500/15 text-emerald-400 ring-1 ring-emerald-500/30",
  reputation:  "bg-blue-500/15 text-blue-400 ring-1 ring-blue-500/30",
  risk:        "bg-red-500/15 text-red-400 ring-1 ring-red-500/30",
  noise:       "bg-secondary text-muted-foreground ring-1 ring-border",
}

export function ContactsView() {
  const { contacts, deleteContact, hasMore, loadMore, loadContacts, loading, loadError } = useCRM()
  const [search, setSearch] = useState("")
  const [statusFilter, setStatusFilter] = useState<string>("all")
  const [typeFilter, setTypeFilter] = useState<string>("all")
  const [workspaceFilter, setWorkspaceFilter] = useState<string>("all")
  const [selectedContact, setSelectedContact] = useState<Contact | null>(null)
  const [showAddModal, setShowAddModal] = useState(false)
  const [showImportModal, setShowImportModal] = useState(false)
  const [logActivityContact, setLogActivityContact] = useState<Contact | null>(null)
  const searchTimeout = useRef<ReturnType<typeof setTimeout> | null>(null)
  const today = new Date().toISOString().split("T")[0]

  // Saved Views
  const [savedViews, setSavedViews] = useState<SavedView[]>([])
  const [activeViewId, setActiveViewId] = useState<string | null>(null)

  useEffect(() => {
    fetch('/api/saved-views?entity_type=contacts')
      .then(r => r.json())
      .then(data => setSavedViews(data.views || []))
      .catch(() => {})
  }, [])

  const handleSelectView = (v: SavedView) => {
    if (v.id === '__all__') {
      setActiveViewId(null)
      setTypeFilter('all')
      setStatusFilter('all')
      setWorkspaceFilter('all')
      return
    }
    setActiveViewId(v.id)
    if (v.filters.type) setTypeFilter(v.filters.type)
    if (v.filters.status) setStatusFilter(v.filters.status)
    if (v.filters.workspace) setWorkspaceFilter(v.filters.workspace)
  }

  const handleSaveView = async (name: string) => {
    try {
      const res = await fetch('/api/saved-views', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          entity_type: 'contacts',
          filters: { type: typeFilter, workspace: workspaceFilter, status: statusFilter },
          columns: [],
          sort_by: 'created_at',
          sort_dir: 'desc',
        }),
      })
      const data = await res.json()
      if (data.view) setSavedViews(prev => [...prev, data.view as SavedView])
    } catch {
      // ignore
    }
  }

  const handleDeleteView = async (id: string) => {
    setSavedViews(prev => prev.filter(v => v.id !== id))
    if (activeViewId === id) setActiveViewId(null)
    try {
      await fetch(`/api/saved-views?id=${id}`, { method: 'DELETE' })
    } catch {
      // ignore
    }
  }

  const filtered = contacts.filter(c => {
    const q = search.toLowerCase()
    const matchesSearch = !q ||
      c.name.toLowerCase().includes(q) ||
      c.email.toLowerCase().includes(q) ||
      (c.company || "").toLowerCase().includes(q) ||
      (c.title || "").toLowerCase().includes(q) ||
      c.tags.some(t => t.toLowerCase().includes(q))
    const matchesStatus = statusFilter === "all" || c.status === statusFilter
    const matchesType = typeFilter === "all" || c.contactType === typeFilter
    const matchesWorkspace = workspaceFilter === "all" || c.workspace === workspaceFilter
    return matchesSearch && matchesStatus && matchesType && matchesWorkspace
  })
  const overdueCount = contacts.filter(c => c.nextActionDate && c.nextActionDate < today).length

  // Keep selectedContact in sync when contacts update
  const displayedContact = selectedContact
    ? contacts.find(c => c.id === selectedContact.id) ?? selectedContact
    : null

  if (contacts.length === 0 && loading) {
    return (
      <div className="flex-1 flex items-center justify-center p-8 text-sm text-muted-foreground animate-fade-in">
        Loading contacts…
      </div>
    )
  }

  if (contacts.length === 0 && loadError) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center gap-4 p-8 animate-fade-in">
        <div className="w-20 h-20 rounded-2xl bg-red-500/10 border border-red-500/20 flex items-center justify-center">
          <AlertCircle className="h-10 w-10 text-red-400" />
        </div>
        <div className="text-center space-y-2 max-w-lg">
          <h3 className="text-lg font-semibold text-foreground">Couldn&apos;t load contacts</h3>
          <p className="text-sm text-muted-foreground leading-relaxed">
            The server returned an error, so your existing contacts are not shown. Nothing has been deleted.
          </p>
          <p className="text-xs font-mono text-red-400 bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2 break-words text-left">
            {loadError}
          </p>
        </div>
        <button
          onClick={loadContacts}
          className="mt-2 px-5 py-2.5 text-sm font-medium rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 transition-all shadow-lg shadow-primary/20"
        >
          Retry
        </button>
      </div>
    )
  }

  if (contacts.length === 0 && !showAddModal) {
    return (
      <>
        <div className="flex-1 flex flex-col items-center justify-center gap-4 p-8 animate-fade-in">
          <div className="relative">
            <div className="w-20 h-20 rounded-2xl bg-secondary/50 border border-border/50 flex items-center justify-center backdrop-blur-sm">
              <User className="h-10 w-10 text-muted-foreground" />
            </div>
            <div className="absolute -top-1 -right-1 w-7 h-7 rounded-lg bg-primary/10 border border-primary/30 flex items-center justify-center">
              <Plus className="h-4 w-4 text-primary" />
            </div>
          </div>
          <div className="text-center space-y-2 max-w-sm">
            <h3 className="text-lg font-semibold text-foreground">No contacts yet</h3>
            <p className="text-sm text-muted-foreground leading-relaxed">
              Start building your network by adding your first contact.
            </p>
          </div>
          <div className="mt-2 flex items-center gap-2">
            <button
              onClick={() => setShowAddModal(true)}
              className="px-5 py-2.5 text-sm font-medium rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 transition-all shadow-lg shadow-primary/20 flex items-center gap-2"
            >
              <Plus className="h-4 w-4" />
              Add First Contact
            </button>
            <button
              onClick={() => setShowImportModal(true)}
              className="px-5 py-2.5 text-sm font-medium rounded-lg bg-secondary/80 border border-border/50 text-muted-foreground hover:text-foreground hover:bg-secondary transition-all flex items-center gap-2"
            >
              <Upload className="h-4 w-4" />
              Import CSV
            </button>
          </div>
        </div>
        {showAddModal && <AddContactModal onClose={() => setShowAddModal(false)} onCreate={c => setSelectedContact(c)} />}
        {showImportModal && <ImportCSVModal onClose={() => setShowImportModal(false)} onImported={loadContacts} />}
      </>
    )
  }

  return (
    <>
      {showAddModal && (
        <AddContactModal
          onClose={() => setShowAddModal(false)}
          onCreate={c => setSelectedContact(c)}
        />
      )}
      {showImportModal && (
        <ImportCSVModal
          onClose={() => setShowImportModal(false)}
          onImported={loadContacts}
        />
      )}
      {logActivityContact && (
        <LogActivityModal
          contact={logActivityContact}
          onClose={() => setLogActivityContact(null)}
        />
      )}

      <div className="flex-1 flex overflow-hidden">
        <div className="flex-1 flex flex-col min-w-0">
          {/* Workspace Tabs */}
          <div className="px-6 py-3 border-b border-border/50 bg-card/30 flex items-center gap-2">
            {["all", "Real Estate", "Consulting", "Product", "GravitasIndex"].map(workspace => {
              const count = workspace === "all"
                ? contacts.length
                : contacts.filter(c => c.workspace === workspace).length
              return (
                <button
                  key={workspace}
                  onClick={() => setWorkspaceFilter(workspace)}
                  className={`px-4 py-2 text-[10px] font-semibold uppercase tracking-wider rounded-lg transition-all ${
                    workspaceFilter === workspace
                      ? "bg-primary/10 text-primary ring-1 ring-primary/30"
                      : "text-muted-foreground hover:text-foreground hover:bg-secondary/50"
                  }`}
                >
                  {workspace === "all" ? "All Workspaces" : workspace}
                  <span className="ml-2 px-1.5 py-0.5 rounded-md text-[9px] font-bold bg-current/5 ring-1 ring-current/20">{count}</span>
                </button>
              )
            })}
          </div>

          {/* Saved Views */}
          <div className="px-6 py-2.5 border-b border-border/30 bg-card/20">
            <SavedViewsRow
              views={savedViews}
              activeViewId={activeViewId}
              onSelect={handleSelectView}
              onDelete={handleDeleteView}
              onSave={handleSaveView}
              currentFilters={{ type: typeFilter, workspace: workspaceFilter, status: statusFilter }}
            />
          </div>

          {/* Toolbar */}
          <div className="px-6 py-3 border-b border-border/50 bg-card/30 space-y-2.5">
            <div className="flex items-center gap-2">
              {/* Search */}
              <div className="flex-1 relative min-w-0">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <input
                  type="text"
                  placeholder="Search name, email, company, title, tags..."
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                  className="w-full pl-9 pr-4 py-2 text-sm rounded-lg bg-secondary/80 border border-border/50 text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary transition-all"
                />
              </div>
              {/* Status filter */}
              <select
                value={statusFilter}
                onChange={e => setStatusFilter(e.target.value)}
                className="shrink-0 px-3 py-2 text-sm rounded-lg bg-secondary/80 border border-border/50 text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary transition-all"
              >
                <option value="all">All Status</option>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
                <option value="closed">Closed</option>
              </select>
              {/* Type filter */}
              <select
                value={typeFilter}
                onChange={e => setTypeFilter(e.target.value)}
                className="shrink-0 px-3 py-2 text-sm rounded-lg bg-secondary/80 border border-border/50 text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary transition-all"
              >
                <option value="all">All Types</option>
                <option value="lead">Lead</option>
                <option value="client">Client</option>
                <option value="partner">Partner</option>
                <option value="vendor">Vendor</option>
                <option value="other">Other</option>
              </select>
              {/* CSV import */}
              <button
                onClick={() => setShowImportModal(true)}
                className="shrink-0 p-2 rounded-lg bg-secondary/80 border border-border/50 text-muted-foreground hover:text-foreground hover:bg-secondary transition-all"
                title="Import CSV"
              >
                <Upload className="h-4 w-4" />
              </button>
              {/* CSV export */}
              <button
                onClick={() => exportCSV(filtered)}
                className="shrink-0 p-2 rounded-lg bg-secondary/80 border border-border/50 text-muted-foreground hover:text-foreground hover:bg-secondary transition-all"
                title="Export CSV"
              >
                <Download className="h-4 w-4" />
              </button>
              {/* Add contact */}
              <button
                onClick={() => setShowAddModal(true)}
                className="shrink-0 px-3.5 py-2 text-sm font-medium rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 transition-all shadow-md shadow-primary/20 flex items-center gap-1.5"
              >
                <Plus className="h-4 w-4" />
                Add
              </button>
            </div>
            {overdueCount > 0 && (
              <div
                className="flex items-center gap-2 text-xs text-red-400 bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2 cursor-pointer hover:bg-red-500/15 transition-colors"
                onClick={() => { setStatusFilter("all"); setSearch("") }}
              >
                <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                <span><span className="font-semibold">{overdueCount}</span> contact{overdueCount !== 1 ? "s" : ""} with overdue next actions</span>
              </div>
            )}
          </div>

          {/* Table */}
          <div className="flex-1 overflow-y-auto">
            <table className="w-full">
              <thead className="sticky top-0 bg-card/50 backdrop-blur-sm z-10">
                <tr className="border-b border-border/50">
                  <th className="text-left text-[10px] font-semibold text-muted-foreground uppercase tracking-wider px-6 py-4">Name</th>
                  <th className="text-left text-[10px] font-semibold text-muted-foreground uppercase tracking-wider px-6 py-4">Workspace</th>
                  <th className="text-left text-[10px] font-semibold text-muted-foreground uppercase tracking-wider px-6 py-4">Type / Status</th>
                  <th className="text-left text-[10px] font-semibold text-muted-foreground uppercase tracking-wider px-6 py-4">Tags</th>
                  <th className="text-left text-[10px] font-semibold text-muted-foreground uppercase tracking-wider px-6 py-4">Next Action</th>
                  <th className="text-left text-[10px] font-semibold text-muted-foreground uppercase tracking-wider px-6 py-4">Gravitas</th>
                  <th className="w-10" />
                </tr>
              </thead>
              <tbody>
                {filtered.map(contact => {
                  const overdue = contact.nextActionDate && contact.nextActionDate < today
                  return (
                    <tr
                      key={contact.id}
                      onClick={() => setSelectedContact(contact)}
                      className={`border-b border-border/30 cursor-pointer transition-all duration-150 hover:bg-secondary/30 ${
                        displayedContact?.id === contact.id ? "bg-primary/5 ring-1 ring-inset ring-primary/20" : ""
                      } ${overdue ? "bg-red-500/5" : ""}`}
                    >
                      <td className="px-6 py-4">
                        <div>
                          <div className="flex items-center gap-2">
                            <CompanyLogo
                              domain={extractDomain(
                                typeof contact.metadata?.website === "string" && contact.metadata.website
                                  ? contact.metadata.website
                                  : contact.email
                              )}
                              fallback={contact.company || contact.name}
                              size={20}
                            />
                            <div className="flex items-center gap-1.5">
                              <span className="text-sm font-medium text-foreground">{contact.name}</span>
                              {overdue && <AlertCircle className="h-3.5 w-3.5 text-red-400 shrink-0" />}
                            </div>
                          </div>
                          <div className="text-xs text-muted-foreground mt-0.5">{contact.email}</div>
                          {(contact.company || contact.title) && (
                            <div className="text-[11px] text-muted-foreground/80 mt-0.5 truncate max-w-[220px]">
                              {[contact.title, contact.company].filter(Boolean).join(" · ")}
                            </div>
                          )}
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <span className="text-xs text-muted-foreground">{contact.workspace}</span>
                      </td>
                      <td className="px-6 py-4">
                        <div className="space-y-1">
                          <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-semibold uppercase tracking-wider bg-primary/10 text-primary ring-1 ring-primary/20">
                            {contact.contactType}
                          </span>
                          <br />
                          <span className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-semibold uppercase tracking-wider ${
                            contact.status === "active" ? "bg-emerald-500/15 text-emerald-400 ring-1 ring-emerald-500/30" :
                            "bg-secondary text-muted-foreground ring-1 ring-border"
                          }`}>
                            {contact.status}
                          </span>
                          {contact.metadata?.communication_status != null && (
                            <>
                              <br />
                              <CommBadge status={String(contact.metadata.communication_status)} />
                            </>
                          )}
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex gap-1.5 flex-wrap">
                          {contact.tags.slice(0, 2).map(tag => (
                            <span key={tag} className="px-2 py-1 rounded-md text-[10px] bg-secondary/80 border border-border/50 text-foreground/90">{tag}</span>
                          ))}
                          {contact.tags.length > 2 && <span className="text-[10px] text-muted-foreground font-medium">+{contact.tags.length - 2}</span>}
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <div>
                          <div className={`text-xs font-medium ${overdue ? "text-red-400" : "text-foreground/80"} truncate max-w-[160px]`}>
                            {contact.nextAction || "—"}
                          </div>
                          {contact.nextActionDate && (
                            <div className={`text-[10px] mt-0.5 ${overdue ? "text-red-400" : "text-muted-foreground"}`}>
                              {contact.nextActionDate}
                            </div>
                          )}
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        {contact.gravitasScore ? (
                          <span className={`inline-flex items-center px-2.5 py-1 rounded-md text-[10px] font-semibold uppercase tracking-wider ${GRAVITAS_BADGE[contact.gravitasScore]}`}>
                            {contact.gravitasScore}
                          </span>
                        ) : (
                          <span className="text-xs text-muted-foreground/40">—</span>
                        )}
                      </td>
                      <td className="px-6 py-4">
                        <ChevronRight className="h-4 w-4 text-muted-foreground" />
                      </td>
                    </tr>
                  )
                })}
                {filtered.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-6 py-12 text-center text-sm text-muted-foreground">
                      No contacts match your filters
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
            {hasMore && (
              <div className="flex justify-center py-4 border-t border-border/30">
                <button
                  onClick={loadMore}
                  className="px-4 py-2 text-xs font-medium rounded-lg bg-secondary/80 border border-border/50 text-muted-foreground hover:text-foreground hover:bg-secondary transition-all"
                >
                  Load more contacts
                </button>
              </div>
            )}
          </div>
        </div>

        {displayedContact && (
          <ContactDetail
            key={displayedContact.id}
            contact={displayedContact}
            onClose={() => setSelectedContact(null)}
            onDelete={deleteContact}
            onLogActivity={c => setLogActivityContact(c)}
          />
        )}
      </div>
    </>
  )
}
