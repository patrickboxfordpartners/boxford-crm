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
