// backend/src/workflow/types.ts

export enum WorkflowStep {
  OUTLINE_GENERATION = 1,
  CHARACTER_DESIGN = 2,
  VOLUME_PLANNING = 3,
  VOLUME_CONTENT_GENERATION = 4,
  CHAPTER_PLANNING = 5,
  CHAPTER_CONTENT_GENERATION = 6,
  CHAPTER_TEXT_GENERATION = 7,
  PLOT_OPTIMIZATION = 8,
  STYLE_UNIFICATION = 9,
  CHARACTER_CONSISTENCY = 10,
  POLISH = 11,
  READER_ASSESSMENT = 12,
  FINAL_APPROVAL = 13
}

export enum WorkflowStatus {
  PENDING = 'pending',
  RUNNING = 'running',
  COMPLETED = 'completed',
  FAILED = 'failed',
  ROLLBACK = 'rollback',
  PAUSED = 'paused'
}

export interface WorkflowState {
  projectId: number;
  currentStep: WorkflowStep;
  status: WorkflowStatus;
  stepHistory: StepRecord[];
  rollbackHistory: RollbackRecord[];
  iterationCount: Record<WorkflowStep, number>;
}

export interface StepRecord {
  stepId: number;
  step: WorkflowStep;
  status: WorkflowStatus;
  agentType: string;
  qualityScore?: number;
  startedAt: number;
  completedAt?: number;
  output?: any; // Store the actual output from this step for use by subsequent steps
}

export interface RollbackRecord {
  id: number;
  projectId: number;
  fromStep: WorkflowStep;
  toStep: WorkflowStep;
  reason: string;
  rollbackAt: number;
}

export interface ValidationResult {
  passed: boolean;
  issues: string[];
  qualityScore: number;
}

export interface WorkflowResult {
  success: boolean;
  stepsCompleted: number;
  totalIterations: number;
  rollbackCount: number;
  finalQuality: number;
}

// Domain interfaces for validation inputs

export interface WorldSetting {
  era: string;
  geography: string;
  society: string;
  powerSystem: string;
  details?: number;
}

export interface Outline {
  mainPlot: string;
  worldSetting: WorldSetting;
  volumeCount: number;
}

export interface Character {
  name: string;
  age?: number;
  personality?: string;
  background?: string;
  abilities?: string[];
  growthGoal?: string;
}

export interface CharacterRelation {
  from: string;
  to: string;
  type: string;
}

export interface Characters {
  protagonist: Character | null;
  coreCharacters: Character[];
  relationships: CharacterRelation[];
}

export interface Volume {
  structure?: { hasCompleteArc: boolean };
  chapterCount: number;
  wordCount?: { min: number; max: number; optimal: number };
  hasTurningPoint: boolean;
  hasClimax: boolean;
}

export interface Chapter {
  coreEvent: string;
  wordCount: number;
  hasDialogue: boolean;
}