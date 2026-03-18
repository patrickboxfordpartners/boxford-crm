"use client"

import Link from "next/link"
import {
  Users,
  BarChart3,
  Inbox,
  CheckSquare,
  ArrowRight,
  Zap,
  Bot,
  GitBranch,
  Activity,
  MessageSquare,
  Shield,
  Workflow,
  Search,
  Bell,
  TrendingUp,
  UserPlus,
} from "lucide-react"

const heroFeatures = [
  "AI agent orchestration",
  "Lead scoring & pipeline",
  "White-label deployable",
  "Real-time analytics",
]

const features = [
  {
    icon: Users,
    title: "Contact Management",
    description: "Full contact database with smart search, custom fields, interaction history, and automatic deduplication. Every touchpoint tracked.",
  },
  {
    icon: GitBranch,
    title: "Deal Pipeline",
    description: "Visual Kanban pipeline with drag-and-drop stages. Track deal value, probability, and expected close dates. Filter by stage, assignee, or date range.",
  },
  {
    icon: Bot,
    title: "AI Agent Orchestration",
    description: "Multi-agent system that qualifies leads, scores conversations, and routes opportunities. Agents work autonomously with full decision logging.",
  },
  {
    icon: Activity,
    title: "Agent Health Dashboard",
    description: "Real-time monitoring of every AI agent. Track response times, success rates, error counts, and throughput. Alerts when performance degrades.",
  },
  {
    icon: MessageSquare,
    title: "Conversation Analyzer",
    description: "AI-powered analysis of every client conversation. Detects buying signals, objections, sentiment shifts, and optimal follow-up timing.",
  },
  {
    icon: Workflow,
    title: "Workflow Builder",
    description: "Visual workflow editor for automation. Trigger sequences on lead stage changes, time delays, or AI agent decisions. No code required.",
  },
  {
    icon: Inbox,
    title: "Unified Inbox",
    description: "All communications in one place. Email, form submissions, and webhook events flow into a single timeline per contact.",
  },
  {
    icon: CheckSquare,
    title: "Task Management",
    description: "Create, assign, and track tasks tied to contacts and deals. Due dates, priorities, and automatic reminders keep nothing falling through the cracks.",
  },
  {
    icon: BarChart3,
    title: "Analytics & Reporting",
    description: "Conversion rates, response times, revenue by source, and agent performance. Every metric that matters, updated in real time.",
  },
  {
    icon: TrendingUp,
    title: "Lead Scoring",
    description: "Multi-factor scoring based on engagement, fit, timing, and AI analysis. Scores update automatically as new signals arrive. Prioritize who matters.",
  },
  {
    icon: Bell,
    title: "Activity Feed",
    description: "Live feed of every action across the system. Agent decisions, contact updates, deal movements, and task completions. Full audit trail.",
  },
  {
    icon: Shield,
    title: "White-Label Ready",
    description: "One config file controls branding, colors, domain, and integrations. Deploy a fully branded CRM for any client in minutes.",
  },
]

const stats = [
  { value: "12", label: "Built-in modules" },
  { value: "5", label: "AI agents" },
  { value: "1", label: "Config file to deploy" },
  { value: "0", label: "Monthly seat fees" },
]

const techStack = [
  "Next.js 16", "TypeScript", "Tailwind CSS", "Clerk Auth",
  "Neon PostgreSQL", "Radix UI", "AI Orchestration", "Webhooks",
]

