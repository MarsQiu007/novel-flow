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

export interface WorkflowCycleSnapshot {
  currentVolumeNumber?: number | null
  currentChapterNumber?: number | null
  currentVolumeChapterTarget?: number | null
  totalVolumes?: number | null
  totalChaptersGenerated?: number | null
  totalChaptersTarget?: number | null
}

export interface WorkflowNodeGroup {
  key: WorkflowStageKey
  label: string
  description: string
  nodes: WorkflowPanelNode[]
}

export interface WorkflowCycleDisplay {
  currentVolumeLabel: string
  currentChapterLabel: string
  volumeProgressLabel: string
  chapterProgressLabel: string
  loopHint: string
}

export interface WorkflowStepContext {
  currentVolumeNumber?: number | null
  currentChapterNumber?: number | null
  currentVolumeChapterTarget?: number | null
  totalVolumes?: number | null
}

export interface ChapterLoopTimelineItem {
  key: 'plan' | 'world' | 'character' | 'write'
  label: string
  description: string
  status: 'pending' | 'active' | 'completed'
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

export function buildWorkflowCycleDisplay(snapshot: WorkflowCycleSnapshot | null | undefined): WorkflowCycleDisplay {
  const currentVolumeNumber = snapshot?.currentVolumeNumber ?? null
  const currentChapterNumber = snapshot?.currentChapterNumber ?? null
  const currentVolumeChapterTarget = snapshot?.currentVolumeChapterTarget ?? null
  const totalVolumes = snapshot?.totalVolumes ?? null
  const totalChaptersGenerated = snapshot?.totalChaptersGenerated ?? null
  const totalChaptersTarget = snapshot?.totalChaptersTarget ?? null

  return {
    currentVolumeLabel: currentVolumeNumber && totalVolumes
      ? `第 ${currentVolumeNumber} / ${totalVolumes} 卷`
      : currentVolumeNumber
        ? `第 ${currentVolumeNumber} 卷`
        : '等待卷级上下文',
    currentChapterLabel: currentChapterNumber
      ? `第 ${currentChapterNumber} 章`
      : '等待章级上下文',
    volumeProgressLabel: currentChapterNumber && currentVolumeChapterTarget
      ? `卷内进度 ${Math.min(currentChapterNumber, currentVolumeChapterTarget)} / ${currentVolumeChapterTarget}`
      : '卷内进度待建立',
    chapterProgressLabel: totalChaptersGenerated != null && totalChaptersTarget
      ? `全书章节 ${totalChaptersGenerated} / ${totalChaptersTarget}`
      : '全书进度待建立',
    loopHint: currentChapterNumber && currentVolumeChapterTarget
      ? (currentChapterNumber >= currentVolumeChapterTarget
        ? '当前章完成后将切换到下一卷规划。'
        : '当前卷尚未完成，流程会进入下一章规划并继续留在本卷内。')
      : '等待卷章循环启动后显示下一步。',
  }
}

export function resolveWorkflowStepRuntimeLabel(step: number | undefined, context: WorkflowStepContext | null | undefined): string {
  const currentVolumeNumber = context?.currentVolumeNumber ?? null
  const currentChapterNumber = context?.currentChapterNumber ?? null
  const currentVolumeChapterTarget = context?.currentVolumeChapterTarget ?? null

  if (step === 4) {
    return currentVolumeNumber ? `规划第 ${currentVolumeNumber} 卷` : '卷规划'
  }

  if (step === 5) {
    if (currentChapterNumber && currentVolumeChapterTarget) {
      return `规划第 ${currentChapterNumber} 章（本卷 ${currentChapterNumber} / ${currentVolumeChapterTarget}）`
    }

    return currentChapterNumber ? `规划第 ${currentChapterNumber} 章` : '章节规划'
  }

  if (step === 8) {
    return currentChapterNumber ? `生成第 ${currentChapterNumber} 章正文` : '内容生成'
  }

  return ''
}

export function buildChapterLoopTimeline(step: number | undefined, reason?: string | null): ChapterLoopTimelineItem[] {
  const phaseOrder: Array<ChapterLoopTimelineItem['key']> = ['plan', 'world', 'character', 'write']
  const stepPhaseMap: Record<number, ChapterLoopTimelineItem['key']> = {
    5: 'plan',
    6: 'world',
    7: 'character',
    8: 'write',
  }
  const activePhase = step ? stepPhaseMap[step] : undefined

  const baseDescriptions: Record<ChapterLoopTimelineItem['key'], string> = {
    plan: '为当前章节拆解目标、摘要和关键事件。',
    world: '刷新与本章相关的世界设定和环境上下文。',
    character: '校准人物状态、关系和行为一致性。',
    write: '生成当前章节正文，并通过质量与长度门禁。',
  }

  return phaseOrder.map((key, index) => {
    const activeIndex = activePhase ? phaseOrder.indexOf(activePhase) : -1
    const status: ChapterLoopTimelineItem['status'] = activeIndex === -1
      ? 'pending'
      : index < activeIndex
        ? 'completed'
        : index === activeIndex
          ? 'active'
          : 'pending'

    return {
      key,
      label: key === 'plan'
        ? '章节规划'
        : key === 'world'
          ? '世界刷新'
          : key === 'character'
            ? '人物刷新'
            : '正文生成',
      description: status === 'active' && reason
        ? `${baseDescriptions[key]} 当前原因：${reason}`
        : baseDescriptions[key],
      status,
    }
  })
}
