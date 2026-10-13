import type { Metadata, Viewport } from "next"
import { Geist, Geist_Mono } from "next/font/google"
import { ClerkProvider } from '@clerk/nextjs'
import { ThemeProvider } from "next-themes"
import { Toaster } from "sonner"
import "./globals.css"
import agentConfig from "@/agent.config"
import { CookieBanner } from "@/components/CookieBanner"

const geistSans = Geist({ subsets: ["latin"], variable: "--font-geist-sans" })
const geistMono = Geist_Mono({ subsets: ["latin"], variable: "--font-geist-mono" })

export const metadata: Metadata = {
  title: `${agentConfig.name} — ${agentConfig.title}`,
  description: `Multi-workspace CRM for ${agentConfig.name} — Real Estate, Consulting, Product, GravitasIndex`,
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  userScalable: true,
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  // Next prerenders /_not-found at build time. ClerkProvider throws when
  // NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY is unset, which fails preview builds
  // the same way a missing DATABASE_URL used to. Deploys that have the key
  // still wrap the app in Clerk.
  const publishableKey = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY
  const tree = (
    <html lang="en" suppressHydrationWarning>
      <body className={`${geistSans.variable} ${geistMono.variable} font-sans antialiased`}>
        <ThemeProvider
          attribute="class"
          defaultTheme="dark"
          enableSystem
          disableTransitionOnChange
        >
          {children}
          <Toaster richColors position="top-right" />
          <CookieBanner />
        </ThemeProvider>
      </body>
    </html>
  )

  if (!publishableKey) return tree
  return <ClerkProvider publishableKey={publishableKey}>{tree}</ClerkProvider>
}
