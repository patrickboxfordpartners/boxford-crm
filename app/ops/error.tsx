"use client"

import { useEffect } from "react"

export default function OpsError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  useEffect(() => {
    console.error("[Ops Error Boundary]", error)
  }, [error])

  return (
    <div className="flex items-center justify-center min-h-[60vh] p-8">
      <div className="max-w-sm text-center space-y-4">
        <h2 className="text-base font-semibold text-gray-100">Ops view failed to load</h2>
        <p className="text-sm text-gray-400">
          {error.digest ? `Error ID: ${error.digest}` : "An unexpected error occurred."}
        </p>
        <div className="flex items-center justify-center gap-3">
          <button
            onClick={reset}
            className="px-4 py-2 text-sm font-medium rounded-lg bg-gray-700 text-gray-100 hover:bg-gray-600 transition-colors"
          >
            Retry
          </button>
          <a
            href="/home"
            className="px-4 py-2 text-sm font-medium rounded-lg bg-gray-800 text-gray-300 hover:bg-gray-700 transition-colors"
          >
            Back to CRM
          </a>
        </div>
      </div>
    </div>
  )
}
