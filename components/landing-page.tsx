"use client"

import Link from "next/link"
import {
  Users,
  Inbox,
  CheckSquare,
  ArrowRight,
  Kanban,
  FileText,
  Crosshair,
  Landmark,
} from "lucide-react"

const loop = [
  {
    step: "01",
    title: "Prospect with evidence",
    desc: "Bring leads in with site audits and source context so outreach starts from facts, not guesswork.",
  },
  {
    step: "02",
    title: "Keep a next action",
    desc: "Every relationship shows what is due. Cold deals and overdue work surface on Today before they go quiet.",
  },
  {
    step: "03",
    title: "Propose and close",
    desc: "Move deals across a readable pipeline, send proposals you approve, then invoice without leaving the desk.",
  },
  {
    step: "04",
    title: "Ask before you act",
    desc: "Copilot answers questions about your pipeline in read-only mode. Drafts and outbound still need you.",
  },
]

const modules = [
  { icon: Users, title: "Contacts", description: "People and companies with Call, Email, Log, and next-action chips." },
  { icon: Kanban, title: "Pipeline", description: "Drag stages, money totals, weighted values, and rotting indicators." },
  { icon: CheckSquare, title: "Tasks & Inbox", description: "Work queues tied to contacts and deals so nothing sits unhandled." },
  { icon: FileText, title: "Proposals", description: "Draft, send, and track viewed-but-not-accepted proposals." },
  { icon: Crosshair, title: "Prospecting", description: "Evidence-backed lead intake with audit context before outreach." },
  { icon: Landmark, title: "Money", description: "Finance, invoices, contracts, and unmatched payments in one group." },
  { icon: Inbox, title: "Today", description: "Needs Attention opens the record first; Ask Copilot stays secondary." },
]

