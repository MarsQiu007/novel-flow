import type { WorkflowNodeId } from '@/types'

export type WorkflowStageKey = 'book' | 'volume' | 'chapter'
export type WorkflowPanelNodeStatus = 'pending' | 'running' | 'completed' | 'failed' | 'paused' | 'rollback'

export interface WorkflowBlueprintNode {
  nodeId: WorkflowNodeId
  step: number
  stage: WorkflowStageKey
  agentName: string
  label: string
  hint: string
}

export interface WorkflowAgentState {
  name: string
  status?: 'idle' | 'running' | 'completed' | 'failed'
  progress?: number
}

export interface WorkflowPanelNode extends WorkflowBlueprintNode {
  progress: number
  callCount: number
  status: WorkflowPanelNodeStatus
  isCurrent: boolean
  isRunning: boolean
}

export interface WorkflowStageMeta {
  label: string
  description: string
}

export interface WorkflowNodeGroup {
  key: WorkflowStageKey
  label: string
  description: string
  nodes: WorkflowPanelNode[]
}

export function resolveWorkflowNodeStatus(
  node: Pick<WorkflowPanelNode, 'nodeId'>,
  isCurrent: boolean,
  workflowStatus: string | undefined,
  completedStepCounts: Record<string, number>,
  agentStatus?: 'idle' | 'running' | 'completed' | 'failed',
): WorkflowPanelNodeStatus {
  const completedCount = completedStepCounts[node.nodeId] ?? 0

  if (isCurrent && workflowStatus && workflowStatus !== 'connected' && workflowStatus !== 'pending') {
    return workflowStatus as WorkflowPanelNodeStatus
  }

  if (agentStatus === 'running') return 'running'
  if (agentStatus === 'failed') return 'failed'
  if (completedCount > 0 || agentStatus === 'completed') return 'completed'
  return 'pending'
}

export function resolveWorkflowNodeProgress(
  node: Pick<WorkflowPanelNode, 'step'>,
  status: WorkflowPanelNodeStatus,
  currentStep: number,
  workflowProgress: number | undefined,
  agentProgress?: number,
): number {
  if (typeof agentProgress === 'number') {
    return Math.max(0, Math.min(100, Math.round(agentProgress)))
  }

  if (status === 'completed') {
    return 100
  }

  if (currentStep === node.step) {
    return Math.max(0, Math.min(100, Math.round(workflowProgress ?? 0)))
  }

  return 0
}

export function resolveWorkflowNodeCallCount(
  node: Pick<WorkflowPanelNode, 'nodeId'>,
  isCurrent: boolean,
  workflowStatus: string | undefined,
  completedStepCounts: Record<string, number>,
  hasAgentState: boolean,
): number {
  const completedCount = completedStepCounts[node.nodeId] ?? 0
  const isActiveCurrent = isCurrent && !!workflowStatus && workflowStatus !== 'connected' && workflowStatus !== 'pending' && workflowStatus !== 'completed'

  if (isActiveCurrent) {
    return Math.max(1, completedCount + 1)
  }

  if (completedCount > 0) {
    return completedCount
  }

  return hasAgentState ? 1 : 0
}

export function buildWorkflowNodes(input: {
  blueprintNodes: WorkflowBlueprintNode[]
  currentStep: number
  workflowStatus?: string
  workflowProgress?: number
  completedStepCounts: Record<string, number>
  agents: WorkflowAgentState[]
}): WorkflowPanelNode[] {
  return input.blueprintNodes.map((node) => {
    const agent = input.agents.find((item) => item.name === node.agentName)
    const isCurrent = input.currentStep === node.step
    const status = resolveWorkflowNodeStatus(node, isCurrent, input.workflowStatus, input.completedStepCounts, agent?.status)
    const progress = resolveWorkflowNodeProgress(node, status, input.currentStep, input.workflowProgress, agent?.progress)
    const callCount = resolveWorkflowNodeCallCount(node, isCurrent, input.workflowStatus, input.completedStepCounts, !!agent)

    return {
      ...node,
      progress,
      callCount,
      status,
      isCurrent,
      isRunning: status === 'running',
    }
  })
}

export function buildWorkflowNodeGroups(
  nodes: WorkflowPanelNode[],
  stageMeta: Record<WorkflowStageKey, WorkflowStageMeta>,
): WorkflowNodeGroup[] {
  const order: WorkflowStageKey[] = ['book', 'volume', 'chapter']
  return order.map((key) => ({
    key,
    ...stageMeta[key],
    nodes: nodes.filter((node) => node.stage === key),
  }))
}

export function getWorkflowGroupCompletedCount(nodes: WorkflowPanelNode[]): number {
  return nodes.filter((node) => node.status === 'completed').length
}

export function getWorkflowGroupProgress(nodes: WorkflowPanelNode[]): number {
  if (!nodes.length) {
    return 0
  }

  const total = nodes.reduce((sum, node) => sum + node.progress, 0)
  return Math.round(total / nodes.length)
}

export function isWorkflowGroupActive(nodes: WorkflowPanelNode[]): boolean {
  return nodes.some((node) => node.isCurrent || node.status === 'running' || node.status === 'rollback' || node.status === 'paused')
}

export function isWorkflowGroupTraversed(nodes: WorkflowPanelNode[]): boolean {
  return nodes.some((node) => node.callCount > 0 || node.status === 'completed')
}

export function getWorkflowGroupStatus(nodes: WorkflowPanelNode[]): WorkflowPanelNodeStatus | 'mixed' {
  if (nodes.some((node) => node.status === 'failed')) return 'failed'
  if (nodes.some((node) => node.status === 'rollback')) return 'rollback'
  if (nodes.some((node) => node.status === 'running')) return 'running'
  if (nodes.some((node) => node.status === 'paused')) return 'paused'
  if (nodes.every((node) => node.status === 'completed')) return 'completed'
  if (nodes.some((node) => node.callCount > 0)) return 'mixed'
  return 'pending'
}

export function selectCurrentWorkflowNode(nodes: WorkflowPanelNode[]): WorkflowPanelNode | null {
  return nodes.find((node) => node.isRunning)
    ?? nodes.find((node) => node.isCurrent)
    ?? nodes.filter((node) => node.callCount > 0).slice(-1)[0]
    ?? null
}

export function selectRecentWorkflowNodes(nodes: WorkflowPanelNode[]): WorkflowPanelNode[] {
  return nodes
    .filter((node) => node.callCount > 0 && !node.isCurrent)
    .slice(-3)
    .reverse()
}

export function selectUpcomingWorkflowNodes(nodes: WorkflowPanelNode[], currentStep: number): WorkflowPanelNode[] {
  return nodes.filter((node) => node.step > currentStep).slice(0, 3)
}
