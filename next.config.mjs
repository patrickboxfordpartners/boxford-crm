/** @type {import('next').NextConfig} */
const nextConfig = {
  serverExternalPackages: ['playwright-core'],
  // playwright-core loads browsers.json at runtime; file tracing misses it, which
  // crashed /api/cron/prospecting-audit (and PDF generation) in production.
  outputFileTracingIncludes: {
    '/**': ['./node_modules/playwright-core/**/*'],
  },
  experimental: {
    serverActions: {
      bodySizeLimit: '15mb',
    },
  },
}

export default nextConfig
