import { type Contact } from "@/lib/crm-context"

export function exportCSV(contacts: Contact[]) {
  const headers = ["Name", "Email", "Phone", "Type", "Status", "Source", "Tags", "Next Action", "Next Action Date", "Last Activity", "GravitasIndex"]
  const rows = contacts.map(c => [
    c.name, c.email, c.phone, c.contactType, c.status, c.source,
    c.tags.join("; "), c.nextAction, c.nextActionDate, c.lastActivityAt, c.gravitasScore || "",
  ])
  const csv = [headers, ...rows].map(r => r.map(v => `"${(v || "").replace(/"/g, '""')}"`).join(",")).join("\n")
  const blob = new Blob([csv], { type: "text/csv" })
  const url = URL.createObjectURL(blob)
  const a = document.createElement("a")
  a.href = url; a.download = "contacts.csv"; a.click()
  URL.revokeObjectURL(url)
}
