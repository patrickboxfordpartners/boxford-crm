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
  return (
    <ClerkProvider>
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
    </ClerkProvider>
  )
}
