import { describe, expect, it } from 'vitest'
import type { AgentStatus } from '@/types'
import { mergeAgentsFromWorkflow, hasWorkflowStatusChanged, type WorkflowStatus } from './agent'

describe('mergeAgentsFromWorkflow', () => {
  it('切换到下一步骤时会把上一步骤收敛为 completed', () => {
    const existingAgents: AgentStatus[] = [
      {
        name: 'OutlineAgent',
        status: 'running',
        progress: 12,
        startedAt: 1000,
      },
    ]

    const nextStatus: WorkflowStatus = {
      projectId: 1,
      currentStep: 2,
      status: 'running',
      progress: 25,
      updatedAt: 2000,
    }

    const result = mergeAgentsFromWorkflow(existingAgents, nextStatus)

    expect(result).toEqual([
      {
        name: 'OutlineAgent',
        status: 'completed',
        progress: 100,
        startedAt: 1000,
        completedAt: 2000,
      },
      {
        name: 'FactionDesignAgent',
        status: 'running',
        progress: 25,
        startedAt: 2000,
        completedAt: undefined,
      },
    ])
  })

  it('rollback 事件不会把当前步骤继续显示为 running', () => {
    const existingAgents: AgentStatus[] = [
      {
        name: 'ChapterOutlineAgent',
        status: 'running',
        progress: 62,
        startedAt: 1000,
      },
    ]

    const rollbackStatus: WorkflowStatus = {
      projectId: 1,
      currentStep: 5,
      status: 'rollback',
      progress: 62,
      updatedAt: 3000,
    }

    const result = mergeAgentsFromWorkflow(existingAgents, rollbackStatus)

    expect(result).toEqual([
      {
        name: 'ChapterOutlineAgent',
        status: 'failed',
        progress: 62,
        startedAt: 1000,
        completedAt: 3000,
      },
    ])
  })
})

