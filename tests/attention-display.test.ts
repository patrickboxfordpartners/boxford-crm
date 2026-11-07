import test from "node:test"
import assert from "node:assert/strict"
import { attentionDate, validateAttentionPayload } from "../lib/attention-display.ts"
const empty = { coldDeals: [], viewedProposals: [], overdueTasks: [], unhandledInbox: [], unmatchedPayments: [], failedSources: [] }
test("validates healthy empty response", () => assert.doesNotThrow(() => validateAttentionPayload(empty)))
test("accepts partial failure but rejects missing source status", () => {
  assert.doesNotThrow(() => validateAttentionPayload({...empty, failedSources:["overdueTasks"]}))
  assert.throws(() => validateAttentionPayload({...empty, failedSources:undefined}))
  assert.throws(() => validateAttentionPayload({...empty, failedSources:["unknown"]}))
})
test("malformed queues do not masquerade as empty", () => {
  assert.throws(() => validateAttentionPayload({...empty, overdueTasks:null}))
})
test("calendar due date does not move to previous Pacific day", () => {
  assert.equal(attentionDate("2026-11-06"), "Nov 6, 2026")
})
test("timestamp dates use Pacific timezone and invalid dates stay honest", () => {
  assert.equal(attentionDate("2026-11-07T01:00:00Z"), "Nov 6, 2026")
  assert.equal(attentionDate("invalid"), "Date unavailable")
})
