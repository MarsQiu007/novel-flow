export const DEFAULT_AGENT_TIMEOUT_MS = 20 * 60 * 1000

export function resolveAgentTimeoutMs(env: NodeJS.ProcessEnv = process.env): number {
  const rawValue = env.AGENT_TIMEOUT_MS
  const parsedValue = Number.parseInt(rawValue ?? `${DEFAULT_AGENT_TIMEOUT_MS}`, 10)

  if (Number.isFinite(parsedValue) && parsedValue > 0) {
    return parsedValue
  }

  return DEFAULT_AGENT_TIMEOUT_MS
}
