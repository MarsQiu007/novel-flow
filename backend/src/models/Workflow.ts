// backend/src/models/Workflow.ts

export interface CreateNovelInput {
  projectId: number;
  userInput: string;
  genre: string;
  targetWordCount: number;
  chapterCount: number;
}

export interface AgentCallResult {
  success: boolean;
  output: any;
  qualityScore: number;
  tokenUsage: number;
  error?: string;
}