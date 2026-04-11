import { describe, expect, it } from 'vitest'
import { DEFAULT_AGENT_TIMEOUT_MS, resolveAgentTimeoutMs } from '../../src/workflow/agentTimeout.js'

describe('agentTimeout', () => {
  it('uses 20 minutes as the default agent timeout', () => {
    expect(DEFAULT_AGENT_TIMEOUT_MS).toBe(1_200_000)
    expect(resolveAgentTimeoutMs({})).toBe(1_200_000)
  })

  it('honors AGENT_TIMEOUT_MS when provided', () => {
    expect(resolveAgentTimeoutMs({ AGENT_TIMEOUT_MS: '900000' } as NodeJS.ProcessEnv)).toBe(900_000)
  })

  it('falls back to the default timeout for invalid values', () => {
    expect(resolveAgentTimeoutMs({ AGENT_TIMEOUT_MS: 'invalid' } as NodeJS.ProcessEnv)).toBe(1_200_000)
    expect(resolveAgentTimeoutMs({ AGENT_TIMEOUT_MS: '-1' } as NodeJS.ProcessEnv)).toBe(1_200_000)
  })
})
