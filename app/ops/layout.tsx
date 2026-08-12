import { auth } from '@clerk/nextjs/server'
import { redirect } from 'next/navigation'

export default async function OpsLayout({ children }: { children: React.ReactNode }) {
  const { userId } = await auth()
  if (!userId) redirect('/sign-in')

  return (
    <div className="min-h-screen bg-gray-950 text-gray-100">
      <header className="border-b border-gray-800 px-6 py-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <h1 className="text-lg font-semibold tracking-tight">Boxford Ops</h1>
            <span className="rounded bg-gray-800 px-2 py-0.5 text-xs text-gray-400">internal</span>
          </div>
          <nav className="flex items-center gap-4">
            <a href="/ops/dashboard" className="text-sm text-gray-500 hover:text-gray-300 transition-colors">
              Dashboard
            </a>
            <a href="/ops/analytics" className="text-sm text-gray-500 hover:text-gray-300 transition-colors">
              Analytics
            </a>
            <a href="/ops/content" className="text-sm text-gray-500 hover:text-gray-300 transition-colors">
              Content
            </a>
            <a href="/home" className="text-sm text-gray-500 hover:text-gray-300 transition-colors">
              Back to CRM
            </a>
          </nav>
        </div>
      </header>
      <main>{children}</main>
    </div>
  )
}