export function LandingPage() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <nav className="fixed top-0 inset-x-0 z-50 bg-background/95 border-b border-border">
        <div className="max-w-5xl mx-auto flex items-center justify-between px-6 h-14">
          <div className="flex items-center gap-2.5">
            <div className="h-7 w-7 rounded-md bg-primary flex items-center justify-center">
              <span className="text-[11px] font-bold text-primary-foreground">BP</span>
            </div>
            <span className="text-[15px] font-semibold tracking-tight text-foreground">
              Boxford CRM
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Link
              href="/sign-in"
              className="px-4 py-2 rounded-md bg-primary text-[13px] font-semibold text-primary-foreground hover:bg-primary/90 transition-colors"
            >
              Sign in
            </Link>
          </div>
        </div>
      </nav>

      <section className="pt-28 pb-16 px-6">
        <div className="max-w-5xl mx-auto grid lg:grid-cols-2 gap-10 items-center">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-widest text-primary mb-3">
              Private operating desk
            </p>
            <h1 className="text-4xl sm:text-5xl font-semibold tracking-tight leading-[1.1] text-foreground">
              Your operating desk for every client relationship.
            </h1>
            <p className="mt-5 text-[16px] text-muted-foreground leading-relaxed max-w-xl">
              Built for a solo founder running consulting and client sales. Today shows what needs you.
              The pipeline stays readable. AI suggests and answers—you approve anything that changes a record or goes outbound.
            </p>
            <div className="mt-8 flex flex-col sm:flex-row items-start sm:items-center gap-3">
              <Link
                href="/sign-in"
                className="px-6 py-3 rounded-md text-[14px] font-semibold bg-primary text-primary-foreground inline-flex items-center gap-2 hover:bg-primary/90"
              >
                Sign in
                <ArrowRight className="h-4 w-4" />
              </Link>
              <span className="text-[12px] text-muted-foreground">
                crm.boxfordpartners.com · invite only
              </span>
            </div>
          </div>

          {/* Labeled sample preview — not live metrics */}
          <div className="rounded-md border border-border bg-card overflow-hidden">
            <div className="flex items-center justify-between px-4 py-2.5 border-b border-border bg-secondary/40">
              <span className="text-[11px] font-medium text-muted-foreground">Sample · Today</span>
              <span className="text-[10px] uppercase tracking-wider text-muted-foreground border border-border rounded px-1.5 py-0.5">
                Not live data
              </span>
            </div>
            <div className="p-4 space-y-3">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Needs Attention</p>
              {[
                { primary: "Northwind Advisors", secondary: "Proposal · $18,000", meta: "12d cold" },
                { primary: "Site audit follow-up", secondary: "Overdue task", meta: "due yesterday" },
                { primary: "Invoice unmatched", secondary: "$4,200 Stripe", meta: "2d ago" },
              ].map((row) => (
                <div key={row.primary} className="flex items-center gap-3 px-3 py-2.5 rounded-md border border-border bg-background">
                  <div className="w-7 h-7 rounded-md bg-secondary border border-border shrink-0" />
                  <div className="flex-1 min-w-0">
                    <p className="text-[12px] font-medium truncate">{row.primary}</p>
                    <p className="text-[11px] text-muted-foreground truncate">{row.secondary}</p>
                  </div>
                  <span className="text-[10px] text-muted-foreground tabular-nums shrink-0">{row.meta}</span>
                </div>
              ))}
              <p className="text-[11px] text-muted-foreground pt-1">
                Primary action opens the record. Ask Copilot is secondary and read-only.
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="py-16 px-6 border-t border-border">
        <div className="max-w-5xl mx-auto">
          <div className="mb-10">
            <p className="text-[11px] font-semibold uppercase tracking-widest text-primary mb-2">How the work moves</p>
            <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight">Prospect → next action → close → invoice</h2>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {loop.map((item) => (
              <div key={item.step} className="rounded-md border border-border bg-card p-4">
                <div className="text-[13px] font-semibold text-primary tabular-nums mb-2">{item.step}</div>
                <h3 className="text-[14px] font-semibold text-foreground mb-1.5">{item.title}</h3>
                <p className="text-[12px] text-muted-foreground leading-relaxed">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="py-16 px-6 bg-secondary/30 border-y border-border">
        <div className="max-w-5xl mx-auto">
          <div className="mb-10 max-w-2xl">
            <p className="text-[11px] font-semibold uppercase tracking-widest text-primary mb-2">Modules</p>
            <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight">What is on the desk</h2>
            <p className="mt-3 text-[14px] text-muted-foreground">
              Capabilities that already exist in the product. No invented seat counts or closing-time claims.
            </p>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {modules.map((feature) => (
              <div
                key={feature.title}
                className="bg-card border border-border rounded-md p-4"
              >
                <div className="h-8 w-8 rounded-md bg-secondary border border-border flex items-center justify-center mb-3">
                  <feature.icon className="h-4 w-4 text-muted-foreground" strokeWidth={2} />
                </div>
                <h3 className="text-[13px] font-semibold text-foreground mb-1">{feature.title}</h3>
                <p className="text-[12px] text-muted-foreground leading-relaxed">{feature.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="py-16 px-6">
        <div className="max-w-3xl mx-auto text-center">
          <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight">
            Assistance with approval—not a CRM that runs itself.
          </h2>
          <p className="mt-4 text-[15px] text-muted-foreground leading-relaxed">
            Suggest and read answers are available. Drafts stay editable. Stage moves, outreach, and money actions stay human-approved.
          </p>
          <div className="mt-8">
            <Link
              href="/sign-in"
              className="px-6 py-3 rounded-md text-[14px] font-semibold bg-primary text-primary-foreground inline-flex items-center gap-2 hover:bg-primary/90"
            >
              Sign in to Boxford CRM
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </section>

      <footer className="border-t border-border">
        <div className="max-w-5xl mx-auto px-6 py-10 flex flex-col sm:flex-row gap-6 justify-between">
          <div>
            <p className="text-sm font-semibold">Boxford Partners</p>
            <p className="mt-2 text-sm text-muted-foreground max-w-sm">
              Product studio for service and B2B companies. This CRM is private.
            </p>
          </div>
          <div className="flex flex-wrap gap-4 text-sm text-muted-foreground">
            <a href="https://boxfordpartners.com" target="_blank" rel="noopener noreferrer" className="hover:text-foreground">boxfordpartners.com</a>
            <a href="https://boxfordpartners.com/privacy" target="_blank" rel="noopener noreferrer" className="hover:text-foreground">Privacy</a>
            <a href="https://boxfordpartners.com/terms" target="_blank" rel="noopener noreferrer" className="hover:text-foreground">Terms</a>
          </div>
        </div>
        <div className="border-t border-border py-4">
          <p className="text-center text-xs text-muted-foreground">
            &copy; {new Date().getFullYear()} Boxford Partners. All rights reserved.
          </p>
        </div>
      </footer>
    </div>
  )
}
