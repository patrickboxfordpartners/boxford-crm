interface EnrichmentResult {
  contactName: string | null
  contactEmail: string | null
  contactTitle: string | null
  contactLinkedin: string | null
  source: 'hunter' | 'apollo' | null
}

export async function enrichProspect(domain: string, companyName: string): Promise<EnrichmentResult> {
  const hunterResult = await tryHunter(domain)
  if (hunterResult.contactEmail) return hunterResult

  const apolloResult = await tryApollo(domain, companyName)
  if (apolloResult.contactEmail) return apolloResult

  return { contactName: null, contactEmail: null, contactTitle: null, contactLinkedin: null, source: null }
}

async function tryHunter(domain: string): Promise<EnrichmentResult> {
  const apiKey = process.env.HUNTER_API_KEY
  if (!apiKey) return { contactName: null, contactEmail: null, contactTitle: null, contactLinkedin: null, source: null }

  try {
    const res = await fetch(
      `https://api.hunter.io/v2/domain-search?domain=${encodeURIComponent(domain)}&api_key=${apiKey}&limit=5&type=personal`,
      { signal: AbortSignal.timeout(10000) }
    )

    if (!res.ok) return { contactName: null, contactEmail: null, contactTitle: null, contactLinkedin: null, source: null }

    const data = await res.json()
    const emails = data.data?.emails || []

    const decisionMaker = emails.find((e: { position?: string }) =>
      /owner|founder|ceo|president|director|manager|head|vp|partner/i.test(e.position || '')
    ) || emails[0]

    if (!decisionMaker) return { contactName: null, contactEmail: null, contactTitle: null, contactLinkedin: null, source: null }

    return {
      contactName: [decisionMaker.first_name, decisionMaker.last_name].filter(Boolean).join(' ') || null,
      contactEmail: decisionMaker.value || null,
      contactTitle: decisionMaker.position || null,
      contactLinkedin: decisionMaker.linkedin || null,
      source: 'hunter',
    }
  } catch {
    return { contactName: null, contactEmail: null, contactTitle: null, contactLinkedin: null, source: null }
  }
}

async function tryApollo(domain: string, companyName: string): Promise<EnrichmentResult> {
  const apiKey = process.env.APOLLO_API_KEY
  if (!apiKey) return { contactName: null, contactEmail: null, contactTitle: null, contactLinkedin: null, source: null }

  try {
    const res = await fetch('https://api.apollo.io/v1/mixed_people/search', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-cache', 'X-Api-Key': apiKey },
      body: JSON.stringify({
        q_organization_domains: domain,
        page: 1,
        per_page: 5,
        person_seniorities: ['owner', 'founder', 'c_suite', 'vp', 'director', 'manager'],
      }),
      signal: AbortSignal.timeout(10000),
    })

    if (!res.ok) return { contactName: null, contactEmail: null, contactTitle: null, contactLinkedin: null, source: null }

    const data = await res.json()
    const people = data.people || []
    const person = people[0]

    if (!person) return { contactName: null, contactEmail: null, contactTitle: null, contactLinkedin: null, source: null }

    return {
      contactName: person.name || null,
      contactEmail: person.email || null,
      contactTitle: person.title || null,
      contactLinkedin: person.linkedin_url || null,
      source: 'apollo',
    }
  } catch {
    return { contactName: null, contactEmail: null, contactTitle: null, contactLinkedin: null, source: null }
  }
}
