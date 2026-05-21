"use client"

import { useState, useEffect } from "react"
import { cn } from "@/lib/utils"

interface CompanyLogoProps {
  domain: string | null
  fallback?: string
  size?: number
  className?: string
}

export function CompanyLogo({ domain, fallback, size = 24, className }: CompanyLogoProps) {
  const [error, setError] = useState(false)

  useEffect(() => {
    setError(false)
  }, [domain])

  const initial = fallback ? fallback.trim().charAt(0).toUpperCase() : "?"

  const wrapperStyle = { width: size, height: size, minWidth: size, minHeight: size }
  const wrapperClass = cn(
    "rounded-md overflow-hidden bg-secondary flex items-center justify-center shrink-0",
    className
  )

  if (!domain || error) {
    return (
      <div className={wrapperClass} style={wrapperStyle}>
        <span className="text-muted-foreground font-semibold leading-none select-none" style={{ fontSize: Math.max(8, Math.floor(size * 0.45)) }}>
          {initial}
        </span>
      </div>
    )
  }

  return (
    <div className={wrapperClass} style={wrapperStyle}>
      <img
        src={`https://twenty-icons.com/${domain}`}
        width={size}
        height={size}
        alt={domain}
        onError={() => setError(true)}
        className="object-contain w-full h-full"
      />
    </div>
  )
}
