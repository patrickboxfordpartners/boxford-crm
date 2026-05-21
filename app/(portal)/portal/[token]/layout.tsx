export default function PortalLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen" style={{ backgroundColor: '#f8f9fb', color: '#0f172a' }}>
      <header style={{ backgroundColor: '#ffffff', borderBottom: '1px solid #e2e8f0' }}>
        <div className="max-w-4xl mx-auto px-8 py-5 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div
              className="h-8 w-8 rounded flex items-center justify-center text-white text-sm font-bold"
              style={{ backgroundColor: '#1e3a5f' }}
            >
              B
            </div>
            <div>
              <span className="text-sm font-semibold tracking-tight" style={{ color: '#0f172a' }}>
                Boxford Partners
              </span>
              <span
                className="ml-2.5 text-[10px] font-semibold uppercase tracking-widest px-2 py-0.5 rounded"
                style={{ backgroundColor: '#f1f5f9', color: '#64748b' }}
              >
                Client Portal
              </span>
            </div>
          </div>
          <span className="text-xs" style={{ color: '#94a3b8' }}>
            Confidential &middot; Authorized Access Only
          </span>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-8 py-10">{children}</main>

      <footer style={{ borderTop: '1px solid #e2e8f0', backgroundColor: '#ffffff' }}>
        <div className="max-w-4xl mx-auto px-8 py-5 flex items-center justify-between">
          <span className="text-xs" style={{ color: '#94a3b8' }}>
            &copy; {new Date().getFullYear()} Boxford Partners. All rights reserved.
          </span>
          <span className="text-xs" style={{ color: '#94a3b8' }}>
            This document is confidential and intended solely for the named recipient.
          </span>
        </div>
      </footer>
    </div>
  )
}
