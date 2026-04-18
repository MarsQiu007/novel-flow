// Project types
export type WorkflowNodeId = 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'G' | 'H' | 'I' | 'J' | 'K' | 'L' | 'M'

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

export interface Project {
  id: number
  name: string
  genre: string
  targetWordCountMin: number
  targetWordCountMax: number
  targetWordCountOptimal: number
  chapterWordCountMin: number
  chapterWordCountMax: number
  actualWordCount: number
  status: 'in_progress' | 'completed' | 'paused'
  createdAt: number
  updatedAt: number
  userInput: string
  outputDirectory?: string
  workflowStatus?: 'pending' | 'running' | 'completed' | 'failed' | 'rollback' | 'paused' | 'connected'
  workflowStep?: number
  workflowProgress?: number
  workflowCurrentVolumeNumber?: number
  workflowCurrentChapterNumber?: number
  workflowCurrentVolumeChapterTarget?: number
  workflowTotalVolumes?: number
  workflowTotalChaptersGenerated?: number
  workflowTotalChaptersTarget?: number
  workflowReason?: string
  workflowUpdatedAt?: number
}

export interface CreateProjectInput {
  name: string
  genre: string
  targetWordCount: number
  chapterWordCountMin: number
  chapterWordCountMax: number
  userInput: string
  outputDirectory?: string
  exportFormat?: string
}

// Agent types
export interface AgentStatus {
  name: string
  status: 'idle' | 'running' | 'completed' | 'failed'
  progress: number
  qualityScore?: number
  error?: string
  startedAt?: number
  completedAt?: number
  skills?: string[]
  memory?: {
    summary?: string
    episodicCount?: number
    improvementCount?: number
    lastUpdated?: string | null
  }
  verification?: {
    enabled?: boolean
    threshold?: number
    status?: 'pending' | 'passed' | 'failed'
    details?: string[]
  }
  styleProfile?: {
    name?: string
    tags?: string[]
    promptHint?: string
  }
  improvement?: {
    enabled?: boolean
    strategy?: string
    progressPct?: number
    lastUpdated?: string | null
  }
}

export interface NovelCreationProgress {
  projectId: number
  currentStep: string
  agents: AgentStatus[]
  totalWordCount: number
  completedChapters: number
  totalChapters: number
}

export interface Outline {
  id: number
  projectId: number
  mainPlot: string
  worldSetting: string
  volumeCount: number
  totalChapters: number
  qualityScore: number
}

export interface Character {
  id: number
  characterType: string
  name: string
  profile: string
  qualityScore?: number
}

export interface Chapter {
  id: number
  volumeId?: number
  volumeNumber: number
  chapterNumber: number
  name: string
  summary?: string | null
  keyEvents?: string[]
  stateSummary?: string | null
  stateKeyEvents?: string[]
  targetWordCountMin?: number
  targetWordCountMax?: number
  phase?: string
  actualWordCount: number
  status: string
}

export interface ChapterContent {
  id: number
  chapterId: number
  chapterText: string
  wordCount: number
  agentType: string
  coreEvent?: string | null
  hook?: string | null
  hasDialogue: boolean
  iterationCount: number
  rollbackCount: number
  qualityScore?: number | null
  generationTimestamp?: number | null
}
