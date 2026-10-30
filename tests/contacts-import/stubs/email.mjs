let handler = async () => {
  throw new Error('sendEmail stub not configured')
}

export function __setSendEmail(fn) {
  handler = fn
}

export function sendEmail(params) {
  return handler(params)
}
