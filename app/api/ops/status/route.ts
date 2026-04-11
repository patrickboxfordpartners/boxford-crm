import { NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import type { ProductStatus, OpsStatusResponse } from '@/types/ops'
import { fetchVercelDeployments, VERCEL_PROJECTS } from '@/lib/ops/sources/vercel'
import { fetchCrmMetrics } from '@/lib/ops/sources/neon-crm'
import { fetchRealtyCrmMetrics } from '@/lib/ops/sources/neon-realty'
import { fetchMailMetrics } from '@/lib/ops/sources/supabase-mail'
import { fetchSignalsMetrics } from '@/lib/ops/sources/supabase-signals'
import { fetchReviewSniperMetrics } from '@/lib/ops/sources/supabase-reviewsniper'
import { fetchStripeMetrics } from '@/lib/ops/sources/stripe'

export const dynamic = 'force-dynamic'

function deployStateToStatus(state: string): ProductStatus['status'] {
  if (state === 'READY') return 'healthy'
  if (state === 'BUILDING' || state === 'QUEUED') return 'degraded'
  if (state === 'ERROR' || state === 'CANCELED') return 'down'
  return 'unknown'
}

export async function GET() {
  const { userId } = await auth()
  if (!userId) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const [deploys, crm, realty, mail, signals, reviewsniper, stripe] = await Promise.allSettled([
    fetchVercelDeployments(),
    fetchCrmMetrics(),
    fetchRealtyCrmMetrics(),
    fetchMailMetrics(),
    fetchSignalsMetrics(),
    fetchReviewSniperMetrics(),
    fetchStripeMetrics(),
  ])

  // Debug logging
  console.log('[OPS] Vercel:', deploys.status, deploys.status === 'fulfilled' ? deploys.value : null)
  console.log('[OPS] CRM:', crm.status, crm.status === 'fulfilled' ? crm.value : null)
  console.log('[OPS] ReviewSniper:', reviewsniper.status, reviewsniper.status === 'fulfilled' ? reviewsniper.value : null)

  const deployData = deploys.status === 'fulfilled' && deploys.value.status === 'ok'
    ? deploys.value.data ?? {}
    : {}

  const products: ProductStatus[] = VERCEL_PROJECTS.map((project) => {
    const deploy = deployData[project.slug]
    const base: ProductStatus = {
      name: project.name,
      slug: project.slug,
      status: deploy ? deployStateToStatus(deploy.state) : 'unknown',
      metrics: {},
      lastDeploy: deploy ? {
        state: deploy.state,
        createdAt: deploy.createdAt,
        url: deploy.url,
      } : undefined,
    }

    // Attach source-specific metrics
    if (project.slug === 'boxford-crm' && crm.status === 'fulfilled' && crm.value.status === 'ok') {
      base.metrics = crm.value.data as unknown as Record<string, number>
    } else if (project.slug === 'boxford-crm' && crm.status === 'fulfilled' && crm.value.status === 'error') {
      base.error = crm.value.error
    }

    if (project.slug === 'v0-initialcrm' && realty.status === 'fulfilled' && realty.value.status === 'ok') {
      base.metrics = realty.value.data as unknown as Record<string, number>
    } else if (project.slug === 'v0-initialcrm' && realty.status === 'fulfilled' && realty.value.status === 'error') {
      base.error = realty.value.error
    }

    if (project.slug === 'reviewsniper' && reviewsniper.status === 'fulfilled' && reviewsniper.value.status === 'ok') {
      base.metrics = reviewsniper.value.data as unknown as Record<string, number>
    }

    if (project.slug === 'market-signals' && signals.status === 'fulfilled' && signals.value.status === 'ok') {
      base.metrics = signals.value.data as unknown as Record<string, number>
    }

    return base
  })

  // Add mailBOXFORD as a standalone product (not a Vercel project in the list, or map to existing)
  if (mail.status === 'fulfilled' && mail.value.status === 'ok') {
    const existing = products.find(p => p.slug === 'boxford-crm')
    if (existing) {
      // Attach mail metrics alongside CRM metrics
      existing.metrics = {
        ...existing.metrics,
        mailTotal: mail.value.data!.totalEmails,
        mailUnread: mail.value.data!.unreadEmails,
        mailThisWeek: mail.value.data!.emailsThisWeek,
      }
    }
  }

  const revenue = stripe.status === 'fulfilled' && stripe.value.status === 'ok'
    ? { mrr: stripe.value.data!.mrr, currency: stripe.value.data!.currency }
    : undefined

  const response: OpsStatusResponse = {
    timestamp: new Date().toISOString(),
    products,
    revenue,
  }

  return NextResponse.json(response)
}
