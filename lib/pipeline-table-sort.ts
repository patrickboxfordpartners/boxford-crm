export type PipelineTableSortField = 'deal' | 'stage' | 'value' | 'nextAction' | 'lastTouch'
export type PipelineTableSortDir = 'asc' | 'desc'

export type PipelineTableSortable = {
  id: string
  contactName: string
  dealName?: string | null
  stage: string
  dealValue: number | null
  nextAction?: string | null
  lastTouch?: string | null
}

/** Stable client-side table order. Missing values sort last in both directions. */
export function sortPipelineTableRows<T extends PipelineTableSortable>(
  rows: T[],
  field: PipelineTableSortField,
  dir: PipelineTableSortDir,
  stageOrder: string[],
  lastTouchByContact: Record<string, string | undefined> = {},
): T[] {
  const asc = dir === 'asc'
  const stageRank = (stage: string) => {
    const i = stageOrder.indexOf(stage)
    return i === -1 ? null : i
  }
  const ordered = (av: string | number | null | undefined, bv: string | number | null | undefined, cmp: (a: string | number, b: string | number) => number) => {
    const aMissing = av == null || av === ''
    const bMissing = bv == null || bv === ''
    if (aMissing && bMissing) return 0
    if (aMissing) return 1
    if (bMissing) return -1
    const c = cmp(av as string | number, bv as string | number)
    return asc ? c : -c
  }

  return rows.slice().sort((a, b) => {
    let cmp = 0
    if (field === 'deal') {
      cmp = ordered(a.contactName, b.contactName, (x, y) => String(x).localeCompare(String(y)))
      if (cmp === 0) cmp = ordered(a.dealName || null, b.dealName || null, (x, y) => String(x).localeCompare(String(y)))
    } else if (field === 'stage') {
      cmp = ordered(stageRank(a.stage), stageRank(b.stage), (x, y) => Number(x) - Number(y))
    } else if (field === 'value') {
      cmp = ordered(a.dealValue, b.dealValue, (x, y) => Number(x) - Number(y))
    } else if (field === 'nextAction') {
      cmp = ordered(a.nextAction || null, b.nextAction || null, (x, y) => String(x).localeCompare(String(y)))
    } else if (field === 'lastTouch') {
      const aTouch = lastTouchByContact[a.id] || a.lastTouch || null
      const bTouch = lastTouchByContact[b.id] || b.lastTouch || null
      cmp = ordered(aTouch, bTouch, (x, y) => String(x).localeCompare(String(y)))
    }
    if (cmp !== 0) return cmp
    return a.id.localeCompare(b.id)
  })
}

export function nextPipelineTableSort(
  currentField: PipelineTableSortField,
  currentDir: PipelineTableSortDir,
  nextField: PipelineTableSortField,
): { field: PipelineTableSortField; dir: PipelineTableSortDir } {
  if (currentField === nextField) return { field: nextField, dir: currentDir === 'asc' ? 'desc' : 'asc' }
  // Value and last touch default newest/highest first; textual fields ascend.
  if (nextField === 'value' || nextField === 'lastTouch') return { field: nextField, dir: 'desc' }
  return { field: nextField, dir: 'asc' }
}
