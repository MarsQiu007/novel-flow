import { describe, expect, it } from 'vitest'
import { createAgentCacheKey } from '../../src/workflow/StepExecutor.js'
import { WorkflowStep } from '../../src/workflow/types.js'

describe('createAgentCacheKey', () => {
  it('returns the same key for equivalent objects with different property order', () => {
    const first = createAgentCacheKey(WorkflowStep.OUTLINE_GENERATION, {
      userInput: 'hello',
      projectId: 1,
      nested: {
        beta: 2,
        alpha: 1,
      },
    })

    const second = createAgentCacheKey(WorkflowStep.OUTLINE_GENERATION, {
      nested: {
        alpha: 1,
        beta: 2,
      },
      projectId: 1,
      userInput: 'hello',
    })

    expect(second).toBe(first)
  })
})
