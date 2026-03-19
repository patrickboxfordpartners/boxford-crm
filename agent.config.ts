/**
 * agent.config.ts
 * Configuration for Boxford Partners Multi-Workspace CRM
 */

const agentConfig = {
  // Company identity
  name: 'Boxford Partners',
  title: 'Multi-Workspace CRM',
  brokerage: '', // Not applicable for multi-workspace
  phone: '',
  email: 'crm@boxfordpartners.com',

  // Brand
  accentColor: '#1a1a1a',       // dark gray/black
  accentForeground: '#ffffff',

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
