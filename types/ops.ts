export interface ProductStatus {
  name: string
  slug: string
  status: 'healthy' | 'degraded' | 'down' | 'unknown'
  metrics: Record<string, number | string | null>
  lastDeploy?: {
    state: string
    createdAt: string
    url?: string
  }
  sparkline?: number[] // 7-day lead counts for chart
  error?: string
}

export interface OpsStatusResponse {
  timestamp: string
  products: ProductStatus[]
  revenue?: {
    mrr: number
    currency: string
  }
}

export interface SourceResult<T = Record<string, number | string | null>> {
  status: 'ok' | 'error'
  data?: T
  error?: string
}

// Data source specific types

export interface VercelDeployment {
  uid: string
  name: string
  url: string
  created: number
  state: 'BUILDING' | 'ERROR' | 'INITIALIZING' | 'QUEUED' | 'READY' | 'CANCELED'
  ready: number
}

export interface LeadTimeSeriesRow {
  date: string
  count: number
}

export interface SupabaseMetrics {
  total_emails?: number
  unread_count?: number
  leads_7d?: number
  [key: string]: number | undefined
}

export interface StripeMetrics {
  mrr: number
  active_subscriptions: number
  churned_30d: number
}
