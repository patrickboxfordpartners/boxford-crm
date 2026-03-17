"use client"

import agentConfig from "@/agent.config"
import { Settings, Link2, Tag, Kanban, User } from "lucide-react"

export function SettingsView() {
  return (
    <div className="flex-1 overflow-y-auto p-6 space-y-6 max-w-2xl">
      <section className="space-y-4">
        <div className="flex items-center gap-2">
          <User className="h-4 w-4 text-muted-foreground" />
          <h3 className="text-sm font-semibold text-foreground">Agent Profile</h3>
        </div>
        <div className="space-y-2">
          <div className="p-3 rounded-lg bg-secondary space-y-0.5">
            <p className="text-xs text-muted-foreground">Name</p>
            <p className="text-sm font-medium text-foreground">{agentConfig.name}, {agentConfig.title}</p>
          </div>
          <div className="p-3 rounded-lg bg-secondary space-y-0.5">
            <p className="text-xs text-muted-foreground">Brokerage</p>
            <p className="text-sm font-medium text-foreground">{agentConfig.brokerage}</p>
          </div>
          <div className="p-3 rounded-lg bg-secondary space-y-0.5">
            <p className="text-xs text-muted-foreground">Markets</p>
            <p className="text-sm font-medium text-foreground">{agentConfig.markets.join(', ')}</p>
          </div>
          <div className="p-3 rounded-lg bg-secondary space-y-0.5">
            <p className="text-xs text-muted-foreground">Domain</p>
            <p className="text-sm font-medium text-foreground">{agentConfig.domain}</p>
          </div>
        </div>
      </section>

      <div className="border-t border-border" />

      <section className="space-y-4">
        <div className="flex items-center gap-2">
          <Link2 className="h-4 w-4 text-muted-foreground" />
          <h3 className="text-sm font-semibold text-foreground">Integrations</h3>
        </div>
        <div className="space-y-2">
          <div className="flex items-center justify-between p-3 rounded-lg bg-secondary">
            <div>
              <p className="text-sm font-medium text-foreground">GravitasIndex</p>
              <p className="text-xs text-muted-foreground">Route inbound inquiries to your inbox</p>
            </div>
            <span className={`px-2 py-0.5 rounded-full text-[10px] font-medium ${agentConfig.gravitasIndexEnabled ? 'bg-emerald-500/10 text-emerald-400' : 'bg-secondary text-muted-foreground border border-border'}`}>
              {agentConfig.gravitasIndexEnabled ? 'Connected' : 'Not Connected'}
            </span>
          </div>
          <div className="flex items-center justify-between p-3 rounded-lg bg-secondary">
            <div>
              <p className="text-sm font-medium text-foreground">ReviewSniper</p>
              <p className="text-xs text-muted-foreground">Auto-trigger review requests at close</p>
            </div>
            <span className={`px-2 py-0.5 rounded-full text-[10px] font-medium ${agentConfig.reviewSniperEnabled ? 'bg-emerald-500/10 text-emerald-400' : 'bg-secondary text-muted-foreground border border-border'}`}>
              {agentConfig.reviewSniperEnabled ? 'Connected' : 'Not Connected'}
            </span>
          </div>
        </div>
      </section>

      <div className="border-t border-border" />

      <section className="space-y-4">
        <div className="flex items-center gap-2">
          <Tag className="h-4 w-4 text-muted-foreground" />
          <h3 className="text-sm font-semibold text-foreground">Default Tags</h3>
        </div>
        <div className="flex flex-wrap gap-2">
          {["buyer", "seller", "investor", "first-time", "referral", "high-value", "commercial"].map((tag) => (
            <span key={tag} className="px-2.5 py-1 rounded-full text-xs bg-secondary text-secondary-foreground">
              {tag}
            </span>
          ))}
        </div>
      </section>

      <div className="border-t border-border" />

      <section className="space-y-4">
        <div className="flex items-center gap-2">
          <Kanban className="h-4 w-4 text-muted-foreground" />
          <h3 className="text-sm font-semibold text-foreground">Pipeline Stages</h3>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <p className="text-xs text-muted-foreground mb-2">Buyer</p>
            <div className="space-y-2">
              {["Prospect", "Showing", "Offer", "Under Contract", "Closed"].map((stage) => (
                <div key={stage} className="flex items-center gap-3 p-2.5 rounded-lg bg-secondary">
                  <div className="w-1.5 h-1.5 rounded-full bg-muted-foreground" />
                  <span className="text-sm text-foreground">{stage}</span>
                </div>
              ))}
            </div>
          </div>
          <div>
            <p className="text-xs text-muted-foreground mb-2">Seller</p>
            <div className="space-y-2">
              {["Prospect", "Listed", "Offer", "Under Contract", "Closed"].map((stage) => (
                <div key={stage} className="flex items-center gap-3 p-2.5 rounded-lg bg-secondary">
                  <div className="w-1.5 h-1.5 rounded-full bg-muted-foreground" />
                  <span className="text-sm text-foreground">{stage}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="space-y-4">
        <div className="flex items-center gap-2">
          <Settings className="h-4 w-4 text-muted-foreground" />
          <h3 className="text-sm font-semibold text-foreground">Accent Color</h3>
        </div>
        <div className="flex items-center gap-3 p-3 rounded-lg bg-secondary">
          <div className="w-6 h-6 rounded-md ring-1 ring-border" style={{ backgroundColor: agentConfig.accentColor }} />
          <span className="text-sm text-foreground font-mono">{agentConfig.accentColor}</span>
        </div>
      </section>
    </div>
  )
}
