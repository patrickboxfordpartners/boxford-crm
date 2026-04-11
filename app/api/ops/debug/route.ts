import { NextResponse } from 'next/server'
import { fetchVercelDeployments } from '@/lib/ops/sources/vercel'
import { fetchCrmMetrics } from '@/lib/ops/sources/neon-crm'
import { fetchReviewSniperMetrics } from '@/lib/ops/sources/supabase-reviewsniper'

export async function GET() {
  const [vercel, crm, reviewsniper] = await Promise.allSettled([
    fetchVercelDeployments(),
    fetchCrmMetrics(),
    fetchReviewSniperMetrics(),
  ])

  return NextResponse.json({
    vercel: vercel.status === 'fulfilled' ? vercel.value : { status: 'rejected', reason: vercel.reason },
    crm: crm.status === 'fulfilled' ? crm.value : { status: 'rejected', reason: crm.reason },
    reviewsniper: reviewsniper.status === 'fulfilled' ? reviewsniper.value : { status: 'rejected', reason: reviewsniper.reason },
  }, { status: 200 })
}
