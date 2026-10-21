export interface SourcingTown {
  town: string
  state: string
  market: string
}

const MARKETS: Array<{ market: string; state: string; towns: string[] }> = [
  {
    market: 'nh-seacoast',
    state: 'NH',
    towns: ['Portsmouth', 'Exeter', 'Hampton', 'Rye', 'Dover', 'Newmarket', 'Stratham', 'Greenland'],
  },
  {
    market: 'nh-lakes-region',
    state: 'NH',
    towns: ['Meredith', 'Laconia', 'Wolfeboro', 'Moultonborough', 'Gilford', 'Sanbornton'],
  },
  {
    market: 'ma-north-shore',
    state: 'MA',
    towns: ['Beverly', 'Salem', 'Marblehead', 'Newburyport', 'Ipswich', 'Gloucester', 'Danvers', 'Hamilton'],
  },
]

export const SOURCING_TOWNS: SourcingTown[] = MARKETS.flatMap(m =>
  m.towns.map(town => ({ town, state: m.state, market: m.market }))
)
