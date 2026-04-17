export type WorkflowNodeId = 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'G' | 'H' | 'I' | 'J' | 'K' | 'L' | 'M'

export type JudgeDecisionType = 'pass' | 'retry' | 'rollback' | 'pause'

export interface WorkflowNodeDefinition {
  id: WorkflowNodeId
  agentType: string
  judgeEnabled: boolean
  rollbackTargets: WorkflowNodeId[]
  checkpointable: boolean
  loopGroup?: 'book' | 'volume' | 'chapter'
}

export interface WorkflowLoopDefinition {
  id: string
  body: WorkflowNodeId[]
  exitCondition: 'chapter_completed' | 'volume_completed' | 'book_completed'
}

export interface WorkflowDefinition {
  id: string
  version: number
  entryNodeId: WorkflowNodeId
  nodes: WorkflowNodeDefinition[]
  loops: WorkflowLoopDefinition[]
}

export interface WorkflowPatch {
  targetCheckpointId?: number
  targetNodeId: WorkflowNodeId
  patchType: 'edit_artifact' | 'edit_input' | 'replan_branch'
  payload?: Record<string, unknown>
  reason: string
}

export interface WorkflowRevisionContext {
  summary: string
  userRequest: string
  changeType: string
  targetNodeId: WorkflowNodeId
  affectedChapterNumbers?: number[]
  affectedCharacterNames?: string[]
  startVolumeNumber?: number
  startChapterNumber?: number
  endChapterNumber?: number
  reason: string
  generatedAt: number
}

export interface JudgeDecision {
  decision: JudgeDecisionType
  reason: string
  rollbackTarget?: WorkflowNodeId
  issues?: string[]
  revisionNotes?: string
}

export interface WorkflowNodeRun {
  nodeId: WorkflowNodeId
  attemptNo: number
  agentName: string
  input: Record<string, unknown>
  output: unknown
  judgeDecision: JudgeDecision | null
  startedAt: number
  completedAt?: number
  status: 'running' | 'completed' | 'failed' | 'paused' | 'rollback'
}

export interface WorkflowAttemptInput {
  nodeId: WorkflowNodeId
  attemptNo: number
  agentName: string
  input: Record<string, unknown>
  output: unknown
  judgeDecision: JudgeDecision | null
  startedAt: number
  completedAt?: number
  status: 'running' | 'completed' | 'failed' | 'paused' | 'rollback'
}

export interface WorkflowCheckpoint {
  id: number
  nodeId: WorkflowNodeId
  stable: boolean
  version: number
  artifact: unknown
  inputSnapshot: Record<string, unknown>
  contextSnapshot: {
    chapterNumber?: number
    volumeNumber?: number
    cycleName?: string
  }
  createdAt: number
}

export interface WorkflowInstance {
  id: number
  projectId: number
  definitionId: string
  version: number
  status: 'pending' | 'running' | 'paused' | 'failed' | 'completed'
  currentNodeId: WorkflowNodeId
  currentLoopStack: Array<{ loopId: string; iteration: number }>
  workflowContext: WorkflowRuntimeContext
  currentCheckpointId: number | null
  lastJudgeDecision: JudgeDecision | null
  lastReason: string | null
  updatedAt: number
}

export interface WorkflowRuntimeContext {
  initialInput: {
    projectId: number
    userInput: string
    genre: string
    targetWordCount: number
    chapterCount: number
    chapterWordCountMin?: number
    chapterWordCountMax?: number
    outputDirectory?: string
  }
  totalVolumes: number
  chaptersPerVolume: number
  totalChaptersTarget: number
  totalChaptersGenerated: number
  currentVolumeNumber: number
  currentChapterNumber: number
  currentVolumeChapterTarget: number
  revisionContext?: WorkflowRevisionContext | null
}

export interface WorkflowStatusPayload {
  projectId: number
  instanceId: number
  nodeId: WorkflowNodeId
  currentStep: number
  status: 'pending' | 'running' | 'paused' | 'failed' | 'completed' | 'rollback'
  progress: number
  currentVolumeNumber?: number
  currentChapterNumber?: number
  currentVolumeChapterTarget?: number
  totalVolumes?: number
  totalChaptersGenerated?: number
  totalChaptersTarget?: number
  reason?: string
  checkpointId?: number | null
  rollbackTarget?: WorkflowNodeId
  validationIssues?: string[]
  updatedAt: number
}

export const WORKFLOW_DEFINITION_ID = 'novel-standard-v2'

export const STANDARD_WORKFLOW_DEFINITION: WorkflowDefinition = {
  id: WORKFLOW_DEFINITION_ID,
  version: 1,
  entryNodeId: 'A',
  nodes: [
    { id: 'A', agentType: 'OutlineAgent', judgeEnabled: true, rollbackTargets: ['A'], checkpointable: true, loopGroup: 'book' },
    { id: 'B', agentType: 'FactionDesignAgent', judgeEnabled: true, rollbackTargets: ['A', 'B'], checkpointable: true, loopGroup: 'book' },
    { id: 'C', agentType: 'CharacterAgent', judgeEnabled: true, rollbackTargets: ['A', 'B', 'C'], checkpointable: true, loopGroup: 'book' },
    { id: 'D', agentType: 'VolumeOutlineAgent', judgeEnabled: true, rollbackTargets: ['A', 'B', 'C', 'D'], checkpointable: true, loopGroup: 'volume' },
    { id: 'E', agentType: 'ChapterOutlineAgent', judgeEnabled: true, rollbackTargets: ['A', 'B', 'C', 'D', 'E'], checkpointable: true, loopGroup: 'chapter' },
    { id: 'F', agentType: 'WorldRefreshAgent', judgeEnabled: true, rollbackTargets: ['A', 'B', 'C', 'D', 'E', 'F'], checkpointable: true, loopGroup: 'chapter' },
    { id: 'G', agentType: 'CharacterRefreshAgent', judgeEnabled: true, rollbackTargets: ['A', 'B', 'C', 'D', 'E', 'F', 'G'], checkpointable: true, loopGroup: 'chapter' },
    { id: 'H', agentType: 'ContentGenerationAgent', judgeEnabled: true, rollbackTargets: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'], checkpointable: true, loopGroup: 'chapter' },
    { id: 'I', agentType: 'PlotOptimizationAgent', judgeEnabled: true, rollbackTargets: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I'], checkpointable: true, loopGroup: 'chapter' },
    { id: 'J', agentType: 'StyleConsistencyAgent', judgeEnabled: true, rollbackTargets: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J'], checkpointable: true, loopGroup: 'chapter' },
    { id: 'K', agentType: 'CharacterConsistencyAgent', judgeEnabled: true, rollbackTargets: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K'], checkpointable: true, loopGroup: 'chapter' },
    { id: 'L', agentType: 'PolishAgent', judgeEnabled: true, rollbackTargets: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L'], checkpointable: true, loopGroup: 'chapter' },
    { id: 'M', agentType: 'FinalApprovalAgent', judgeEnabled: true, rollbackTargets: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M'], checkpointable: true, loopGroup: 'chapter' },
  ],
  loops: [
    { id: 'chapter_loop', body: ['E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M'], exitCondition: 'chapter_completed' },
    { id: 'volume_loop', body: ['D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M'], exitCondition: 'volume_completed' },
  ]
}

export function getWorkflowNode(definition: WorkflowDefinition, nodeId: WorkflowNodeId): WorkflowNodeDefinition {
  const node = definition.nodes.find((item) => item.id === nodeId)
  if (!node) {
    throw new Error(`Workflow node not found: ${nodeId}`)
  }
  return node
}
