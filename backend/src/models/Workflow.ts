// backend/src/models/Workflow.ts

export interface CreateNovelInput {
  projectId: number;
  userInput: string;
  genre: string;
  targetWordCount: number;
  chapterCount: number;
}

export interface AgentCallResult<T = unknown> {
  success: boolean;
  output: T;
  qualityScore: number;
  tokenUsage: number;
  error?: string;
}