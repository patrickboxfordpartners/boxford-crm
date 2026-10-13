/**
 * Minimal RFC 4180 CSV parser.
 *
 * Handles quoted fields containing commas and newlines, doubled quotes inside
 * quoted fields, CRLF line endings, a UTF-8 BOM, and trailing blank lines.
 * Header names are lower-cased and spaces are turned into underscores so
 * "Contact Type" and "contact_type" both map to the same key.
 */

export function parseCSVRows(text: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let inQuotes = false
  let i = 0

  const src = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text

  while (i < src.length) {
    const ch = src[i]

    if (inQuotes) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          field += '"'
          i += 2
          continue
        }
        inQuotes = false
        i++
        continue
      }
      field += ch
      i++
      continue
    }

    if (ch === '"') {
      inQuotes = true
      i++
      continue
    }
    if (ch === ',') {
      row.push(field)
      field = ''
      i++
      continue
    }
    if (ch === '\r' || ch === '\n') {
      row.push(field)
      field = ''
      rows.push(row)
      row = []
      if (ch === '\r' && src[i + 1] === '\n') i++
      i++
      continue
    }
    field += ch
    i++
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field)
    rows.push(row)
  }

  // Drop rows that are entirely empty (e.g. trailing newline)
  return rows.filter(r => r.some(cell => cell.trim() !== ''))
}

export function normalizeHeader(header: string): string {
  return header.trim().toLowerCase().replace(/\s+/g, '_')
}

/** Parse CSV text into objects keyed by normalized header. */
export function parseCSV(text: string): Record<string, string>[] {
  const rows = parseCSVRows(text)
  if (rows.length < 2) return []

  const headers = rows[0].map(normalizeHeader)
  return rows.slice(1).map(cells => {
    const obj: Record<string, string> = {}
    headers.forEach((h, idx) => {
      if (!h) return
      obj[h] = (cells[idx] ?? '').trim()
    })
    return obj
  })
}
