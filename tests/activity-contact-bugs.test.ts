import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import { activityContactId, activityLogBody, activityWorkspace } from '../lib/activity-request'
import { nextActionDatePatch } from '../lib/contact-fields'
import {
  BOARD_STAGES,
  isBoardStage,
  nextStageForActivity,
} from '../lib/pipeline-stage'
import { resolveSdrTarget, sdrPushResult } from '../lib/sdr-push'

describe('pipeline stage gates', () => {
  it('moves a lead to qualified on a meeting, which the board can show', () => {
    const next = nextStageForActivity('meeting', 'lead')
    assert.equal(next, 'qualified')
    assert.equal(isBoardStage(next!), true)
  })

  it('moves a lead on the first email only', () => {
    assert.equal(nextStageForActivity('email', 'lead', { emailCountIncludingCurrent: 1 }), 'qualified')
    assert.equal(nextStageForActivity('email', 'lead', { emailCountIncludingCurrent: 0 }), 'qualified')
    assert.equal(nextStageForActivity('email', 'lead', { emailCountIncludingCurrent: 2 }), null)
    assert.equal(nextStageForActivity('email', 'lead', { emailCountIncludingCurrent: 4 }), null)
    assert.equal(nextStageForActivity('email', 'lead'), null)
  })

  it('does not advance later stages or other activity types onto a hidden stage', () => {
    const types = ['meeting', 'email', 'call', 'note']
    const stages = ['lead', 'qualified', 'discovery', 'proposal', 'negotiation', 'closed', 'lost']
    for (const type of types) {
      for (const stage of stages) {
        for (const count of [0, 1, 2, 5]) {
          const next = nextStageForActivity(type, stage, { emailCountIncludingCurrent: count })
          assert.notEqual(next, 'discovery')
          if (next) assert.ok(BOARD_STAGES.includes(next))
        }
      }
    }
  })

  it('puts a deal already stuck on discovery onto a visible column after a meeting', () => {
    assert.equal(nextStageForActivity('meeting', 'discovery'), 'proposal')
  })
})

describe('activity payload', () => {
  it('reads contact_id and the camelCase contactId the scratchpad used to send', () => {
    assert.equal(activityContactId({ contact_id: 'abc' }), 'abc')
    assert.equal(activityContactId({ contactId: 'abc' }), 'abc')
    assert.equal(activityContactId({ contact_id: ' snake ', contactId: 'other' }), 'snake')
    assert.equal(activityContactId({ contactId: '  ' }), null)
    assert.equal(activityContactId({}), null)
    assert.equal(activityContactId(null), null)
  })

  it('logs activities with contact_id and the contact workspace', () => {
    const body = activityLogBody({
      contactId: 'abc',
      type: 'note',
      description: 'Called back',
      workspace: 'Consulting',
    })
    assert.equal(body.contact_id, 'abc')
    assert.equal(Object.prototype.hasOwnProperty.call(body, 'contactId'), false)
    assert.equal(body.workspace, 'Consulting')
    assert.equal(activityContactId(body), 'abc')
  })

  it('uses the contact workspace when the request omits it', () => {
    assert.equal(activityWorkspace(undefined, 'Product'), 'Product')
    assert.equal(activityWorkspace('', 'GravitasIndex'), 'GravitasIndex')
    assert.equal(activityWorkspace('Consulting', 'Product'), 'Consulting')
    assert.equal(activityWorkspace(undefined, undefined), 'Real Estate')
    assert.equal(activityWorkspace('Not A Workspace', 'Consulting'), 'Consulting')
  })
})

describe('next action date', () => {
  it('treats a cleared date as an explicit null and leaves an omitted date alone', () => {
    assert.deepEqual(nextActionDatePatch({}), { provided: false, value: null })
    assert.deepEqual(nextActionDatePatch({ name: 'Ada' }), { provided: false, value: null })
    assert.deepEqual(nextActionDatePatch({ nextActionDate: '' }), { provided: true, value: null })
    assert.deepEqual(nextActionDatePatch({ nextActionDate: '   ' }), { provided: true, value: null })
    assert.deepEqual(nextActionDatePatch({ nextActionDate: null }), { provided: true, value: null })
    assert.deepEqual(nextActionDatePatch({ nextActionDate: '2026-10-12' }), {
      provided: true,
      value: '2026-10-12',
    })
  })
})

describe('push to SDR', () => {
  it('does not say the pipeline was notified when the API key is missing', () => {
    const target = resolveSdrTarget({ url: undefined, key: '  ' })
    assert.equal(target.url, 'https://aggressive-sdr.vercel.app')
    assert.equal(target.key, null)
    const result = sdrPushResult({ keyPresent: false })
    assert.equal(result.success, false)
    assert.equal(result.status, 503)
    assert.equal(result.note.includes('notified'), false)
  })

  it('does not report success for a failed or non-2xx call', () => {
    const network = sdrPushResult({ keyPresent: true, networkError: true })
    assert.equal(network.success, false)
    assert.equal(network.note.includes('notified'), false)

    const rejected = sdrPushResult({ keyPresent: true, httpStatus: 500 })
    assert.equal(rejected.success, false)
    assert.equal(rejected.note.includes('notified'), false)
  })

  it('says notified only after a 2xx response', () => {
    const ok = sdrPushResult({ keyPresent: true, httpStatus: 201 })
    assert.equal(ok.success, true)
    assert.equal(ok.note, 'SDR pipeline notified')
    assert.equal(ok.activity.includes('pushed'), true)
  })
})

describe('call sites use the fixed helpers', () => {
  const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8')

  it('logs activities with contact_id, the contact workspace, and a board stage', () => {
    const route = read('../app/api/activities/route.ts')
    const actions = read('../lib/auto-actions.ts')
    const detail = read('../components/contacts/contact-detail.tsx')
    const context = read('../lib/crm-context.tsx')

    assert.match(route, /activityContactId/)
    assert.match(route, /activityWorkspace/)
    assert.doesNotMatch(route, /workspace \|\| 'Real Estate'/)
    assert.match(route, /activityTypeMayAdvance/)
    assert.match(actions, /nextStageForActivity/)
    assert.doesNotMatch(actions, /lead: 'discovery'/)
    assert.match(detail, /activityLogBody/)
    assert.doesNotMatch(detail, /contactId: contact\.id, type: 'note', description/)
    assert.match(context, /activityLogBody/)
    assert.match(context, /if \(!res\.ok\) return false/)
  })

  it('clears next_action_date only when that field was sent', () => {
    const route = read('../app/api/contacts/route.ts')
    assert.match(route, /nextActionDatePatch/)
    assert.match(route, /WHEN \$\{nextActionDate\.provided\}/)
    assert.doesNotMatch(route, /COALESCE\(\$\{f\.nextActionDate/)
  })

  it('awaits the SDR push and does not treat a missing key as notified', () => {
    const route = read('../app/api/contacts/push-to-sdr/route.ts')
    assert.match(route, /await fetch/)
    assert.match(route, /sdrPushResult/)
    assert.doesNotMatch(route, /SDR_API_URL \? 'SDR pipeline notified'/)
    assert.match(read('../components/contacts/contact-detail.tsx'), /data\.success === false/)
    assert.match(read('../components/settings-view.tsx'), /BOARD_STAGES/)
  })
})
