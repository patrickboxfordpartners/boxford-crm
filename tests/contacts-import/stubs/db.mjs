let handler = async () => {
  throw new Error('sql stub not configured')
}

export function __setSql(fn) {
  handler = fn
}

export function sql(strings, ...values) {
  return handler(strings, ...values)
}
