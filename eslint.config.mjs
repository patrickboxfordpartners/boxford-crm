import next from 'eslint-config-next'

const eslintConfig = [
  {
    ignores: [
      '.next/**',
      'node_modules/**',
      'next-env.d.ts',
      'public/**',
    ],
  },
  ...next,
  {
    // Ratchet: these (mostly new React 19 compiler) rules currently fire across
    // the existing codebase. Keep them visible as warnings rather than blocking
    // errors so `npm run lint` gives signal without failing on legacy patterns.
    // Tighten back to "error" as they are cleaned up.
    rules: {
      'react-hooks/set-state-in-effect': 'warn',
      'react-hooks/immutability': 'warn',
      'react-hooks/static-components': 'warn',
      'react-hooks/purity': 'warn',
      'react-hooks/refs': 'warn',
      'react/no-unescaped-entities': 'warn',
    },
  },
]

export default eslintConfig
