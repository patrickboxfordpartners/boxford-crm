/**
 * agent.config.ts
 * White-label configuration for this CRM deployment.
 * One file per client. Everything else in the codebase is generic.
 */

const agentConfig = {
  // Agent identity
  name: 'Anne Metthe',
  title: 'REALTOR®',
  brokerage: 'eXp Realty',
  phone: '(603) 929-3329',
  email: 'anne@annemetthe.com',

  // Brand
  accentColor: '#2a5e45',       // deep forest green
  accentForeground: '#ffffff',

  // Site
  domain: 'crm.annemetthe.com',
  publicSite: 'annemetthe.com',

  // Markets (NH + MA)
  states: ['NH', 'MA'],
  markets: [
    'Portsmouth',
    'Rye',
    'New Castle',
    'Exeter',
    'Bedford',
    'Meredith',
    'Newburyport',
    'Andover',
    'North Shore',
    'Lakes Region',
  ],

  // Integrations
  gravitasIndexEnabled: true,
  reviewSniperEnabled: true,
} as const;

export default agentConfig;
