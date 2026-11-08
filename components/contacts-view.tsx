"use client"

import { useState, useRef, useEffect, useMemo, useCallback } from "react"
import { useSearchParams } from "next/navigation"
import { contactResultsQuery, contactEmptyState, clearContactFilters } from "@/lib/contact-results"
import { chooseContact } from "@/lib/contact-freshness"
import { useContactResults } from "@/lib/hooks/use-contact-results"
import { toast } from "sonner"
import { useCRM, mapContact, type Contact, type PipelineItem } from "@/lib/crm-context"
import { extractDomain } from "@/lib/utils"
import { CompanyLogo } from "@/components/company-logo"
import {
  Search, Plus, ChevronRight, Upload, Download, AlertCircle, ArrowUpDown
} from "lucide-react"

// Import extracted components
import { SavedViewsRow, type SavedView } from "./contacts/saved-views-row"
import { AddContactModal } from "./contacts/add-contact-modal"
import { LogActivityModal } from "./contacts/log-activity-modal"
import { ContactDetail } from "./contacts/contact-detail"
import { ImportCSVModal } from "./contacts/import-csv-modal"
import { exportCSV } from "./contacts/export-csv"

export function ContactsView() {
  const {
    contacts: sharedContacts, deleteContact, upsertLocalContact, pipeline,
    contactSort, setContactSort,
  } = useCRM()
  const searchParams = useSearchParams()
  const deepLinkId = searchParams.get("id")
  const [search, setSearch] = useState("")
  const [statusFilter, setStatusFilter] = useState<string>("all")
  const [typeFilter, setTypeFilter] = useState<string>("all")
  const [workspaceFilter, setWorkspaceFilter] = useState<string>("all")
  const sortBy = contactSort.field
  const sortDir = contactSort.dir
  const [selectedContact, setSelectedContact] = useState<Contact | null>(null)
  const [showAddModal, setShowAddModal] = useState(false)
  const [showImportModal, setShowImportModal] = useState(false)
  const [logActivityContact, setLogActivityContact] = useState<Contact | null>(null)
  const [debouncedSearch, setDebouncedSearch] = useState(search)
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search), 250)
    return () => clearTimeout(timer)
  }, [search])
  const query = useMemo(() => contactResultsQuery({
    q: debouncedSearch, type: typeFilter, status: statusFilter,
    workspace: workspaceFilter, sort: `${sortBy}:${sortDir}`,
  }), [debouncedSearch, typeFilter, statusFilter, workspaceFilter, sortBy, sortDir])
  const results = useContactResults<Parameters<typeof mapContact>[0]>(query)
  const contacts = useMemo(() => results.rows.map(mapContact), [results.rows])
  const updatingSearch = search !== debouncedSearch
  const loading = results.loading || updatingSearch
  const hasMore = results.hasMore
  const loadMore = results.loadMore
  const emptyState = contactEmptyState({ q: search, type: typeFilter, status: statusFilter, workspace: workspaceFilter })
  function clearFilters() {
    const cleared = clearContactFilters({ q: search, type: typeFilter, status: statusFilter, workspace: workspaceFilter })
    setSearch(cleared.q)
    setTypeFilter(cleared.type)
    setStatusFilter(cleared.status)
    // The saved view remains saved; the now-modified selection is unsaved.
    setActiveViewId(null)
  }
  const previousShared = useRef(sharedContacts)
  // Contacts edited in this session. Their shared records are newer than any
  // API snapshot (the snapshot was read before the edit was saved), so
  // openContact must keep the shared record; every other contact follows the
  // fresher server row by updatedAt (chooseContact), so a search can surface
  // another user's field edit that the CRM cache loaded before.
  const [editedIds, setEditedIds] = useState<Set<string>>(() => new Set())
  const markEdited = useCallback((id: string) => {
    setEditedIds(prev => { if (prev.has(id)) return prev; const next = new Set(prev); next.add(id); return next })
  }, [])
  useEffect(() => {
    // Only actual shared-record updates override a selected snapshot. Merely
    // opening a result must not replace fresh API data with an older cache.
    const current = sharedContacts.find(c => c.id === selectedContact?.id)
    const previous = previousShared.current.find(c => c.id === selectedContact?.id)
    if (current && current !== previous) setSelectedContact(current)
    previousShared.current = sharedContacts
  }, [sharedContacts, selectedContact?.id])
  const deepLinkHandled = useRef<string | null>(null)
  const today = new Date().toISOString().split("T")[0]

  // Saved Views
  const [savedViews, setSavedViews] = useState<SavedView[]>([])
  const [activeViewId, setActiveViewId] = useState<string | null>(null)

  // Deep-link from Today / Needs Attention: /contacts?id=
  useEffect(() => {
    if (!deepLinkId || deepLinkHandled.current === deepLinkId) return
    const match = contacts.find(c => c.id === deepLinkId)
    if (match) {
      // The pager row may be a contact the shared cache has never seen (it
      // lives past the shared first page). Selecting it without upserting
      // would leave edits and add-to-pipeline working on no shared record,
      // the same gap the exact-ID path closes below. A locally edited
      // contact keeps its shared record, as in openContact.
      const existing = sharedContacts.find(c => c.id === match.id)
      const chosen = chooseContact(match, existing, editedIds.has(match.id))
      if (!existing || chosen === match) upsertLocalContact(match)
      setSelectedContact(chosen)
      deepLinkHandled.current = deepLinkId
      return
    }
    // Contact may be past the first page — fetch by id once
    let cancelled = false
    fetch(`/api/contacts?id=${encodeURIComponent(deepLinkId)}`)
      .then(async r => {
        if (cancelled) return
        if (!r.ok) {
          deepLinkHandled.current = deepLinkId
          return
        }
        const data = await r.json()
        if (cancelled) return
        if (!data?.contact) {
          deepLinkHandled.current = deepLinkId
          return
        }
        const mapped = mapContact(data.contact as Parameters<typeof mapContact>[0])
        upsertLocalContact(mapped)
        setSelectedContact(mapped)
        deepLinkHandled.current = deepLinkId
      })
      .catch(() => {
        if (!cancelled) deepLinkHandled.current = deepLinkId
      })
    return () => { cancelled = true }
  }, [deepLinkId, contacts, sharedContacts, upsertLocalContact, editedIds])

  useEffect(() => {
    fetch('/api/saved-views?entity_type=contacts')
      .then(r => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`)
        return r.json()
      })
      .then(data => setSavedViews(data.views || []))
      .catch(() => toast.error("Couldn't load saved views"))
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
    setTypeFilter(v.filters.type || 'all')
    setStatusFilter(v.filters.status || 'all')
    setWorkspaceFilter(v.filters.workspace || 'all')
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
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const data = await res.json()
      if (data.view) setSavedViews(prev => [...prev, data.view as SavedView])
    } catch {
      toast.error("Couldn't save view")
    }
  }

  const handleDeleteView = async (id: string) => {
    const previousViews = savedViews
    const previousActiveId = activeViewId
    setSavedViews(prev => prev.filter(v => v.id !== id))
    if (activeViewId === id) setActiveViewId(null)
    try {
      const res = await fetch(`/api/saved-views?id=${id}`, { method: 'DELETE' })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
    } catch {
      setSavedViews(previousViews)
      setActiveViewId(previousActiveId)
      toast.error("Couldn't delete view")
    }
  }

  // Stage labels use the same earliest-deal convention as the API sort.
  const earliestDealByContact: Record<string, PipelineItem> = {}
  for (const p of pipeline) {
    if (!p.contactId) continue
    const held = earliestDealByContact[p.contactId]
    if (!held || (p.createdAt && p.createdAt < held.createdAt)) {
      earliestDealByContact[p.contactId] = p
    }
  }
  const stageByContact: Record<string, string> = {}
  for (const [contactId, deal] of Object.entries(earliestDealByContact)) {
    stageByContact[contactId] = deal.stage
  }

  // The server applies every filter before LIMIT/OFFSET. Do not re-filter
  // or re-sort only the current page: the API order is authoritative.
  const filtered = contacts
  const sorted = updatingSearch ? [] : contacts

  function toggleSort(key: typeof sortBy) {
    if (sortBy === key) setContactSort(key, sortDir === "asc" ? "desc" : "asc")
    else setContactSort(key, "asc")
  }

  const overdueCount = contacts.filter(c => c.nextActionDate && c.nextActionDate < today).length

  const displayedContact = selectedContact
  function openContact(contact: Contact) {
    // Two-way freshness: a locally edited contact keeps its shared record
    // (the row is an API snapshot that predates the edit), while anyone
    // else follows the fresher row by updatedAt — a search can surface an
    // update another user made that the CRM cache loaded before. Contacts
    // the shared cache has never seen always get upserted, so edits and
    // add-to-pipeline work on a shared record.
    const existing = sharedContacts.find(c => c.id === contact.id)
    const chosen = chooseContact(contact, existing, editedIds.has(contact.id))
    if (!existing || chosen === contact) upsertLocalContact(contact)
    setSelectedContact(chosen)
  }


  return (
    <>
      {showAddModal && (
        <AddContactModal
          onClose={() => setShowAddModal(false)}
          onCreate={c => { setSelectedContact(c); results.refresh() }}
        />
      )}
      {showImportModal && (
        <ImportCSVModal
          onClose={() => setShowImportModal(false)}
          onImported={() => { setShowImportModal(false); window.location.reload() }}
        />
      )}
      {logActivityContact && (
        <LogActivityModal
          contact={logActivityContact}
          onClose={() => { setLogActivityContact(null); results.refresh() }}
        />
      )}

      <div className="flex-1 flex overflow-hidden">
        <div className="flex-1 flex flex-col min-w-0">
          {/* Workspace Tabs */}
          <div className="px-6 py-3 border-b border-border/50 bg-card/30 flex items-center gap-2 overflow-x-auto">
            {["all", "Real Estate", "Consulting", "Product", "GravitasIndex"].map(workspace => {
              return (
                <button
                  key={workspace}
                  onClick={() => setWorkspaceFilter(workspace)}
                  aria-pressed={workspaceFilter === workspace}
                  className={`px-4 py-2 text-[10px] font-semibold uppercase tracking-wider rounded-lg transition-all ${
                    workspaceFilter === workspace
                      ? "bg-primary/10 text-primary ring-1 ring-primary/30"
                      : "text-muted-foreground hover:text-foreground hover:bg-secondary/50"
                  }`}
                >
                  {workspace === "all" ? "All Workspaces" : workspace}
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
          <div className="px-4 sm:px-6 py-3 border-b border-border bg-card space-y-2.5">
            <div className="flex flex-wrap items-center gap-2">
              {/* Search */}
              <div className="flex-1 relative min-w-[12rem]">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <input
                  type="text"
                  aria-label="Search contacts"
                  placeholder="Search name, email, company, title, tags..."
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                  className="w-full pl-9 pr-4 py-2 text-sm rounded-lg bg-secondary/80 border border-border/50 text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary transition-all"
                />
              </div>
              {/* Status filter */}
              <select
                aria-label="Filter contact status"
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
                aria-label="Filter contact type"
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
              <select
                value={`${sortBy}:${sortDir}`}
                onChange={e => {
                  const [k, d] = e.target.value.split(":") as [typeof sortBy, "asc" | "desc"]
                  setContactSort(k, d)
                }}
                aria-label="Sort all contacts (server order)"
                title="Search, filters and sort apply to all matching contacts before pagination."
                className="shrink-0 max-w-[10.5rem] px-2.5 py-2 text-xs sm:text-sm rounded-md bg-secondary/80 border border-border text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50"
              >
                <option value="name:asc">Name A–Z</option>
                <option value="name:desc">Name Z–A</option>
                <option value="company:asc">Company A–Z</option>
                <option value="company:desc">Company Z–A</option>
                <option value="stage:asc">Stage A–Z</option>
                <option value="stage:desc">Stage Z–A</option>
                <option value="nextAction:asc">Next soonest</option>
                <option value="nextAction:desc">Next latest</option>
                <option value="lastTouch:desc">Touch recent</option>
                <option value="lastTouch:asc">Touch oldest</option>
              </select>
              {/* CSV import */}
              <button
                onClick={() => setShowImportModal(true)}
                className="shrink-0 p-2 rounded-md bg-secondary/80 border border-border text-muted-foreground hover:text-foreground hover:bg-secondary transition-all"
                title="Import CSV"
                aria-label="Import CSV"
              >
                <Upload className="h-4 w-4" />
              </button>
              {/* CSV export */}
              <button
                onClick={() => exportCSV(filtered)}
                className="shrink-0 p-2 rounded-lg bg-secondary/80 border border-border/50 text-muted-foreground hover:text-foreground hover:bg-secondary transition-all"
                title="Export loaded matching contacts"
                aria-label="Export loaded matching contacts"
                disabled={loading || contacts.length === 0}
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
            {!loading && !results.error && overdueCount > 0 && (
              <div className="flex items-center gap-2 text-xs text-red-400 bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2">
                <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                <span><span className="font-semibold">{overdueCount}</span> loaded matching contact{overdueCount !== 1 ? "s" : ""} with overdue next actions</span>
              </div>
            )}
          </div>

          {loading && <p role="status" className="px-4 py-2 text-xs text-muted-foreground">{updatingSearch ? "Updating search…" : "Loading matching contacts…"}</p>}
          {results.error && !updatingSearch && <div role="alert" className="px-4 py-3 text-sm text-destructive">{results.error} <button type="button" onClick={results.retry} className="underline">Retry</button></div>}
          {/* Table */}
          <div className="flex-1 overflow-y-auto">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-card z-10 border-b border-border">
                <tr>
                  <th
                    scope="col"
                    aria-sort={sortBy === "name" ? (sortDir === "asc" ? "ascending" : "descending") : "none"}
                    className="text-left text-[10px] font-semibold text-muted-foreground uppercase tracking-wider px-3 sm:px-4 py-2.5"
                  >
                    <button type="button" aria-label={`Sort by name${sortBy === "name" ? `, currently ${sortDir}ending` : ""}`} className="inline-flex items-center gap-1 hover:text-foreground" onClick={() => toggleSort("name")}>
                      Name <ArrowUpDown className="h-3 w-3" aria-hidden />
                    </button>
                  </th>
                  <th
                    scope="col"
                    aria-sort={sortBy === "company" ? (sortDir === "asc" ? "ascending" : "descending") : "none"}
                    className="text-left text-[10px] font-semibold text-muted-foreground uppercase tracking-wider px-3 py-2.5 hidden md:table-cell"
                  >
                    <button type="button" aria-label={`Sort by company${sortBy === "company" ? `, currently ${sortDir}ending` : ""}`} className="inline-flex items-center gap-1 hover:text-foreground" onClick={() => toggleSort("company")}>
                      Company <ArrowUpDown className="h-3 w-3" aria-hidden />
                    </button>
                  </th>
                  <th scope="col" className="text-left text-[10px] font-semibold text-muted-foreground uppercase tracking-wider px-3 py-2.5 hidden sm:table-cell">Ws</th>
                  <th
                    scope="col"
                    aria-sort={sortBy === "stage" ? (sortDir === "asc" ? "ascending" : "descending") : "none"}
                    className="text-left text-[10px] font-semibold text-muted-foreground uppercase tracking-wider px-3 py-2.5"
                  >
                    <button type="button" aria-label={`Sort by stage${sortBy === "stage" ? `, currently ${sortDir}ending` : ""}`} className="inline-flex items-center gap-1 hover:text-foreground" onClick={() => toggleSort("stage")}>
                      Stage <ArrowUpDown className="h-3 w-3" aria-hidden />
                    </button>
                  </th>
                  <th scope="col" className="text-left text-[10px] font-semibold text-muted-foreground uppercase tracking-wider px-3 py-2.5 hidden lg:table-cell">Type</th>
                  <th
                    scope="col"
                    aria-sort={sortBy === "nextAction" ? (sortDir === "asc" ? "ascending" : "descending") : "none"}
                    className="text-left text-[10px] font-semibold text-muted-foreground uppercase tracking-wider px-3 py-2.5"
                  >
                    <button type="button" aria-label={`Sort by next action${sortBy === "nextAction" ? `, currently ${sortDir}ending` : ""}`} className="inline-flex items-center gap-1 hover:text-foreground" onClick={() => toggleSort("nextAction")}>
                      Next <ArrowUpDown className="h-3 w-3" aria-hidden />
                    </button>
                  </th>
                  <th
                    scope="col"
                    aria-sort={sortBy === "lastTouch" ? (sortDir === "asc" ? "ascending" : "descending") : "none"}
                    className="text-left text-[10px] font-semibold text-muted-foreground uppercase tracking-wider px-3 py-2.5 hidden md:table-cell"
                  >
                    <button type="button" aria-label={`Sort by last touch${sortBy === "lastTouch" ? `, currently ${sortDir}ending` : ""}`} className="inline-flex items-center gap-1 hover:text-foreground" onClick={() => toggleSort("lastTouch")}>
                      Last <ArrowUpDown className="h-3 w-3" aria-hidden />
                    </button>
                  </th>
                  <th className="w-8" />
                </tr>
              </thead>
              <tbody>
                {sorted.map(contact => {
                  const overdue = contact.nextActionDate && contact.nextActionDate < today
                  const dealStage = stageByContact[contact.id]
                  return (
                    <tr
                      key={contact.id}
                      onClick={() => openContact(contact)}
                      tabIndex={0}
                      aria-label={`Open contact ${contact.name}`}
                      onKeyDown={e => {
                        if (e.target !== e.currentTarget) return
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault()
                          openContact(contact)
                        }
                      }}
                      className={`border-b border-border cursor-pointer hover:bg-secondary/40 ${
                        displayedContact?.id === contact.id ? "bg-primary/5 ring-1 ring-inset ring-primary/20" : ""
                      } ${overdue ? "bg-red-500/5" : ""}`}
                    >
                      <td className="px-3 sm:px-4 py-2.5">
                        <div className="flex items-center gap-2 min-w-0">
                          <CompanyLogo
                            domain={extractDomain(
                              typeof contact.metadata?.website === "string" && contact.metadata.website
                                ? contact.metadata.website
                                : contact.email
                            )}
                            fallback={contact.company || contact.name}
                            size={18}
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className="text-sm font-medium text-foreground truncate">{contact.name}</span>
                              {overdue && <AlertCircle className="h-3.5 w-3.5 text-red-400 shrink-0" />}
                            </div>
                            <div className="text-[11px] text-muted-foreground truncate">{contact.email || contact.title || "—"}</div>
                            <div className="text-[11px] text-muted-foreground truncate md:hidden">{contact.company || "—"}</div>
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-2.5 hidden md:table-cell">
                        <span className="text-xs text-foreground/90 truncate block max-w-[140px]">{contact.company || "—"}</span>
                      </td>
                      <td className="px-3 py-2.5 hidden sm:table-cell">
                        <span className="text-[11px] text-muted-foreground">{contact.workspace}</span>
                      </td>
                      <td className="px-3 py-2.5">
                        {dealStage ? (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-semibold uppercase tracking-wider bg-amber-500/15 text-amber-500 ring-1 ring-amber-500/30">
                            {dealStage}
                          </span>
                        ) : (
                          <span className="text-[11px] text-muted-foreground">—</span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 hidden lg:table-cell">
                        <div className="flex flex-col gap-0.5">
                          <span className="inline-flex w-fit items-center px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase tracking-wider bg-primary/10 text-primary ring-1 ring-primary/20">
                            {contact.contactType}
                          </span>
                          <span className={`inline-flex w-fit items-center px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase tracking-wider ${
                            contact.status === "active" ? "bg-emerald-500/15 text-emerald-400 ring-1 ring-emerald-500/30" :
                            "bg-secondary text-muted-foreground ring-1 ring-border"
                          }`}>
                            {contact.status}
                          </span>
                        </div>
                      </td>
                      <td className="px-3 py-2.5">
                        <div className={`text-xs truncate max-w-[140px] ${overdue ? "text-red-400 font-medium" : "text-foreground/85"}`}>
                          {contact.nextAction || "—"}
                        </div>
                        <div className={`text-[10px] tabular-nums ${overdue ? "text-red-400" : "text-muted-foreground"}`}>
                          {contact.nextActionDate || ""}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 hidden md:table-cell">
                        <span className="text-[11px] text-muted-foreground tabular-nums">{contact.lastActivityAt || "—"}</span>
                      </td>
                      <td className="px-2 py-2.5">
                        <ChevronRight className="h-4 w-4 text-muted-foreground" />
                      </td>
                    </tr>
                  )
                })}
                {!loading && !results.error && sorted.length === 0 && (
                  <tr><td colSpan={8} className="px-6 py-12 text-center text-sm text-muted-foreground">
                    <p className="font-medium text-foreground">{emptyState.title}</p>
                    <p className="mt-1">{emptyState.description}</p>
                    {emptyState.canClear && <button type="button" onClick={clearFilters} className="mt-3 underline text-primary">
                      {workspaceFilter === "all" ? "Clear search and filters" : "Clear search and filters in this workspace"}
                    </button>}
                  </td></tr>
                )}
              </tbody>
            </table>
            <div className="px-4 sm:px-6 py-2 border-t border-border/30 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <p className="text-[11px] text-muted-foreground">
                Search, filters and sort apply to all contacts. {loading ? "Loading…" : results.error ? (contacts.length ? `${contacts.length} matching contacts loaded · additional results unavailable.` : "Results unavailable.") : `${contacts.length} matching contacts loaded${hasMore ? " · more matches available" : ""}.`} Export includes loaded matches only.
              </p>
              {hasMore && (
                <button
                  onClick={loadMore}
                  disabled={loading}
                  className="shrink-0 px-4 py-2 text-xs font-medium rounded-lg bg-secondary/80 border border-border/50 text-muted-foreground hover:text-foreground hover:bg-secondary transition-all"
                >
                  Load more contacts
                </button>
              )}
            </div>
          </div>
        </div>

        {displayedContact && (
          <ContactDetail
            key={displayedContact.id}
            contact={displayedContact}
            onClose={() => { setSelectedContact(null); results.refresh() }}
            onDelete={async id => { await deleteContact(id); results.refresh() }}
            onLogActivity={c => setLogActivityContact(c)}
            onEdited={markEdited}
          />
        )}
      </div>
    </>
  )
}
