// backend/src/models/Workflow.ts

export interface CreateNovelInput {
  projectId: number;
  userInput: string;
  genre: string;
  targetWordCount: number;
  chapterCount: number;
  chapterWordCountMin?: number;
  chapterWordCountMax?: number;
  outputDirectory?: string;
  [key: string]: unknown; // Add index signature for compatibility
}

export interface AgentCallResult<T = unknown> {
  success: boolean;
  output: T;
  qualityScore: number;
  tokenUsage: number;
  error?: string;
  metadata?: Record<string, unknown>;
}
