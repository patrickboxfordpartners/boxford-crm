import Link from "next/link"

export default function CRMNotFound() {
  return (
    <div className="flex-1 flex items-center justify-center p-8">
      <div className="max-w-sm text-center space-y-4">
        <div className="text-4xl font-bold text-muted-foreground/30">404</div>
        <div>
          <h2 className="text-base font-semibold text-foreground">Page not found</h2>
          <p className="text-sm text-muted-foreground mt-1">
            This CRM view doesn't exist.
          </p>
        </div>
        <Link
          href="/home"
          className="inline-block px-4 py-2 text-sm font-medium rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 transition-colors"
        >
          Go Home
        </Link>
      </div>
    </div>
  )
}
