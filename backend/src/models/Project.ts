export interface Project {
  id: number;
  name: string;
  genre: string;
  targetWordCountMin: number;
  targetWordCountMax: number;
  targetWordCountOptimal: number;
  actualWordCount: number;
  status: 'in_progress' | 'completed' | 'paused';
  createdAt: number;
  updatedAt: number;
  userInput: string;
  outputDirectory: string;
}

export interface CreateProjectInput {
  name: string;
  genre: string;
  targetWordCount: number;
  userInput: string;
  outputDirectory?: string;
}