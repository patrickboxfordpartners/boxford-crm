export interface Message {
  role: "system" | "user" | "assistant" | "tool"
  content: string
  tool_call_id?: string
}

export function compressMessages(
  messages: Message[],
  maxMessages: number = 20,
  summaryTruncateChars: number = 200
): Message[] {
  if (messages.length <= maxMessages) return messages

  const hasSystem = messages[0]?.role === "system"
  const systemMsg = hasSystem ? messages[0] : undefined
  const rest = hasSystem ? messages.slice(1) : messages
  const tail = rest.slice(-6)
  const middle = rest.slice(0, rest.length - 6)

  const truncated = middle.map(m => ({
    ...m,
    content: m.content.length > summaryTruncateChars
      ? m.content.slice(0, summaryTruncateChars)
      : m.content,
  }))

  const summaryContent =
    "[Earlier context summary]\n" +
    truncated.map(m => `${m.role}: ${m.content}`).join("\n")

  const summaryMessage: Message = { role: "user", content: summaryContent }

  return [
    ...(systemMsg ? [systemMsg] : []),
    summaryMessage,
    ...tail,
  ]
}

export function threadContext(
  previousOutputs: string[],
  currentTask: string,
  maxContextChars: number = 500
): string {
  const joined = previousOutputs.join("\n")
  const truncated = joined.length > maxContextChars
    ? joined.slice(0, maxContextChars)
    : joined
  return `Previous steps context:\n${truncated}\n\nYour task: ${currentTask}`
}

export const TOOL_RESULT_LIMIT = 16000

export function truncateToolResult(result: string): string {
  if (result.length <= TOOL_RESULT_LIMIT) return result
  return result.slice(0, TOOL_RESULT_LIMIT) + "...[truncated]"
}
