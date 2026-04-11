import { describe, expect, it } from 'vitest'
import {
  clearNormalizedAgentModelConfigCache,
  getNormalizedAgentModelConfig,
} from '../../src/workflow/agentModelConfig.js'

describe('agentModelConfig cache', () => {
  it('returns the same normalized config reference for the same raw value', () => {
    const raw = JSON.stringify({
      OutlineAgent: {
        modelName: 'test-model',
        allowedSkills: ['outline'],
      },
    })

    const first = getNormalizedAgentModelConfig(raw)
    const second = getNormalizedAgentModelConfig(raw)

    expect(second).toBe(first)
  })

  it('creates a new normalized config reference after clearing cache', () => {
    const raw = JSON.stringify({ OutlineAgent: 'test-model' })
    const first = getNormalizedAgentModelConfig(raw)

    clearNormalizedAgentModelConfigCache()

    const second = getNormalizedAgentModelConfig(raw)
    expect(second).not.toBe(first)
  })
})
