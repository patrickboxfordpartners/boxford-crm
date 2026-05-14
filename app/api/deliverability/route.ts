import { NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'

export const dynamic = 'force-dynamic'

const PM_TOKEN = process.env.POSTMARK_API_KEY
const PM_BASE = 'https://api.postmarkapp.com'

function pmHeaders() {
  return {
    'X-Postmark-Server-Token': PM_TOKEN!,
    'Accept': 'application/json',
  }
}

function dateRange(days: number) {
  const to = new Date()
  const from = new Date()
  from.setDate(from.getDate() - days)
  return {
    fromdate: from.toISOString().split('T')[0],
    todate: to.toISOString().split('T')[0],
  }
}

async function pmFetch(path: string, params: Record<string, string>) {
  const qs = new URLSearchParams(params).toString()
  const res = await fetch(`${PM_BASE}${path}?${qs}`, { headers: pmHeaders() })
  if (!res.ok) throw new Error(`Postmark ${path} → ${res.status}`)
  return res.json()
}

export async function GET() {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!PM_TOKEN) return NextResponse.json({ error: 'POSTMARK_API_KEY not configured' }, { status: 500 })

  try {
    const range30 = dateRange(30)
    const range7  = dateRange(7)

    const [stats30, stats7, bounces30, opens30, server] = await Promise.all([
      pmFetch('/stats/outbound', range30),
      pmFetch('/stats/outbound', range7),
      pmFetch('/stats/outbound/bounces', range30),
      pmFetch('/stats/outbound/opens', range30),
      fetch(`${PM_BASE}/server`, { headers: pmHeaders() }).then(r => r.json()),
    ])

    // Health scoring: 0-100
    const bounceRate: number   = stats30.BounceRate ?? 0
    const spamRate: number     = stats30.SpamComplaintsRate ?? 0
    const sent30: number       = stats30.Sent ?? 0
    const openRate: number     = sent30 > 0 ? ((stats30.UniqueOpens ?? 0) / sent30) * 100 : 0

    // Score components (each 0-100, weighted)
    const bounceScore  = bounceRate < 2 ? 100 : bounceRate < 5 ? 75 : bounceRate < 10 ? 40 : 0
    const spamScore    = spamRate === 0 ? 100 : spamRate < 0.1 ? 75 : spamRate < 0.5 ? 30 : 0
    const volumeScore  = sent30 > 0 ? 100 : 50
    const overallScore = Math.round(bounceScore * 0.5 + spamScore * 0.4 + volumeScore * 0.1)

    let healthStatus: 'excellent' | 'good' | 'warning' | 'critical'
    if (overallScore >= 90) healthStatus = 'excellent'
    else if (overallScore >= 70) healthStatus = 'good'
    else if (overallScore >= 40) healthStatus = 'warning'
    else healthStatus = 'critical'

    // Daily opens series for sparkline
    const opensByDay: Record<string, number> = {}
    for (const d of (opens30.Days ?? [])) {
      opensByDay[d.Date] = d.Opens ?? 0
    }
    const bouncesByDay: Record<string, number> = {}
    for (const d of (bounces30.Days ?? [])) {
      bouncesByDay[d.Date] = (d.HardBounce ?? 0) + (d.SoftBounce ?? 0) + (d.Transient ?? 0)
    }

    // Build last-14-day daily series
    const daily: { date: string; opens: number; bounces: number }[] = []
    for (let i = 13; i >= 0; i--) {
      const d = new Date()
      d.setDate(d.getDate() - i)
      const key = d.toISOString().split('T')[0]
      daily.push({ date: key, opens: opensByDay[key] ?? 0, bounces: bouncesByDay[key] ?? 0 })
    }

    return NextResponse.json({
      health: {
        score: overallScore,
        status: healthStatus,
      },
      server: {
        name: server.Name,
        deliveryType: server.DeliveryType,
        inboundDomain: server.InboundDomain,
        trackOpens: server.TrackOpens,
        trackLinks: server.TrackLinks,
      },
      last30: {
        sent: stats30.Sent ?? 0,
        bounced: stats30.Bounced ?? 0,
        bounceRate: Math.round(bounceRate * 10) / 10,
        spamComplaints: stats30.SpamComplaints ?? 0,
        spamRate: Math.round(spamRate * 100) / 100,
        opens: stats30.Opens ?? 0,
        uniqueOpens: stats30.UniqueOpens ?? 0,
        openRate: Math.round(openRate * 10) / 10,
        clicks: stats30.TotalClicks ?? 0,
        smtpErrors: stats30.SMTPApiErrors ?? 0,
      },
      last7: {
        sent: stats7.Sent ?? 0,
        bounced: stats7.Bounced ?? 0,
        bounceRate: Math.round((stats7.BounceRate ?? 0) * 10) / 10,
        opens: stats7.Opens ?? 0,
        uniqueOpens: stats7.UniqueOpens ?? 0,
      },
      daily,
    })
  } catch (error) {
    console.error('GET /api/deliverability error:', error)
    return NextResponse.json({ error: 'Failed to fetch deliverability data' }, { status: 500 })
  }
}
