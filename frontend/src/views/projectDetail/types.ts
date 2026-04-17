import type { WorkflowNodeId } from '@/types'

export type RevisionPlan = {
  version: 1
  userRequest: string
  summary: string
  changeType: 'outline' | 'character' | 'world' | 'plot' | 'chapter'
  scope: 'project' | 'volume' | 'chapter'
  targetNodeId: WorkflowNodeId
  reason: string
  startVolumeNumber?: number
  startChapterNumber?: number
  endChapterNumber?: number
  impact: {
    affectsOutline: boolean
    affectsCharacters: boolean
    affectsVolumes: boolean
    affectsChapters: boolean
    affectedChapterNumbers: number[]
    affectedCharacterNames: string[]
  }
  execution: {
    patchType: 'edit_artifact' | 'edit_input' | 'replan_branch'
    steps: string[]
  }
}

export type WorkflowOverview = {
  projectId: number
  currentStep: string
  currentStepNumber: number
  status: string
  completedSteps: string[]
  progress: number
  currentVolumeNumber?: number | null
  currentChapterNumber?: number | null
  currentVolumeChapterTarget?: number | null
  totalVolumes?: number | null
  totalChaptersGenerated?: number | null
  totalChaptersTarget?: number | null
  totalIterations: number
  rollbackCount: number
  lastQualityScore: number | null
  lastUpdated: number | null
}