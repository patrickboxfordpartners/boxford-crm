import { type ClassValue, clsx } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function extractDomain(input: string | null | undefined): string | null {
  if (!input || !input.trim()) return null

  const trimmed = input.trim()

  // Email: extract domain after @
  if (trimmed.includes("@")) {
    const parts = trimmed.split("@")
    const domain = parts[parts.length - 1].toLowerCase().replace(/^www\./, "")
    return domain.includes(".") ? domain : null
  }

  // URL: has a dot and possibly http/https
  if (trimmed.includes(".")) {
    try {
      const withProtocol = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`
      const url = new URL(withProtocol)
      const hostname = url.hostname.toLowerCase().replace(/^www\./, "")
      return hostname.includes(".") ? hostname : null
    } catch {
      return null
    }
  }

  // Single word with no spaces: try appending .com
  if (!trimmed.includes(" ")) {
    const domain = `${trimmed.toLowerCase()}.com`
    return domain
  }

  return null
}
