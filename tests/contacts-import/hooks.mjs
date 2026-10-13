const stubs = {
  '@/lib/db': './stubs/db.mjs',
  '@clerk/nextjs/server': './stubs/clerk.mjs',
  'next/server': './stubs/next-server.mjs',
}

export async function resolve(specifier, context, nextResolve) {
  const stub = stubs[specifier]
  if (stub) {
    return {
      shortCircuit: true,
      url: new URL(stub, import.meta.url).href,
    }
  }
  return nextResolve(specifier, context)
}
