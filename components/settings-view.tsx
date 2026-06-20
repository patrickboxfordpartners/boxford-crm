"use client"

import { Building2, Link2, Kanban, Globe, Mail, CreditCard, FileSignature, MessageSquare, Star, BarChart3 } from "lucide-react"

const WORKSPACES = ['Real Estate', 'Consulting', 'Product', 'GravitasIndex']

const PIPELINE_STAGES = ['lead', 'discovery', 'proposal', 'negotiation', 'closed', 'lost']

const INTEGRATIONS = [
  { name: 'Stripe', description: 'Payment processing, deposits, retainer billing', icon: CreditCard, connected: true },
  { name: 'Postmark', description: 'Transactional email, proposal delivery, follow-ups', icon: Mail, connected: true },
  { name: 'Documenso', description: 'E-signature contracts via boxford-documenso.fly.dev', icon: FileSignature, connected: true },
  { name: 'GravitasIndex', description: 'Lead scoring and credibility signals', icon: BarChart3, connected: true },
  { name: 'Intercom', description: 'Live chat and Fin AI for client sites', icon: MessageSquare, connected: true },
  { name: 'ReviewSniper', description: 'Post-closing review automation', icon: Star, connected: false },
  { name: 'Inngest', description: 'Background jobs, cron, event-driven workflows', icon: Link2, connected: true },
]

export function SettingsView() {
  return (
    <div className="flex-1 overflow-y-auto p-6 space-y-6 max-w-2xl">

      {/* Company Identity */}
      <section className="space-y-4">
        <div className="flex items-center gap-2">
          <Building2 className="h-4 w-4 text-muted-foreground" />
          <h3 className="text-sm font-semibold text-foreground">Company</h3>
        </div>
        <div className="space-y-2">
          <div className="p-3 rounded-lg bg-secondary space-y-0.5">
            <p className="text-xs text-muted-foreground">Organization</p>
            <p className="text-sm font-medium text-foreground">Boxford Partners LLC</p>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="p-3 rounded-lg bg-secondary space-y-0.5">
              <p className="text-xs text-muted-foreground">CRM Domain</p>
              <p className="text-sm font-medium text-foreground">crm.boxfordpartners.com</p>
            </div>
            <div className="p-3 rounded-lg bg-secondary space-y-0.5">
              <p className="text-xs text-muted-foreground">Public Site</p>
              <p className="text-sm font-medium text-foreground">boxfordpartners.com</p>
            </div>
          </div>
          <div className="p-3 rounded-lg bg-secondary space-y-0.5">
            <p className="text-xs text-muted-foreground">Primary Email</p>
            <p className="text-sm font-medium text-foreground">patrick@boxfordpartners.com</p>
          </div>
        </div>
      </section>

      <div className="border-t border-border" />

      {/* Workspaces */}
      <section className="space-y-4">
        <div className="flex items-center gap-2">
          <Globe className="h-4 w-4 text-muted-foreground" />
          <h3 className="text-sm font-semibold text-foreground">Workspaces</h3>
        </div>
        <div className="grid grid-cols-2 gap-2">
          {WORKSPACES.map(ws => (
            <div key={ws} className="flex items-center gap-2.5 p-3 rounded-lg bg-secondary">
              <div className="w-2 h-2 rounded-full bg-emerald-500" />
              <span className="text-sm text-foreground">{ws}</span>
            </div>
          ))}
        </div>
      </section>

      <div className="border-t border-border" />

      {/* Integrations */}
      <section className="space-y-4">
        <div className="flex items-center gap-2">
          <Link2 className="h-4 w-4 text-muted-foreground" />
          <h3 className="text-sm font-semibold text-foreground">Integrations</h3>
        </div>
        <div className="space-y-2">
          {INTEGRATIONS.map(int => {
            const Icon = int.icon
            return (
              <div key={int.name} className="flex items-center justify-between p-3 rounded-lg bg-secondary">
                <div className="flex items-center gap-3">
                  <Icon className="h-4 w-4 text-muted-foreground" />
                  <div>
                    <p className="text-sm font-medium text-foreground">{int.name}</p>
                    <p className="text-xs text-muted-foreground">{int.description}</p>
                  </div>
                </div>
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-medium ${int.connected ? 'bg-emerald-500/10 text-emerald-400' : 'bg-secondary text-muted-foreground border border-border'}`}>
                  {int.connected ? 'Connected' : 'Not Connected'}
                </span>
              </div>
            )
          })}
        </div>
      </section>

      <div className="border-t border-border" />

      {/* Pipeline Stages */}
      <section className="space-y-4">
        <div className="flex items-center gap-2">
          <Kanban className="h-4 w-4 text-muted-foreground" />
          <h3 className="text-sm font-semibold text-foreground">Pipeline Stages</h3>
        </div>
        <p className="text-xs text-muted-foreground">Used across all workspaces</p>
        <div className="flex items-center gap-1">
          {PIPELINE_STAGES.map((stage, i) => (
            <div key={stage} className="flex items-center gap-1">
              <div className="px-3 py-2 rounded-lg bg-secondary text-xs font-medium text-foreground capitalize">
                {stage}
              </div>
              {i < PIPELINE_STAGES.length - 1 && (
                <svg className="h-3 w-3 text-muted-foreground/40 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                </svg>
              )}
            </div>
          ))}
        </div>
      </section>

      <div className="border-t border-border" />

      {/* Email Domains */}
      <section className="space-y-4">
        <div className="flex items-center gap-2">
          <Mail className="h-4 w-4 text-muted-foreground" />
          <h3 className="text-sm font-semibold text-foreground">Email Domains (Postmark)</h3>
        </div>
        <div className="grid grid-cols-2 gap-2">
          {['boxfordpartners.com', 'titlewise.app', 'gravitasindex.com', 'getstreetinsights.com', 'truevoicehq.com', 'theroundtaible.com', 'reviewsniper.app', 'loanhubos.com'].map(domain => (
            <div key={domain} className="flex items-center gap-2 p-2.5 rounded-lg bg-secondary">
              <div className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
              <span className="text-xs font-mono text-foreground">{domain}</span>
            </div>
          ))}
        </div>
      </section>
    </div>
  )
}
