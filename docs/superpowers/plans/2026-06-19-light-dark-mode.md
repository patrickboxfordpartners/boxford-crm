# Light / Dark / System Mode Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add working light / dark / system theme switching to the CRM with a toggle in the top bar.

**Architecture:** `next-themes` is already installed. `darkMode: ["class"]` is already configured in Tailwind. The current `:root` CSS variables are dark values — we add a `.light` class override with light values. `ThemeProvider` wraps the app in `layout.tsx`. A `ThemeToggle` button in the top bar cycles through light → dark → system. Phase 1 only — semantic token components will work correctly; hardcoded `bg-gray-950` etc. are accepted as known rough edges.

**Tech Stack:** `next-themes` (already installed), Tailwind CSS (`darkMode: ["class"]`), lucide-react icons, Next.js 16 App Router.

## Global Constraints

- `next-themes` already in `package.json` — do not install anything new
- `darkMode: ["class"]` already set in `tailwind.config.ts` — do not change it
- Theme toggle cycles: light → dark → system (3 states)
- Default theme: `"dark"` — app should still appear dark on first load for existing users
- `suppressHydrationWarning` is already on `<html>` — keep it
- No changes to any component other than `app/layout.tsx`, `app/globals.css`, and `components/top-bar.tsx`
- TypeScript strict, no `any`
- Icons from `lucide-react` (already installed): `Sun`, `Moon`, `Monitor`

---

## File Structure

| File | Action | Responsibility |
|------|--------|---------------|
| `app/globals.css` | Modify | Add `.light` class CSS variable overrides |
| `app/layout.tsx` | Modify | Wrap app in `ThemeProvider` from `next-themes` |
| `components/top-bar.tsx` | Modify | Add `ThemeToggle` button |

---

### Task 1: Add light mode CSS variables + wire ThemeProvider

**Files:**
- Modify: `app/globals.css`
- Modify: `app/layout.tsx`

**Interfaces:**
- Produces: `ThemeProvider` wrapping the app with `defaultTheme="dark"`, `attribute="class"`, `enableSystem`

- [ ] **Step 1: Add light mode variables to globals.css**

In `app/globals.css`, add this block immediately after the closing `}` of the existing `:root` block (after line 35):

```css
.light {
  --background: 0 0% 98%;
  --foreground: 222 47% 8%;
  --card: 0 0% 100%;
  --card-foreground: 222 47% 8%;
  --popover: 0 0% 100%;
  --popover-foreground: 222 47% 8%;
  --primary: 217 91% 50%;
  --primary-foreground: 0 0% 100%;
  --secondary: 220 14% 93%;
  --secondary-foreground: 222 47% 8%;
  --muted: 220 14% 93%;
  --muted-foreground: 215 16% 40%;
  --accent: 217 91% 50%;
  --accent-foreground: 0 0% 100%;
  --destructive: 0 84% 55%;
  --destructive-foreground: 0 0% 100%;
  --border: 220 13% 88%;
  --input: 220 13% 88%;
  --ring: 217 91% 50%;
  --success: 142 76% 30%;
  --warning: 38 92% 45%;
  --info: 199 89% 40%;
  --chart-1: 217 91% 50%;
  --chart-2: 142 76% 30%;
  --chart-3: 38 92% 45%;
  --chart-4: 280 65% 55%;
  --chart-5: 340 82% 48%;
}
```

- [ ] **Step 2: Wire ThemeProvider in layout.tsx**

Replace the contents of `app/layout.tsx` with:

```typescript
import type { Metadata, Viewport } from "next"
import { Geist, Geist_Mono } from "next/font/google"
import { ClerkProvider } from '@clerk/nextjs'
import { ThemeProvider } from "next-themes"
import { Toaster } from "sonner"
import "./globals.css"
import agentConfig from "@/agent.config"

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
          </ThemeProvider>
        </body>
      </html>
    </ClerkProvider>
  )
}
```

- [ ] **Step 3: Verify TypeScript**

```bash
CLAUDE_CODE_TMPDIR=/Users/patrickmitchell/tmp npx tsc --noEmit 2>/Users/patrickmitchell/tmp/tsc-theme1.txt && cat /Users/patrickmitchell/tmp/tsc-theme1.txt | grep "error TS" | grep -v contract-pdf
```

Expected: no output.

- [ ] **Step 4: Commit**

```bash
git add app/globals.css app/layout.tsx
git commit -m "feat: add light mode CSS variables and wire ThemeProvider"
```

---

### Task 2: Add ThemeToggle to top bar

**Files:**
- Modify: `components/top-bar.tsx`

**Interfaces:**
- Consumes: `useTheme` from `next-themes`, `Sun`, `Moon`, `Monitor` from `lucide-react`

- [ ] **Step 1: Read top-bar.tsx**

Read `components/top-bar.tsx` to understand the current structure — find the right-side action area where the Clerk `UserButton` lives.

- [ ] **Step 2: Add ThemeToggle inside top-bar.tsx**

Add `"use client"` directive if not already present (needed for `useTheme`). Add the import and component. In the right-side action area, add `<ThemeToggle />` immediately before the `UserButton`.

Add these imports at the top of the file:

```typescript
"use client"
import { useTheme } from "next-themes"
import { Sun, Moon, Monitor } from "lucide-react"
```

Add this component inside the file (before or after the main export — your choice):

```typescript
function ThemeToggle() {
  const { theme, setTheme } = useTheme()

  function cycle() {
    if (theme === 'dark') setTheme('light')
    else if (theme === 'light') setTheme('system')
    else setTheme('dark')
  }

  return (
    <button
      onClick={cycle}
      className="p-2 rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary/50 transition-colors"
      title={`Theme: ${theme ?? 'system'} — click to cycle`}
    >
      {theme === 'light' ? (
        <Sun className="h-4 w-4" />
      ) : theme === 'dark' ? (
        <Moon className="h-4 w-4" />
      ) : (
        <Monitor className="h-4 w-4" />
      )}
    </button>
  )
}
```

Then in the JSX, place `<ThemeToggle />` in the right-side button cluster, immediately before the `UserButton` from Clerk.

- [ ] **Step 3: Verify TypeScript**

```bash
CLAUDE_CODE_TMPDIR=/Users/patrickmitchell/tmp npx tsc --noEmit 2>/Users/patrickmitchell/tmp/tsc-theme2.txt && cat /Users/patrickmitchell/tmp/tsc-theme2.txt | grep "error TS" | grep -v contract-pdf
```

Expected: no output.

- [ ] **Step 4: Commit**

```bash
git add components/top-bar.tsx
git commit -m "feat: add light/dark/system theme toggle to top bar"
```

---

## Self-Review

**Spec coverage:**
- ✅ Light mode CSS variables defined (`.light` class)
- ✅ `ThemeProvider` wired with `defaultTheme="dark"`, `attribute="class"`, `enableSystem`
- ✅ Theme toggle in top bar cycling light → dark → system
- ✅ Icons: Sun (light), Moon (dark), Monitor (system)
- ✅ No new dependencies
- ✅ Existing dark appearance preserved as default

**Placeholder scan:** Clean.

**Type consistency:** `useTheme` returns `{ theme: string | undefined, setTheme: (theme: string) => void }` — handled correctly with `theme ?? 'system'` fallback.