describe('hasWorkflowStatusChanged', () => {
  it('首次状态一定变化', () => {
    const next: WorkflowStatus = {
      projectId: 1,
      currentStep: 1,
      status: 'running',
      progress: 10,
      updatedAt: 1000,
    }

    expect(hasWorkflowStatusChanged(null, next)).toBe(true)
  })

  it('完全相同的状态不算变化', () => {
    const current: WorkflowStatus = {
      projectId: 1,
      currentStep: 2,
      status: 'running',
      progress: 50,
      reason: '正在生成',
      instanceId: 10,
      nodeId: 'B',
      checkpointId: 100,
      rollbackTarget: undefined,
      validationIssues: ['问题1'],
      updatedAt: 2000,
    }

    const next: WorkflowStatus = { ...current }

    expect(hasWorkflowStatusChanged(current, next)).toBe(false)
  })

  it('updatedAt 单独变化不算变化（不驱动重复刷新）', () => {
    const current: WorkflowStatus = {
      projectId: 1,
      currentStep: 2,
      status: 'running',
      progress: 50,
      updatedAt: 1000,
    }

    const next: WorkflowStatus = {
      ...current,
      updatedAt: 2000,
    }

    expect(hasWorkflowStatusChanged(current, next)).toBe(false)
  })

  it('projectId 变化算变化', () => {
    const current: WorkflowStatus = {
      projectId: 1,
      currentStep: 2,
      status: 'running',
      progress: 50,
      updatedAt: 1000,
    }

    const next: WorkflowStatus = {
      ...current,
      projectId: 2,
    }

    expect(hasWorkflowStatusChanged(current, next)).toBe(true)
  })

  it('currentStep 变化算变化', () => {
    const current: WorkflowStatus = {
      projectId: 1,
      currentStep: 2,
      status: 'running',
      progress: 50,
      updatedAt: 1000,
    }

    const next: WorkflowStatus = {
      ...current,
      currentStep: 3,
    }

    expect(hasWorkflowStatusChanged(current, next)).toBe(true)
  })

  it('status 变化算变化', () => {
    const current: WorkflowStatus = {
      projectId: 1,
      currentStep: 2,
      status: 'running',
      progress: 50,
      updatedAt: 1000,
    }

    const next: WorkflowStatus = {
      ...current,
      status: 'completed',
    }

    expect(hasWorkflowStatusChanged(current, next)).toBe(true)
  })

  it('progress 变化算变化', () => {
    const current: WorkflowStatus = {
      projectId: 1,
      currentStep: 2,
      status: 'running',
      progress: 50,
      updatedAt: 1000,
    }

    const next: WorkflowStatus = {
      ...current,
      progress: 90,
    }

    expect(hasWorkflowStatusChanged(current, next)).toBe(true)
  })

  it('reason 变化算变化', () => {
    const current: WorkflowStatus = {
      projectId: 1,
      currentStep: 2,
      status: 'paused',
      progress: 50,
      reason: '等待确认',
      updatedAt: 1000,
    }

    const next: WorkflowStatus = {
      ...current,
      reason: '继续执行',
    }

    expect(hasWorkflowStatusChanged(current, next)).toBe(true)
  })

  it('validationIssues 数量变化算变化', () => {
    const current: WorkflowStatus = {
      projectId: 1,
      currentStep: 2,
      status: 'running',
      progress: 50,
      validationIssues: ['问题1'],
      updatedAt: 1000,
    }

    const next: WorkflowStatus = {
      ...current,
      validationIssues: ['问题1', '问题2'],
    }

    expect(hasWorkflowStatusChanged(current, next)).toBe(true)
  })

  it('validationIssues 内容变化算变化', () => {
    const current: WorkflowStatus = {
      projectId: 1,
      currentStep: 2,
      status: 'running',
      progress: 50,
      validationIssues: ['问题1'],
      updatedAt: 1000,
    }

    const next: WorkflowStatus = {
      ...current,
      validationIssues: ['问题2'],
    }

    expect(hasWorkflowStatusChanged(current, next)).toBe(true)
  })

  it('validationIssues 顺序变化不算变化（数组按索引比较）', () => {
    const current: WorkflowStatus = {
      projectId: 1,
      currentStep: 2,
      status: 'running',
      progress: 50,
      validationIssues: ['问题1', '问题2'],
      updatedAt: 1000,
    }

    const next: WorkflowStatus = {
      ...current,
      validationIssues: ['问题1', '问题2'],
    }

    expect(hasWorkflowStatusChanged(current, next)).toBe(false)
  })

  it('validationIssues 从无到有算变化', () => {
    const current: WorkflowStatus = {
      projectId: 1,
      currentStep: 2,
      status: 'running',
      progress: 50,
      updatedAt: 1000,
    }

    const next: WorkflowStatus = {
      ...current,
      validationIssues: ['新问题'],
    }

    expect(hasWorkflowStatusChanged(current, next)).toBe(true)
  })

  it('validationIssues 从有到无算变化', () => {
    const current: WorkflowStatus = {
      projectId: 1,
      currentStep: 2,
      status: 'running',
      progress: 50,
      validationIssues: ['已解决问题'],
      updatedAt: 1000,
    }

    const next: WorkflowStatus = {
      ...current,
      validationIssues: undefined,
    }

    expect(hasWorkflowStatusChanged(current, next)).toBe(true)
  })

  it('checkpointId 变化算变化', () => {
    const current: WorkflowStatus = {
      projectId: 1,
      currentStep: 2,
      status: 'running',
      progress: 50,
      checkpointId: 100,
      updatedAt: 1000,
    }

    const next: WorkflowStatus = {
      ...current,
      checkpointId: 200,
    }

    expect(hasWorkflowStatusChanged(current, next)).toBe(true)
  })

  it('rollbackTarget 变化算变化', () => {
    const current: WorkflowStatus = {
      projectId: 1,
      currentStep: 2,
      status: 'rollback',
      progress: 50,
      rollbackTarget: 'A',
      updatedAt: 1000,
    }

    const next: WorkflowStatus = {
      ...current,
      rollbackTarget: 'B',
    }

    expect(hasWorkflowStatusChanged(current, next)).toBe(true)
  })

  it('多个字段同时变化时正确检测变化', () => {
    const current: WorkflowStatus = {
      projectId: 1,
      currentStep: 2,
      status: 'running',
      progress: 50,
      updatedAt: 1000,
    }

    const next: WorkflowStatus = {
      projectId: 1,
      currentStep: 3,
      status: 'completed',
      progress: 100,
      updatedAt: 2000,
    }

    expect(hasWorkflowStatusChanged(current, next)).toBe(true)
  })
})