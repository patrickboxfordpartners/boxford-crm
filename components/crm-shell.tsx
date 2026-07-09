"use client"

import { useCRM } from "@/lib/crm-context"
import { TopBar } from "@/components/top-bar"
import { Sidebar } from "@/components/sidebar"
import { ContactsView } from "@/components/contacts-view"
import { PipelineView } from "@/components/pipeline-view"
import { TasksView } from "@/components/tasks-view"
import { InboxView } from "@/components/inbox-view"
import { AnalyticsView } from "@/components/analytics-view"
import { SettingsView } from "@/components/settings-view"
import { AgentPerformanceAnalytics } from "@/components/agent-performance-analytics"
import { AgentActivityFeed } from "@/components/agent-activity-feed"
import { ConversationAnalyzer } from "@/components/conversation-analyzer"
import { WorkflowBuilder } from "@/components/workflow-builder"
import { AgentHealthDashboard } from "@/components/agent-health-dashboard"
import { ProposalsView } from "@/components/proposals-view"
import { ReferralsView } from "@/components/referrals-view"
import { ProspectingView } from "@/components/prospecting-view"
import { AskCopilot } from "@/components/ask-copilot"
import { DealHealthView } from "@/components/deal-health-view"
import { DeliverabilityView } from "@/components/deliverability-view"
import { PerformanceView } from "@/components/performance-view"
import { PipelineVelocityView } from "@/components/pipeline-velocity-view"
import { CommandCenter } from "@/components/command-center"
import { FinanceView } from "@/components/finance-view"
import { InvoicesView } from "@/components/invoices-view"
import { ContractsView } from "@/components/contracts-view"
import { UnmatchedPaymentsView } from "@/components/unmatched-payments-view"
import { CrmDashboard } from "@/components/crm-dashboard"
import { HomeView } from "@/components/home-view"

function MainContent() {
  const { activePage } = useCRM()

  switch (activePage) {
    case "home":
      return <HomeView />
    case "dashboard":
      return <CrmDashboard />
    case "contacts":
      return <ContactsView />
    case "pipeline":
      return <PipelineView />
    case "proposals":
      return <ProposalsView />
    case "tasks":
      return <TasksView />
    case "inbox":
      return <InboxView />
    case "analytics":
      return <AnalyticsView />
    case "prospecting":
      return <ProspectingView />
    case "referrals":
      return <ReferralsView />
    case "settings":
      return <SettingsView />
    case "agent-performance":
      return <AgentPerformanceAnalytics />
    case "agent-activity":
      return <AgentActivityFeed />
    case "conversation":
      return <ConversationAnalyzer />
    case "workflow-builder":
      return <WorkflowBuilder />
    case "agent-health":
      return <AgentHealthDashboard />
    case "deliverability":
      return <DeliverabilityView />
    case "performance":
      return <PerformanceView />
    case "pipeline-velocity":
      return <PipelineVelocityView />
    case "ask":
      return <AskCopilot />
    case "deal-health":
      return <DealHealthView />
    case "finance":
      return <FinanceView />
    case "invoices":
      return <InvoicesView />
    case "contracts":
      return <ContractsView />
    case "unmatched-payments":
      return <UnmatchedPaymentsView />
    case "command-center":
      return <CommandCenter />
    default:
      return <HomeView />
  }
}

export function CrmShell() {
  return (
    <div className="h-screen flex flex-col overflow-hidden">
      <TopBar />
      <div className="flex-1 flex overflow-hidden">
        <Sidebar />
        <main className="flex-1 flex flex-col overflow-hidden">
          <MainContent />
        </main>
      </div>
    </div>
  )
}
