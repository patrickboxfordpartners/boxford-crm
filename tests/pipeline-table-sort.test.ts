import assert from 'node:assert/strict'
import test from 'node:test'
import { nextPipelineTableSort, sortPipelineTableRows } from '../lib/pipeline-table-sort.ts'

const stages = ['lead', 'qualified', 'proposal', 'negotiation', 'closed', 'lost']
const rows = [
  { id: 'c', contactName: 'Cara', dealName: 'C', stage: 'proposal', dealValue: 10, nextAction: 'Call', lastTouch: '2026-11-01' },
  { id: 'a', contactName: 'Ada', dealName: null, stage: 'lead', dealValue: null, nextAction: null, lastTouch: '' },
  { id: 'b', contactName: 'Bea', dealName: 'B', stage: 'qualified', dealValue: 50, nextAction: 'Email', lastTouch: '2026-11-08' },
]

test('sorts by deal name with missing values last and stable id tiebreak', () => {
  const sorted = sortPipelineTableRows(rows, 'deal', 'asc', stages)
  assert.deepEqual(sorted.map(r => r.id), ['a', 'b', 'c'])
})

test('sorts by pipeline stage order, not alphabetically', () => {
  const sorted = sortPipelineTableRows(rows, 'stage', 'asc', stages)
  assert.deepEqual(sorted.map(r => r.stage), ['lead', 'qualified', 'proposal'])
})

test('value desc puts highest first and missing last', () => {
  const sorted = sortPipelineTableRows(rows, 'value', 'desc', stages)
  assert.deepEqual(sorted.map(r => r.id), ['b', 'c', 'a'])
})

test('lastTouch can use an activity map override', () => {
  const sorted = sortPipelineTableRows(rows, 'lastTouch', 'desc', stages, { a: '2026-11-09', b: '2026-11-08', c: '2026-11-01' })
  assert.deepEqual(sorted.map(r => r.id), ['a', 'b', 'c'])
})

test('toggle flips direction; new fields pick a sensible default', () => {
  assert.deepEqual(nextPipelineTableSort('deal', 'asc', 'deal'), { field: 'deal', dir: 'desc' })
  assert.deepEqual(nextPipelineTableSort('deal', 'asc', 'value'), { field: 'value', dir: 'desc' })
  assert.deepEqual(nextPipelineTableSort('value', 'desc', 'stage'), { field: 'stage', dir: 'asc' })
})
