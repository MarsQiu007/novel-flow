import { describe, expect, it } from 'vitest'
import {
  buildWorkflowNodes,
  buildWorkflowNodeGroups,
  getWorkflowGroupCompletedCount,
  getWorkflowGroupProgress,
  getWorkflowGroupStatus,
  isWorkflowGroupActive,
  isWorkflowGroupTraversed,
  selectCurrentWorkflowNode,
  selectRecentWorkflowNodes,
  selectUpcomingWorkflowNodes,
  type WorkflowBlueprintNode,
  type WorkflowPanelNode,
} from './projectDetailWorkflow'

const blueprintNodes: WorkflowBlueprintNode[] = [
  { nodeId: 'A', step: 1, stage: 'book', agentName: 'OutlineAgent', label: '大纲生成', hint: '生成骨架' },
  { nodeId: 'B', step: 2, stage: 'book', agentName: 'FactionDesignAgent', label: '阵营设计', hint: '建立冲突' },
  { nodeId: 'C', step: 3, stage: 'chapter', agentName: 'CharacterAgent', label: '人物设计', hint: '补齐人物' },
]

describe('projectDetailWorkflow', () => {
  it('builds workflow nodes from blueprint, current step and agent states', () => {
    const nodes = buildWorkflowNodes({
      blueprintNodes,
      currentStep: 2,
      workflowStatus: 'running',
      workflowProgress: 48,
      completedStepCounts: { A: 1 },
      agents: [
        { name: 'OutlineAgent', status: 'completed', progress: 100 },
        { name: 'FactionDesignAgent', status: 'running', progress: 48 },
      ],
    })

    expect(nodes).toEqual([
      expect.objectContaining({ nodeId: 'A', status: 'completed', progress: 100, callCount: 1, isCurrent: false, isRunning: false }),
      expect.objectContaining({ nodeId: 'B', status: 'running', progress: 48, callCount: 1, isCurrent: true, isRunning: true }),
      expect.objectContaining({ nodeId: 'C', status: 'pending', progress: 0, callCount: 0, isCurrent: false, isRunning: false }),
    ])
  })

  it('builds grouped workflow nodes by stage order', () => {
    const nodes: WorkflowPanelNode[] = [
      { ...blueprintNodes[0], status: 'completed', progress: 100, callCount: 1, isCurrent: false, isRunning: false },
      { ...blueprintNodes[1], status: 'running', progress: 50, callCount: 1, isCurrent: true, isRunning: true },
      { ...blueprintNodes[2], status: 'pending', progress: 0, callCount: 0, isCurrent: false, isRunning: false },
    ]

    const groups = buildWorkflowNodeGroups(nodes, {
      book: { label: '全书搭建', description: 'book desc' },
      volume: { label: '卷级编排', description: 'volume desc' },
      chapter: { label: '章节落地', description: 'chapter desc' },
    })

    expect(groups.map((group) => [group.key, group.nodes.length])).toEqual([
      ['book', 2],
      ['volume', 0],
      ['chapter', 1],
    ])
  })

  it('computes group status, progress and traversal helpers', () => {
    const nodes: WorkflowPanelNode[] = [
      { ...blueprintNodes[0], status: 'completed', progress: 100, callCount: 1, isCurrent: false, isRunning: false },
      { ...blueprintNodes[1], status: 'running', progress: 40, callCount: 1, isCurrent: true, isRunning: true },
    ]

    expect(getWorkflowGroupCompletedCount(nodes)).toBe(1)
    expect(getWorkflowGroupProgress(nodes)).toBe(70)
    expect(getWorkflowGroupStatus(nodes)).toBe('running')
    expect(isWorkflowGroupActive(nodes)).toBe(true)
    expect(isWorkflowGroupTraversed(nodes)).toBe(true)
  })

  it('selects current, recent and upcoming workflow nodes', () => {
    const nodes: WorkflowPanelNode[] = [
      { ...blueprintNodes[0], status: 'completed', progress: 100, callCount: 1, isCurrent: false, isRunning: false },
      { ...blueprintNodes[1], status: 'running', progress: 50, callCount: 1, isCurrent: true, isRunning: true },
      { ...blueprintNodes[2], status: 'pending', progress: 0, callCount: 0, isCurrent: false, isRunning: false },
    ]

    expect(selectCurrentWorkflowNode(nodes)?.nodeId).toBe('B')
    expect(selectRecentWorkflowNodes(nodes).map((node) => node.nodeId)).toEqual(['A'])
    expect(selectUpcomingWorkflowNodes(nodes, 2).map((node) => node.nodeId)).toEqual(['C'])
  })

  it('returns pending for untouched groups and mixed for traversed non-terminal groups', () => {
    const pendingNodes: WorkflowPanelNode[] = [
      { ...blueprintNodes[2], status: 'pending', progress: 0, callCount: 0, isCurrent: false, isRunning: false },
    ]

    const mixedNodes: WorkflowPanelNode[] = [
      { ...blueprintNodes[0], status: 'completed', progress: 100, callCount: 1, isCurrent: false, isRunning: false },
      { ...blueprintNodes[1], status: 'pending', progress: 0, callCount: 1, isCurrent: false, isRunning: false },
    ]

    expect(getWorkflowGroupStatus(pendingNodes)).toBe('pending')
    expect(getWorkflowGroupStatus(mixedNodes)).toBe('mixed')
  })
})