export function LandingPage() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* Nav */}
      <nav className="fixed top-0 inset-x-0 z-50 bg-background/80 backdrop-blur-xl border-b border-border/50">
        <div className="max-w-6xl mx-auto flex items-center justify-between px-6 h-14">
          <div className="flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-lg bg-primary flex items-center justify-center">
              <Users className="h-4 w-4 text-primary-foreground" strokeWidth={2.5} />
            </div>
            <span className="text-[15px] font-bold tracking-tight text-foreground">
              Boxford <span className="text-primary">CRM</span>
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Link
              href="/sign-in"
              className="text-[13px] font-medium text-muted-foreground hover:text-foreground transition-colors px-3 py-1.5"
            >
              Sign in
            </Link>
            <Link
              href="/sign-up"
              className="px-4 py-2 rounded-lg bg-primary text-[13px] font-semibold text-primary-foreground transition-all hover:bg-primary/90"
            >
              Get Started
            </Link>
          </div>
        </div>
      </nav>

      {/* Hero */}
      <section className="pt-32 pb-24 px-6 relative overflow-hidden">
        <div className="absolute top-20 left-1/4 w-[500px] h-[500px] bg-primary/5 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute top-40 right-1/4 w-[400px] h-[400px] bg-primary/3 rounded-full blur-3xl pointer-events-none" />

        <div className="max-w-4xl mx-auto text-center relative">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-secondary text-muted-foreground border border-border text-[12px] font-semibold mb-6">
            <Zap className="h-3.5 w-3.5 text-primary" />
            A Boxford Labs production
          </div>
          <h1 className="text-4xl sm:text-5xl md:text-7xl font-extrabold tracking-tight leading-[1.08] text-foreground">
            The CRM that{" "}
            <br className="hidden sm:block" />
            <span className="text-primary">
              runs itself
            </span>
          </h1>
          <p className="mt-6 text-[16px] sm:text-[19px] text-muted-foreground max-w-2xl mx-auto leading-relaxed">
            AI agents that qualify leads, score conversations, and route opportunities — while you close deals. 12 modules, 5 autonomous agents, one config file to deploy for any client.
          </p>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-2">
            {heroFeatures.map((f) => (
              <span
                key={f}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-secondary border border-border text-[12px] font-medium text-foreground/80"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-primary" />
                {f}
              </span>
            ))}
          </div>

          <div className="mt-10 flex flex-col sm:flex-row items-center justify-center gap-3">
            <Link
              href="/sign-up"
              className="px-8 py-3.5 rounded-xl text-[14px] font-semibold bg-primary text-primary-foreground transition-all flex items-center gap-2 shadow-lg shadow-primary/20 hover:shadow-xl hover:shadow-primary/30 hover:-translate-y-0.5"
            >
              Start for free
              <ArrowRight className="h-4 w-4" />
            </Link>
            <span className="text-[12px] text-muted-foreground">
              No credit card required
            </span>
          </div>
        </div>
      </section>

      {/* App preview mockup */}
      <section className="pb-20 px-6">
        <div className="max-w-5xl mx-auto">
          <div className="relative rounded-2xl border border-border bg-card shadow-2xl shadow-primary/5 overflow-hidden">
            {/* Fake title bar */}
            <div className="flex items-center gap-2 px-4 py-3 border-b border-border bg-background">
              <div className="flex gap-1.5">
                <div className="h-3 w-3 rounded-full bg-red-400/40" />
                <div className="h-3 w-3 rounded-full bg-yellow-400/40" />
                <div className="h-3 w-3 rounded-full bg-green-400/40" />
              </div>
              <div className="flex-1 flex justify-center">
                <div className="px-4 py-1 rounded-md bg-secondary border border-border text-[11px] text-muted-foreground font-medium">
                  crm.boxfordpartners.com
                </div>
              </div>
            </div>
            {/* Fake CRM content */}
            <div className="flex min-h-[340px] sm:min-h-[420px]">
              {/* Sidebar */}
              <div className="w-48 border-r border-border bg-background p-3 space-y-1 hidden sm:block">
                {[
                  { name: "Contacts", icon: Users, active: false },
                  { name: "Pipeline", icon: GitBranch, active: true },
                  { name: "Tasks", icon: CheckSquare, active: false },
                  { name: "Inbox", icon: Inbox, active: false },
                  { name: "Analytics", icon: BarChart3, active: false },
                  { name: "AI Agents", icon: Bot, active: false },
                ].map((item) => (
                  <div key={item.name} className={`flex items-center gap-2.5 px-3 py-2 rounded-md text-[12px] ${item.active ? "bg-primary/10 text-primary font-semibold" : "text-muted-foreground"}`}>
                    <item.icon className="h-3.5 w-3.5" strokeWidth={1.8} />
                    {item.name}
                  </div>
                ))}
              </div>
              {/* Pipeline view */}
              <div className="flex-1 p-4 overflow-hidden">
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <div className="text-[14px] font-bold text-foreground">Deal Pipeline</div>
                    <div className="text-[11px] text-muted-foreground">$284,500 across 8 active deals</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="px-2.5 py-1 rounded-md bg-secondary border border-border text-[10px] text-muted-foreground flex items-center gap-1">
                      <Search className="h-3 w-3" /> Search
                    </div>
                    <div className="px-2.5 py-1 rounded-md bg-primary text-primary-foreground text-[10px] font-semibold flex items-center gap-1">
                      <UserPlus className="h-3 w-3" /> Add Deal
                    </div>
                  </div>
                </div>
                <div className="grid grid-cols-4 gap-3 hidden md:grid">
                  {[
                    { stage: "New Lead", count: 3, color: "bg-blue-500/20 text-blue-400", deals: [
                      { name: "Sarah Chen", value: "$45,000", score: 87 },
                      { name: "Marcus Webb", value: "$32,000", score: 72 },
                    ]},
                    { stage: "Qualified", count: 2, color: "bg-amber-500/20 text-amber-400", deals: [
                      { name: "Lisa Park", value: "$68,000", score: 91 },
                    ]},
                    { stage: "Proposal", count: 2, color: "bg-purple-500/20 text-purple-400", deals: [
                      { name: "James Liu", value: "$52,000", score: 78 },
                    ]},
                    { stage: "Closing", count: 1, color: "bg-green-500/20 text-green-400", deals: [
                      { name: "Ana Torres", value: "$87,500", score: 95 },
                    ]},
                  ].map((col) => (
                    <div key={col.stage}>
                      <div className="flex items-center justify-between mb-2">
                        <span className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full ${col.color}`}>{col.stage}</span>
                        <span className="text-[10px] text-muted-foreground">{col.count}</span>
                      </div>
                      <div className="space-y-2">
                        {col.deals.map((deal) => (
                          <div key={deal.name} className="p-2.5 rounded-lg border border-border bg-background">
                            <div className="text-[11px] font-semibold text-foreground">{deal.name}</div>
                            <div className="flex items-center justify-between mt-1">
                              <span className="text-[10px] text-muted-foreground">{deal.value}</span>
                              <span className="text-[9px] font-bold text-primary">{deal.score}/100</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
                {/* Mobile: simplified */}
                <div className="md:hidden space-y-2">
                  {[
                    { name: "Sarah Chen", stage: "New Lead", value: "$45,000", score: 87 },
                    { name: "Lisa Park", stage: "Qualified", value: "$68,000", score: 91 },
                    { name: "Ana Torres", stage: "Closing", value: "$87,500", score: 95 },
                  ].map((deal) => (
                    <div key={deal.name} className="flex items-center justify-between p-3 rounded-lg border border-border bg-background">
                      <div>
                        <div className="text-[12px] font-semibold text-foreground">{deal.name}</div>
                        <div className="text-[10px] text-muted-foreground">{deal.stage} &middot; {deal.value}</div>
                      </div>
                      <span className="text-[10px] font-bold text-primary">{deal.score}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Stats */}
      <section className="pb-20 px-6">
        <div className="max-w-3xl mx-auto grid grid-cols-2 sm:grid-cols-4 gap-8">
          {stats.map((stat) => (
            <div key={stat.label} className="text-center">
              <div className="text-2xl sm:text-3xl font-extrabold tracking-tight text-foreground">
                {stat.value}
              </div>
              <div className="text-[11px] sm:text-[12px] text-muted-foreground mt-1 font-medium">
                {stat.label}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Features */}
      <section className="py-24 px-6 bg-secondary/40">
        <div className="max-w-6xl mx-auto">
          <div className="text-center mb-16">
            <span className="inline-block text-[11px] font-bold uppercase tracking-widest text-primary mb-3">Features</span>
            <h2 className="text-2xl sm:text-4xl font-bold tracking-tight text-foreground">
              12 modules. Zero bloat.
            </h2>
            <p className="mt-3 text-[15px] text-muted-foreground max-w-lg mx-auto">
              Every module exists because we needed it running our own operations. Nothing theoretical.
            </p>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {features.map((feature) => (
              <div
                key={feature.title}
                className="group bg-card border border-border rounded-xl p-5 hover:border-primary/30 transition-all duration-200 hover:-translate-y-0.5"
              >
                <div className="h-9 w-9 rounded-lg bg-secondary flex items-center justify-center mb-3 group-hover:bg-primary/10 transition-colors">
                  <feature.icon className="h-4.5 w-4.5 text-muted-foreground group-hover:text-primary transition-colors" strokeWidth={2} />
                </div>
                <h3 className="text-[13px] font-semibold text-foreground mb-1">
                  {feature.title}
                </h3>
                <p className="text-[12px] text-muted-foreground leading-relaxed">
                  {feature.description}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* How it works */}
      <section className="py-24 px-6">
        <div className="max-w-4xl mx-auto">
          <div className="text-center mb-16">
            <span className="inline-block text-[11px] font-bold uppercase tracking-widest text-primary mb-3">How it works</span>
            <h2 className="text-2xl sm:text-4xl font-bold tracking-tight text-foreground">
              What happens when a lead comes in
            </h2>
          </div>
          <div className="grid sm:grid-cols-4 gap-6">
            {[
              { step: "01", title: "Capture", desc: "Lead arrives via form, webhook, or manual entry. Contact is created with full dedup check. AI agent starts scoring immediately." },
              { step: "02", title: "Qualify", desc: "Conversation analyzer evaluates fit, timing, and intent. Lead score updates in real time. High-value leads get routed to the top." },
              { step: "03", title: "Automate", desc: "Workflow builder triggers follow-ups, task creation, and stage transitions. AI agents handle the routine. You handle the relationships." },
              { step: "04", title: "Close", desc: "Pipeline view shows exactly where every deal stands. Analytics surface what's working. Nothing gets lost." },
            ].map((item) => (
              <div key={item.step} className="text-center sm:text-left">
                <div className="text-[32px] font-extrabold text-primary/15 mb-2">{item.step}</div>
                <h3 className="text-[14px] font-bold text-foreground mb-1.5">{item.title}</h3>
                <p className="text-[12px] text-muted-foreground leading-relaxed">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* White label callout */}
      <section className="py-20 px-6 bg-secondary/40">
        <div className="max-w-4xl mx-auto">
          <div className="grid md:grid-cols-2 gap-12 items-center">
            <div>
              <span className="inline-block text-[11px] font-bold uppercase tracking-widest text-primary mb-3">White-Label</span>
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
                One config file. Your brand.
              </h2>
              <p className="mt-4 text-[14px] text-muted-foreground leading-relaxed">
                Every deployment reads from a single <code className="px-1.5 py-0.5 rounded bg-secondary border border-border text-[12px] text-primary font-mono">agent.config.ts</code> file. Name, brand colors, domain, markets, and integrations — all controlled in one place. The rest of the codebase is completely generic.
              </p>
              <p className="mt-3 text-[14px] text-muted-foreground leading-relaxed">
                Deploy a fully branded CRM for a new client in minutes. Not days.
              </p>
            </div>
            <div className="rounded-xl border border-border bg-background p-5 font-mono text-[11px] leading-relaxed overflow-hidden">
              <div className="text-muted-foreground">{"// agent.config.ts"}</div>
              <div className="mt-2">
                <span className="text-purple-400">const</span> <span className="text-foreground">config</span> <span className="text-muted-foreground">=</span> <span className="text-muted-foreground">{"{"}</span>
              </div>
              <div className="pl-4 text-foreground">
                <div><span className="text-primary">name</span>: <span className="text-green-400">&apos;Your Client&apos;</span>,</div>
                <div><span className="text-primary">brokerage</span>: <span className="text-green-400">&apos;Their Company&apos;</span>,</div>
                <div><span className="text-primary">accentColor</span>: <span className="text-green-400">&apos;#2a5e45&apos;</span>,</div>
                <div><span className="text-primary">domain</span>: <span className="text-green-400">&apos;crm.client.com&apos;</span>,</div>
                <div><span className="text-primary">markets</span>: [<span className="text-green-400">&apos;Boston&apos;</span>, <span className="text-green-400">&apos;NYC&apos;</span>],</div>
                <div><span className="text-primary">aiAgentsEnabled</span>: <span className="text-amber-400">true</span>,</div>
              </div>
              <div className="text-muted-foreground">{"}"}</div>
            </div>
          </div>
        </div>
      </section>

      {/* Tech stack */}
      <section className="py-16 px-6">
        <div className="max-w-4xl mx-auto text-center">
          <span className="inline-block text-[11px] font-bold uppercase tracking-widest text-primary mb-3">Built with</span>
          <div className="flex flex-wrap justify-center gap-2 mt-4">
            {techStack.map((tech) => (
              <span
                key={tech}
                className="px-3.5 py-1.5 rounded-full bg-secondary border border-border text-[12px] font-medium text-muted-foreground hover:text-foreground hover:border-primary/30 transition-colors"
              >
                {tech}
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="py-24 px-6">
        <div className="max-w-xl mx-auto text-center">
          <h2 className="text-2xl sm:text-4xl font-bold tracking-tight text-foreground">
            Ready to stop managing and start closing?
          </h2>
          <p className="mt-4 text-[15px] text-muted-foreground leading-relaxed">
            Boxford CRM is built by Boxford Partners for teams that want AI doing the busywork while humans do the relationship work. Set up in minutes.
          </p>
          <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3">
            <Link
              href="/sign-up"
              className="px-8 py-3.5 rounded-xl text-[14px] font-semibold bg-primary text-primary-foreground transition-all flex items-center gap-2 shadow-lg shadow-primary/20 hover:shadow-xl hover:shadow-primary/30 hover:-translate-y-0.5"
            >
              Create your account
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-border bg-secondary/50">
        <div className="max-w-6xl mx-auto px-6 py-16">
          <div className="grid gap-12 md:grid-cols-4">
            <div className="md:col-span-1">
              <a href="https://boxfordpartners.com" target="_blank" rel="noopener noreferrer" className="flex items-center">
                <img src="/logo-light.svg" alt="Boxford Partners" className="h-6" />
              </a>
              <p className="mt-4 text-sm leading-relaxed text-muted-foreground">
                Product studio for service &amp; B2B companies. Bottom-up problem solving, not top-down tech.
              </p>
            </div>
            <div>
              <h4 className="mb-4 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Products</h4>
              <ul className="space-y-3">
                <li><a href="https://reviewsniper.app/" target="_blank" rel="noopener noreferrer" className="text-sm text-foreground/80 transition-colors hover:text-foreground">reviewSNIPER</a></li>
                <li><a href="https://gravitasindex.com/" target="_blank" rel="noopener noreferrer" className="text-sm text-foreground/80 transition-colors hover:text-foreground">Gravitas Index</a></li>
                <li><a href="https://loanhubos.com/" target="_blank" rel="noopener noreferrer" className="text-sm text-foreground/80 transition-colors hover:text-foreground">LoanHub OS</a></li>
                <li><a href="https://mail.boxfordpartners.com" target="_blank" rel="noopener noreferrer" className="text-sm text-foreground/80 transition-colors hover:text-foreground">mailBOXFORD</a></li>
                <li><span className="text-sm text-foreground font-medium">Boxford CRM</span></li>
              </ul>
            </div>
            <div>
              <h4 className="mb-4 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Company</h4>
              <ul className="space-y-3">
                <li><a href="https://boxfordpartners.com/about" target="_blank" rel="noopener noreferrer" className="text-sm text-foreground/80 transition-colors hover:text-foreground">About</a></li>
                <li><a href="https://boxfordpartners.com/services" target="_blank" rel="noopener noreferrer" className="text-sm text-foreground/80 transition-colors hover:text-foreground">Services</a></li>
                <li><a href="https://boxfordpartners.com/labs" target="_blank" rel="noopener noreferrer" className="text-sm text-foreground/80 transition-colors hover:text-foreground">Labs</a></li>
                <li><a href="https://boxfordpartners.com/audit" target="_blank" rel="noopener noreferrer" className="text-sm text-foreground/80 transition-colors hover:text-foreground">AI Readiness Audit</a></li>
              </ul>
            </div>
            <div>
              <h4 className="mb-4 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Legal</h4>
              <ul className="space-y-3">
                <li><a href="https://boxfordpartners.com/privacy" target="_blank" rel="noopener noreferrer" className="text-sm text-foreground/80 transition-colors hover:text-foreground">Privacy Policy</a></li>
                <li><a href="https://boxfordpartners.com/terms" target="_blank" rel="noopener noreferrer" className="text-sm text-foreground/80 transition-colors hover:text-foreground">Terms of Service</a></li>
                <li><a href="https://boxfordpartners.com/acceptable-use" target="_blank" rel="noopener noreferrer" className="text-sm text-foreground/80 transition-colors hover:text-foreground">Acceptable Use</a></li>
              </ul>
            </div>
          </div>
          <div className="mt-16 border-t border-border pt-8">
            <p className="text-center text-xs text-muted-foreground">
              &copy; {new Date().getFullYear()} Boxford Partners. All rights reserved.
            </p>
          </div>
        </div>
      </footer>
    </div>
  )
}
