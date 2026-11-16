import { clerkMiddleware, createRouteMatcher } from '@clerk/nextjs/server'

const isPublicRoute = createRouteMatcher([
  '/',
  '/sign-in(.*)',
  '/sign-up(.*)',
  '/portal/(.*)',        // client portal — token-based auth handled in route
  '/proposals/(.*)',     // proposal documents — shareable links
  '/api/unsubscribe',    // email opt-out — must work without a login, authenticated by signed token
  '/api/proposals/deposit', // deposit checkout — client-facing
  '/api/proposals/view/(.*)', // view tracking — client-facing redirect
  '/api/proposals/final-payment', // final payment — client-facing
  '/api/proposals/retainer', // retainer checkout — client-facing
  '/api/cron/(.*)', // Vercel cron jobs
  '/api/admin/(.*)', // admin endpoints with secret auth
  '/api/leads(.*)',      // called externally with x-api-key
  '/api/intake(.*)',     // called externally with x-integration-key
  '/api/workspaces(.*)', // called from the app before auth session is established
  '/api/agents(.*)',     // agent orchestration APIs with x-api-key auth
  '/api/webhooks(.*)',   // webhook endpoints with x-api-key auth
  '/api/inngest',        // Inngest serve endpoint — verified via signing key
  '/api/internal',       // server-to-server internal API — X-Internal-Key auth
])

export default clerkMiddleware(async (auth, request) => {
  if (!isPublicRoute(request)) {
    await auth.protect()
  }
})

export const config = {
  matcher: [
    '/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)',
    '/(api|trpc)(.*)',
  ],
}
