import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { analyzeSite } from '@/lib/site-analyzer'

export const dynamic = 'force-dynamic'
export const maxDuration = 30

export async function POST(request: NextRequest) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { url, urls } = await request.json()

  if (urls && Array.isArray(urls)) {
    const results = await Promise.allSettled(
      urls.map((u: string) => analyzeSite(u.startsWith('http') ? u : `https://${u}`))
    )
    const analyses = results.map((r, i) => ({
      url: urls[i],
      ...(r.status === 'fulfilled' ? { analysis: r.value } : { error: r.reason?.message || 'Failed' }),
    }))
    return NextResponse.json({ analyses })
  }

  if (!url) {
    return NextResponse.json({ error: 'url or urls[] required' }, { status: 400 })
  }

  const fullUrl = url.startsWith('http') ? url : `https://${url}`
  const analysis = await analyzeSite(fullUrl)
  return NextResponse.json(analysis)
}
