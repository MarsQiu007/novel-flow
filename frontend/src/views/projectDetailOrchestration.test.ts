import { describe, expect, it } from 'vitest'
import {
  shouldLoadInitialOutline,
  deriveInitialOutlinePending,
  isSameWorkflowTick,
  planWorkflowSideEffects,
} from './projectDetailOrchestration'

describe('projectDetailOrchestration', () => {
  it('decides whether initial outline should load', () => {
    expect(shouldLoadInitialOutline({
      workflowState: { projectId: 3, currentStep: 2, status: 'running' },
      projectId: 3,
      outlineReady: true,
    })).toBe(true)

    expect(shouldLoadInitialOutline({
      workflowState: { projectId: 4, currentStep: 2, status: 'running' },
      projectId: 3,
      outlineReady: true,
    })).toBe(false)
  })

  it('derives initial outline pending state from workflow status', () => {
    expect(deriveInitialOutlinePending('running')).toBe(true)
    expect(deriveInitialOutlinePending('completed')).toBe(false)
    expect(deriveInitialOutlinePending(undefined)).toBe(false)
  })

  it('detects same workflow tick when meaningful fields match', () => {
    const previous = {
      projectId: 1,
      currentStep: 3,
      status: 'running',
      progress: 50,
      reason: 'ok',
      nodeId: 'C',
      validationIssues: ['a'],
    }

    expect(isSameWorkflowTick(previous, {
      ...previous,
      validationIssues: ['a'],
    })).toBe(true)

    expect(isSameWorkflowTick(previous, {
      ...previous,
      progress: 51,
    })).toBe(false)
  })

  it('plans workflow side effects for step progression and completion', () => {
    expect(planWorkflowSideEffects({
      state: {
        projectId: 1,
        currentStep: 3,
        status: 'running',
      },
      previous: {
        projectId: 1,
        currentStep: 2,
        status: 'running',
      },
      hasOutline: false,
    })).toEqual({
      syncAgents: true,
      reloadWorkflowOverview: true,
      outlinePending: true,
      reloadOutline: true,
      reloadCharacters: true,
      scheduleChapterRefresh: false,
      completionRefresh: false,
      cancelChapterRefresh: false,
    })

    expect(planWorkflowSideEffects({
      state: {
        projectId: 1,
        currentStep: 8,
        status: 'completed',
      },
      previous: {
        projectId: 1,
        currentStep: 7,
        status: 'running',
      },
      hasOutline: true,
    }).completionRefresh).toBe(true)
  })
})
