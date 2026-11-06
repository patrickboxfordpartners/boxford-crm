/**
 * agent.config.ts
 * Configuration for Boxford Partners Multi-Workspace CRM
 */

const agentConfig = {
  // Company identity
  name: 'Boxford Partners',
  title: 'Operating desk',
  brokerage: '', // Not applicable for multi-workspace
  phone: '',
  email: 'crm@boxfordpartners.com',

  // Brand — brass accent aligned with CSS --primary (HSL 38 45% 55%)
  accentColor: '#C9A04A',
  accentForeground: '#1C1917',

  // Site
  domain: 'crm.boxfordpartners.com',
  publicSite: 'boxfordpartners.com',

  // Multi-workspace mode
  multiWorkspace: true,
  workspaces: ['Real Estate', 'Consulting', 'Product', 'GravitasIndex'],

  // Markets (not applicable in multi-workspace mode)
  states: [],
  markets: [],

  // Integrations
  gravitasIndexEnabled: true,
  reviewSniperEnabled: false, // Only for real estate workspace
} as const;

export default agentConfig;
