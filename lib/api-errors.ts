import { NextResponse } from 'next/server'
import { describeDbError } from '@/lib/db-config'

/**
 * Build a 500 response that keeps the stable `error` label the UI already
 * relies on, and adds a credential-free `detail` so the real cause (missing
 * DATABASE_URL, constraint violation, ...) is visible from the browser's
 * network tab instead of only in Vercel function logs.
 */
export function serverError(label: string, error: unknown, status = 500) {
  const detail = describeDbError(error)
  console.error(`${label}:`, detail)
  return NextResponse.json({ error: label, detail }, { status })
}
