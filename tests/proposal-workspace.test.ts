import { test } from "node:test"
import assert from "node:assert/strict"
import { loadProposalWorkspace } from "../lib/proposal-workspace.ts"

function mock(responses: Array<{ status?: number; body: unknown }>) {
  const urls: string[] = []
  const request = (async (url: string) => {
    urls.push(url)
    const next = responses.shift()!
    return new Response(JSON.stringify(next.body), { status: next.status || 200 })
  }) as typeof fetch
  return { request, urls }
}
test("resolves exact proposal outside capped list", async () => {
  const m = mock([{body:{proposals:[]}},{body:{proposal:{id:"old",contact_id:"c"}}}])
  const rows = await loadProposalWorkspace(m.request,null,"old")
  assert.equal(rows[0].id,"old")
  assert.deepEqual(m.urls,["/api/proposals","/api/proposals?id=old"])
})
test("does not duplicate an exact record already loaded", async () => {
  const m = mock([{body:{proposals:[{id:"p",contact_id:"c"}]}}])
  assert.equal((await loadProposalWorkspace(m.request,"c","p")).length,1)
  assert.equal(m.urls.length,1)
})
test("keeps base list when exact record is cross-contact", async () => {
  const m = mock([{body:{proposals:[{id:"kept",contact_id:"c"}]}},{body:{proposal:{id:"p",contact_id:"other"}}}])
  const rows = await loadProposalWorkspace(m.request,"c","p")
  assert.deepEqual(rows.map(r => r.id), ["kept"])
})
test("rejects load failure rather than claiming empty", async () => {
  const m = mock([{status:500,body:{error:"failed"}}])
  await assert.rejects(loadProposalWorkspace(m.request,null,null))
})
test("keeps base list when exact record is missing", async () => {
  const m = mock([{body:{proposals:[{id:"kept",contact_id:null}]}},{status:404,body:{error:"missing"}}])
  const rows = await loadProposalWorkspace(m.request,null,"missing")
  assert.deepEqual(rows.map(r => r.id), ["kept"])
})

test("rejects malformed list rather than claiming empty", async () => {
  const m = mock([{body:{unexpected:[]}}])
  await assert.rejects(loadProposalWorkspace(m.request,null,null))
})
test("encodes contact identifiers in scoped list requests", async () => {
  const m = mock([{body:{proposals:[]}}])
  await loadProposalWorkspace(m.request,"contact&other=value",null)
  assert.deepEqual(m.urls,["/api/proposals?contact_id=contact%26other%3Dvalue"])
})
