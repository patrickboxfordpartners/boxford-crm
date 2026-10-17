# boxfordCRM

A credibility-driven, multi-workspace CRM platform built by Boxford Partners for managing contacts, deals, and relationships across Real Estate, Consulting, and Product businesses.

## Overview

boxfordCRM is an infrastructure-grade customer relationship management system that emphasizes credibility scoring and trust signals. Built with a Stripe/Linear-inspired dark mode interface, it provides separate workspace management for different business verticals while maintaining a unified contact and pipeline view.

## Features

- **Multi-Workspace Architecture** - Separate Real Estate, Consulting, and Product workspaces with unified data
- **Credibility Scoring** - Track trust signals and credibility scores for every contact
- **Gravitas Integration** - Auto-classify inbox inquiries as Opportunity, Risk, Noise, or Reputation
- **Visual Pipeline Management** - Kanban-style deal tracking with drag-and-drop
- **Task Management** - Link tasks to contacts with due dates and priority levels
- **Activity Timeline** - Complete interaction history for every contact
- **Infrastructure-Grade UI** - Premium dark mode interface inspired by Stripe and Linear
- **Email Integration** - AWS SES integration for sending emails directly from the CRM

## Tech Stack

- **Framework:** Next.js 16 with App Router
- **UI:** React 19, TypeScript, Tailwind CSS, shadcn/ui components
- **Database:** Neon (Serverless PostgreSQL)
- **Authentication:** Clerk
- **Email:** AWS SES (via @aws-sdk/client-sesv2)
- **Charts:** Recharts
- **Forms:** React Hook Form + Zod validation
- **Deployment:** Vercel

## Installation

Node.js **22.15.0 or newer** is required (declared in `package.json` under
`engines.node`). Use a supported version locally and in CI. `npm run test:health`
checks this minimum before running tests, which use `node:module.registerHooks`.

```bash
# Install dependencies (legacy-peer-deps required for React 19)
npm install --legacy-peer-deps

# Set up environment variables (see below)
cp .env.example .env.local

# Run development server
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) to view the application.

## Environment Variables

Create a `.env.local` file with the following variables:

```bash
# Clerk Authentication
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_test_...
CLERK_SECRET_KEY=sk_test_...
NEXT_PUBLIC_CLERK_SIGN_IN_URL=/sign-in
NEXT_PUBLIC_CLERK_SIGN_UP_URL=/sign-up

# Neon Database
DATABASE_URL=postgresql://...

# AWS SES (Email)
AWS_REGION=us-east-1
AWS_ACCESS_KEY_ID=...
AWS_SECRET_ACCESS_KEY=...
AWS_SES_FROM_EMAIL=...

# Supabase (if using)
NEXT_PUBLIC_SUPABASE_URL=...
NEXT_PUBLIC_SUPABASE_ANON_KEY=...
```

## Database Setup

Run the Neon schema to create the required tables:

```bash
# Execute neon-schema.sql in your Neon console
# or use the Neon CLI
```

The schema includes tables for:
- Workspaces
- Contacts
- Companies
- Pipeline deals
- Tasks
- Activities
- Credibility scores

## Project Structure

```
boxford-crm/
├── app/
│   ├── page.tsx              # Main CRM interface
│   ├── sign-in/              # Clerk authentication pages
│   ├── sign-up/
│   ├── api/                  # API routes for database operations
│   └── layout.tsx            # Root layout with providers
├── components/
│   ├── crm-shell.tsx         # Main CRM shell component
│   ├── top-bar.tsx           # Header with workspace switcher
│   ├── sidebar.tsx           # Navigation sidebar
│   ├── contacts-view.tsx     # Contact management
│   ├── pipeline-view.tsx     # Kanban pipeline view
│   ├── tasks-view.tsx        # Task management
│   ├── inbox-view.tsx        # Gravitas inbox classification
│   ├── analytics-view.tsx    # Analytics dashboard
│   └── settings-view.tsx     # Settings panel
├── lib/
│   ├── workspace-context.tsx # Workspace state management
│   ├── db.ts                 # Neon database client
│   └── utils.ts              # Utility functions
├── neon-schema.sql           # Database schema
└── middleware.ts             # Clerk authentication middleware
```

## Deployment

The application is configured for deployment on Vercel:

1. Push code to GitHub
2. Import project to Vercel
3. Add environment variables in Vercel dashboard
4. Configure custom domain (crm.boxfordpartners.com)
5. Deploy

## Development Roadmap

### Phase 1: UI & Architecture ✅
- Infrastructure-grade dark mode UI
- Multi-workspace architecture
- Core views (Contacts, Pipeline, Tasks, Inbox, Analytics, Settings)

### Phase 2: Internal Tool Deployment 🔄
- ✅ Neon database schema
- ✅ Clerk authentication
- ✅ Vercel deployment setup
- ⏳ Database API routes
- ⏳ Production deployment to crm.boxfordpartners.com

### Phase 3: Commercial Product 📋
- Multi-user workspace collaboration
- Gravitas Index deep integration
- Stripe payment/subscription system
- Public marketing site
- Customer onboarding flow

## Scripts

```bash
npm run dev      # Start development server
npm run build    # Build for production
npm start        # Start production server
npm run lint     # Run ESLint
```

## License

Internal use only - Boxford Partners LLC

---

Built by [Boxford Partners](https://boxfordpartners.com) - Product studio for service and B2B companies
