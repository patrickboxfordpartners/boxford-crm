let userId = 'user_test'

export function __setUserId(id) {
  userId = id
}

export async function auth() {
  return { userId }
}
