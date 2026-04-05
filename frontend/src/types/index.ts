// Project types
export interface Project {
  id: number
  name: string
  genre: string
  targetWordCount: number
  actualWordCount: number
  status: 'in_progress' | 'completed' | 'paused'
  createdAt: number
  updatedAt: number
  userInput: string
}

export interface CreateProjectInput {
  name: string
  genre: string
  targetWordCount: number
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
}

export interface NovelCreationProgress {
  projectId: number
  currentStep: string
  agents: AgentStatus[]
  totalWordCount: number
  completedChapters: number
  totalChapters: number
}