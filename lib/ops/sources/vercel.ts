import type { SourceResult } from '@/types/ops'

const VERCEL_API = 'https://api.vercel.com'

interface DeploymentInfo {
  state: string
  createdAt: string
  url?: string
}

const PROJECTS = [
  { slug: 'boxford-crm', name: 'Boxford CRM' },
  { slug: 'home-harmony-anne-metthe', name: 'Anne Metthe Site' },
  { slug: 'v0-initialcrm', name: 'Realty CRM' },
  { slug: 'reviewsniper', name: 'ReviewSniper' },
  { slug: 'boxfordsite', name: 'Boxford Site' },
  { slug: 'market-signals', name: 'Market Signals' },
  { slug: 'roundtaible-debates', name: 'RoundtAIble' },
  { slug: 'unified-mortgage-hub', name: 'LoanHub OS' },
]

export { PROJECTS as VERCEL_PROJECTS }

export async function fetchVercelDeployments(): Promise<SourceResult<Record<string, DeploymentInfo>>> {
  const token = process.env.VERCEL_TOKEN
  if (!token) return { status: 'error', error: 'VERCEL_TOKEN not set' }

  try {
    const results: Record<string, DeploymentInfo> = {}

    const fetches = PROJECTS.map(async (project) => {
      try {
        const res = await fetch(
          `${VERCEL_API}/v6/deployments?projectId=${project.slug}&limit=1&state=READY,ERROR,BUILDING`,
          { headers: { Authorization: `Bearer ${token}` } }
        )
        if (!res.ok) {
          // Try by name instead of ID
          const res2 = await fetch(
            `${VERCEL_API}/v6/deployments?app=${project.slug}&limit=1`,
            { headers: { Authorization: `Bearer ${token}` } }
          )
          if (!res2.ok) {
            results[project.slug] = { state: 'unknown', createdAt: '' }
            return
          }
          const data2 = await res2.json()
          const d = data2.deployments?.[0]
          if (d) {
            results[project.slug] = {
              state: d.state || d.readyState || 'unknown',
              createdAt: d.createdAt ? new Date(d.createdAt).toISOString() : '',
              url: d.url ? `https://${d.url}` : undefined,
            }
          } else {
            results[project.slug] = { state: 'unknown', createdAt: '' }
          }
          return
        }
        const data = await res.json()
        const d = data.deployments?.[0]
        if (d) {
          results[project.slug] = {
            state: d.state || d.readyState || 'unknown',
            createdAt: d.createdAt ? new Date(d.createdAt).toISOString() : '',
            url: d.url ? `https://${d.url}` : undefined,
          }
        } else {
          results[project.slug] = { state: 'unknown', createdAt: '' }
        }
      } catch {
        results[project.slug] = { state: 'unknown', createdAt: '' }
      }
    })

    await Promise.allSettled(fetches)
    return { status: 'ok', data: results }
  } catch (e) {
    return { status: 'error', error: e instanceof Error ? e.message : 'Vercel fetch failed' }
  }
}
