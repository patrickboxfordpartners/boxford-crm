import { pathToFileURL } from 'node:url'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')

export async function resolve(specifier, context, nextResolve) {
  if (specifier === 'next/server') {
    return nextResolve(pathToFileURL(join(root, 'tests/stubs/next-server.mjs')).href, context)
  }
  if (specifier.startsWith('@/')) {
    const relative = specifier.slice(2)
    const filename = relative.endsWith('.ts') || relative.endsWith('.js') ? relative : `${relative}.ts`
    return nextResolve(pathToFileURL(join(root, filename)).href, context)
  }
  return nextResolve(specifier, context)
}
