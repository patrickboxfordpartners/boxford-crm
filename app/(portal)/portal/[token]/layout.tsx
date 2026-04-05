export default function PortalLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-white text-gray-900">
      <header className="border-b border-gray-200 px-6 py-4">
        <div className="max-w-3xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="text-lg font-semibold tracking-tight text-gray-900">Boxford Partners</span>
            <span className="rounded bg-gray-100 px-2 py-0.5 text-xs text-gray-500">client portal</span>
          </div>
        </div>
      </header>
      <main className="max-w-3xl mx-auto px-6 py-8">{children}</main>
      <footer className="border-t border-gray-200 px-6 py-4 mt-12">
        <div className="max-w-3xl mx-auto text-center text-xs text-gray-400">
          Boxford Partners &middot; Confidential
        </div>
      </footer>
    </div>
  )
}
