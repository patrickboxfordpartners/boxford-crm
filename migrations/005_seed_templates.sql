INSERT INTO proposal_templates (name, slug, category, description, template_data) VALUES
(
  'Modern Website Rebuild',
  'website-rebuild',
  'website-rebuild',
  'Complete website redesign and rebuild on modern tech stack with SEO, mobile optimization, and analytics.',
  '{
    "defaultPhases": [
      {"name": "Discovery & Strategy", "description": "Audit current site, define goals, wireframe key pages", "deliverables": ["Site audit report", "Wireframes (5-8 pages)", "Content strategy document", "SEO keyword research"], "timeline": "1-2 weeks"},
      {"name": "Design & Development", "description": "Visual design, responsive build, CMS setup", "deliverables": ["Custom responsive design", "Mobile-optimized build", "CMS integration", "Contact forms", "Google Analytics 4 setup"], "timeline": "3-4 weeks"},
      {"name": "Launch & Optimize", "description": "QA testing, SEO setup, performance tuning, go-live", "deliverables": ["Cross-browser QA", "SEO meta tags + sitemap", "Performance optimization", "301 redirects from old URLs", "Launch support"], "timeline": "1 week"}
    ],
    "pricingRanges": {"foundation": "$3,500 - $6,000", "growth": "$6,000 - $12,000", "enterprise": "$12,000 - $20,000"},
    "boilerplateSections": {
      "whyBoxford": ["Sub-3-second load times on every site we build", "SEO-first architecture that ranks from day one", "Ongoing support and iteration, not a build-and-disappear agency"],
      "nextSteps": ["Schedule a 30-minute discovery call", "Review and approve wireframes", "Content preparation (we provide templates)", "Launch within 6 weeks"]
    }
  }'::jsonb
),
(
  'AI Integration & Automation',
  'ai-integration',
  'ai-integration',
  'Integrate AI capabilities into existing workflows: chatbots, content generation, data analysis, or custom AI tools.',
  '{
    "defaultPhases": [
      {"name": "AI Audit & Strategy", "description": "Identify highest-ROI AI opportunities in current workflow", "deliverables": ["AI opportunity map", "ROI projections per use case", "Tool/model recommendations", "Data readiness assessment"], "timeline": "1 week"},
      {"name": "Build & Integrate", "description": "Develop AI features, integrate with existing systems", "deliverables": ["Custom AI pipeline", "API integrations", "Testing + edge case handling", "Staff training documentation"], "timeline": "2-4 weeks"},
      {"name": "Deploy & Monitor", "description": "Production deployment, monitoring setup, iteration", "deliverables": ["Production deployment", "Usage analytics dashboard", "Cost monitoring alerts", "30-day optimization period"], "timeline": "1 week"}
    ],
    "pricingRanges": {"foundation": "$5,000 - $10,000", "growth": "$10,000 - $20,000", "enterprise": "$20,000 - $40,000"},
    "boilerplateSections": {
      "whyBoxford": ["We build AI into your existing workflow, not a separate tool nobody uses", "Cost-controlled AI: we monitor token spend and optimize automatically", "Production-grade, not a demo — handles edge cases and scales with your business"],
      "nextSteps": ["AI opportunity workshop (60 min)", "Prioritize top 2-3 use cases", "Proof of concept on highest-ROI item", "Full build within 4-6 weeks"]
    }
  }'::jsonb
),
(
  'CRM & Email Automation',
  'crm-setup',
  'crm-automation',
  'Set up or migrate CRM, build email sequences, automate lead nurturing and client communication.',
  '{
    "defaultPhases": [
      {"name": "CRM Architecture", "description": "Design pipeline stages, contact fields, automation rules", "deliverables": ["Pipeline design document", "Custom field mapping", "Lead scoring criteria", "Integration requirements"], "timeline": "1 week"},
      {"name": "Build & Migrate", "description": "Set up CRM, import data, build email sequences", "deliverables": ["CRM setup and configuration", "Data migration from existing system", "5-7 email sequence templates", "Form integrations", "Lead routing rules"], "timeline": "2-3 weeks"},
      {"name": "Train & Launch", "description": "Team training, go-live, first-month optimization", "deliverables": ["Team training session (recorded)", "Quick-reference guides", "First-month health check", "Sequence performance report"], "timeline": "1 week"}
    ],
    "pricingRanges": {"foundation": "$4,000 - $8,000", "growth": "$8,000 - $15,000", "enterprise": "$15,000 - $25,000"},
    "boilerplateSections": {
      "whyBoxford": ["We build CRMs people actually use, not shelf-ware", "Email sequences that sound human, not automated", "Full integration with your existing tools — no data silos"],
      "nextSteps": ["Map current sales process (we guide you)", "Approve pipeline stages and fields", "Provide existing contact data for migration", "Go live within 4-5 weeks"]
    }
  }'::jsonb
),
(
  'Full Digital Transformation',
  'full-transformation',
  'full-transformation',
  'End-to-end digital overhaul: new website, CRM, email automation, AI tools, and analytics — unified strategy.',
  '{
    "defaultPhases": [
      {"name": "Strategy & Architecture", "description": "Full digital audit, unified strategy across web, CRM, AI, and marketing", "deliverables": ["Digital transformation roadmap", "Technology architecture plan", "Integration blueprint", "90-day milestone schedule"], "timeline": "1-2 weeks"},
      {"name": "Foundation Build", "description": "Website redesign, CRM setup, analytics infrastructure", "deliverables": ["Modern responsive website", "CRM with pipeline stages", "Google Analytics 4 + conversion tracking", "Email infrastructure", "Contact forms with CRM integration"], "timeline": "4-6 weeks"},
      {"name": "AI & Automation Layer", "description": "Add AI features, build email sequences, automate workflows", "deliverables": ["AI chatbot or content tool", "5-10 email sequences", "Lead scoring automation", "Automated reporting dashboard"], "timeline": "2-3 weeks"},
      {"name": "Optimize & Scale", "description": "Performance tuning, team training, ongoing retainer setup", "deliverables": ["Performance audit + fixes", "Team training (recorded)", "Monthly retainer kickoff", "Quarterly review schedule"], "timeline": "1-2 weeks"}
    ],
    "pricingRanges": {"foundation": "$15,000 - $25,000", "growth": "$25,000 - $40,000", "enterprise": "$40,000 - $60,000+"},
    "boilerplateSections": {
      "whyBoxford": ["One team, one strategy — no handoffs between agencies", "AI-native from day one, not bolted on later", "We measure everything — monthly ROI reports, not vanity metrics", "Ongoing partnership, not a project with an end date"],
      "nextSteps": ["Half-day strategy workshop", "Approve transformation roadmap", "Phase 1 kickoff within 2 weeks", "Full deployment within 10-12 weeks"]
    }
  }'::jsonb
),
(
  'Marketing Automation',
  'marketing-automation',
  'marketing-automation',
  'Build automated marketing engine: email drips, social scheduling, lead magnets, landing pages, and analytics.',
  '{
    "defaultPhases": [
      {"name": "Marketing Audit", "description": "Assess current channels, identify gaps, plan automation strategy", "deliverables": ["Channel performance audit", "Competitor analysis", "Automation opportunity map", "Content calendar framework"], "timeline": "1 week"},
      {"name": "Build Automation Engine", "description": "Set up email platform, build sequences, create landing pages", "deliverables": ["Email platform setup", "5-8 automated sequences", "2-3 landing pages", "Lead magnet delivery system", "Social scheduling setup"], "timeline": "2-3 weeks"},
      {"name": "Launch & Measure", "description": "Go live, track metrics, optimize for first 30 days", "deliverables": ["Campaign launch", "Analytics dashboard", "A/B test framework", "30-day optimization report", "Playbook for ongoing management"], "timeline": "1-2 weeks"}
    ],
    "pricingRanges": {"foundation": "$4,000 - $8,000", "growth": "$8,000 - $15,000", "enterprise": "$15,000 - $30,000"},
    "boilerplateSections": {
      "whyBoxford": ["Marketing that runs while you sleep — not just scheduled posts", "Every sequence is tested and optimized, not set-and-forget", "We build the system AND teach your team to run it"],
      "nextSteps": ["Marketing audit call (45 min)", "Approve automation sequences", "Content preparation (templates provided)", "First campaigns live within 4-5 weeks"]
    }
  }'::jsonb
)
ON CONFLICT (slug) DO NOTHING;
