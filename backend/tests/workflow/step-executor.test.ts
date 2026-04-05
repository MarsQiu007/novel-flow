// backend/tests/workflow/step-executor.test.ts

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { StepExecutor } from '../../src/workflow/StepExecutor.js';
import { WorkflowStep } from '../../src/workflow/types.js';
import { spawn } from 'child_process';

// Mock child_process module
vi.mock('child_process', () => ({
  spawn: vi.fn()
}));

describe('StepExecutor', () => {
  let executor: StepExecutor;

  beforeEach(() => {
    executor = new StepExecutor();
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('getAgentType', () => {
    it('should map OUTLINE_GENERATION to OutlineAgent', () => {
      const agentType = executor.getAgentType(WorkflowStep.OUTLINE_GENERATION);
      expect(agentType).toBe('OutlineAgent');
    });

    it('should map CHARACTER_DESIGN to CharacterAgent', () => {
      const agentType = executor.getAgentType(WorkflowStep.CHARACTER_DESIGN);
      expect(agentType).toBe('CharacterAgent');
    });

    it('should map VOLUME_PLANNING to VolumeOutlineAgent', () => {
      const agentType = executor.getAgentType(WorkflowStep.VOLUME_PLANNING);
      expect(agentType).toBe('VolumeOutlineAgent');
    });

    it('should map CHAPTER_PLANNING to ChapterOutlineAgent', () => {
      const agentType = executor.getAgentType(WorkflowStep.CHAPTER_PLANNING);
      expect(agentType).toBe('ChapterOutlineAgent');
    });

    it('should map CHAPTER_CONTENT_GENERATION to ContentGenerationAgent', () => {
      const agentType = executor.getAgentType(WorkflowStep.CHAPTER_CONTENT_GENERATION);
      expect(agentType).toBe('ContentGenerationAgent');
    });

    it('should map CHAPTER_TEXT_GENERATION to ContentGenerationAgent', () => {
      const agentType = executor.getAgentType(WorkflowStep.CHAPTER_TEXT_GENERATION);
      expect(agentType).toBe('ContentGenerationAgent');
    });

    it('should map PLOT_OPTIMIZATION to PlotOptimizationAgent', () => {
      const agentType = executor.getAgentType(WorkflowStep.PLOT_OPTIMIZATION);
      expect(agentType).toBe('PlotOptimizationAgent');
    });

    it('should map STYLE_UNIFICATION to StyleConsistencyAgent', () => {
      const agentType = executor.getAgentType(WorkflowStep.STYLE_UNIFICATION);
      expect(agentType).toBe('StyleConsistencyAgent');
    });

    it('should map CHARACTER_CONSISTENCY to CharacterConsistencyAgent', () => {
      const agentType = executor.getAgentType(WorkflowStep.CHARACTER_CONSISTENCY);
      expect(agentType).toBe('CharacterConsistencyAgent');
    });

    it('should map POLISH to PolishAgent', () => {
      const agentType = executor.getAgentType(WorkflowStep.POLISH);
      expect(agentType).toBe('PolishAgent');
    });

    it('should map READER_ASSESSMENT to ReaderAgent', () => {
      const agentType = executor.getAgentType(WorkflowStep.READER_ASSESSMENT);
      expect(agentType).toBe('ReaderAgent');
    });

    it('should map FINAL_APPROVAL to FinalApprovalAgent', () => {
      const agentType = executor.getAgentType(WorkflowStep.FINAL_APPROVAL);
      expect(agentType).toBe('FinalApprovalAgent');
    });
  });

  describe('executeAgent', () => {
    it('should call Python agent for outline generation', async () => {
      const mockProcess = {
        stdout: {
          on: vi.fn((event, callback) => {
            if (event === 'data') {
              callback(JSON.stringify({
                result: {
                  mainPlot: 'A'.repeat(600),
                  worldSetting: { era: 'Modern', geography: 'Urban', society: 'Complex', powerSystem: 'Magic' },
                  volumeCount: 4
                },
                qualityScore: 85,
                tokenUsage: 1000
              }));
            }
          })
        },
        stderr: {
          on: vi.fn()
        },
        on: vi.fn((event, callback) => {
          if (event === 'close') {
            callback(0);
          }
        }),
        stdin: {
          write: vi.fn(),
          end: vi.fn()
        }
      };

      (spawn as any).mockReturnValue(mockProcess);

      const result = await executor.executeAgent(
        WorkflowStep.OUTLINE_GENERATION,
        {
          userInput: 'Test input',
          genre: '玄幻',
          targetWordCount: 9000
        }
      );

      expect(result).toHaveProperty('success');
      expect(result).toHaveProperty('output');
      expect(result.success).toBe(true);
      expect(result.qualityScore).toBe(85);
      expect(result.tokenUsage).toBe(1000);
    });

    it('should handle Python agent errors', async () => {
      const mockProcess = {
        stdout: {
          on: vi.fn((event, callback) => {
            if (event === 'data') {
              callback('Invalid JSON');
            }
          })
        },
        stderr: {
          on: vi.fn()
        },
        on: vi.fn((event, callback) => {
          if (event === 'close') {
            callback(0);
          }
        }),
        stdin: {
          write: vi.fn(),
          end: vi.fn()
        }
      };

      (spawn as any).mockReturnValue(mockProcess);

      const result = await executor.executeAgent(
        WorkflowStep.OUTLINE_GENERATION,
        { userInput: 'Test' }
      );

      expect(result.success).toBe(false);
      expect(result.error).toContain('Failed to parse agent output');
    });

    it('should handle subprocess failure', async () => {
      const mockProcess = {
        stdout: {
          on: vi.fn()
        },
        stderr: {
          on: vi.fn((event, callback) => {
            if (event === 'data') {
              callback('Error: Agent failed');
            }
          })
        },
        on: vi.fn((event, callback) => {
          if (event === 'close') {
            callback(1);
          }
        }),
        stdin: {
          write: vi.fn(),
          end: vi.fn()
        }
      };

      (spawn as any).mockReturnValue(mockProcess);

      const result = await executor.executeAgent(
        WorkflowStep.OUTLINE_GENERATION,
        { userInput: 'Test' }
      );

      expect(result.success).toBe(false);
      expect(result.error).toContain('Agent execution failed');
    });

    it('should pass correct input to Python agent', async () => {
      let capturedInput: any = null;

      const mockProcess = {
        stdout: {
          on: vi.fn((event, callback) => {
            if (event === 'data') {
              callback(JSON.stringify({
                result: { test: 'output' },
                qualityScore: 80
              }));
            }
          })
        },
        stderr: {
          on: vi.fn()
        },
        on: vi.fn((event, callback) => {
          if (event === 'close') {
            callback(0);
          }
        }),
        stdin: {
          write: vi.fn((input) => {
            capturedInput = JSON.parse(input);
          }),
          end: vi.fn()
        }
      };

      (spawn as any).mockReturnValue(mockProcess);

      await executor.executeAgent(
        WorkflowStep.CHARACTER_DESIGN,
        { protagonist: { name: 'John' } }
      );

      expect(capturedInput).toHaveProperty('agentType', 'CharacterAgent');
      expect(capturedInput).toHaveProperty('step', WorkflowStep.CHARACTER_DESIGN);
      expect(capturedInput).toHaveProperty('protagonist');
    });

    it('should default quality score to 75 if not provided', async () => {
      const mockProcess = {
        stdout: {
          on: vi.fn((event, callback) => {
            if (event === 'data') {
              callback(JSON.stringify({
                result: { test: 'output' }
                // No qualityScore provided
              }));
            }
          })
        },
        stderr: {
          on: vi.fn()
        },
        on: vi.fn((event, callback) => {
          if (event === 'close') {
            callback(0);
          }
        }),
        stdin: {
          write: vi.fn(),
          end: vi.fn()
        }
      };

      (spawn as any).mockReturnValue(mockProcess);

      const result = await executor.executeAgent(
        WorkflowStep.OUTLINE_GENERATION,
        { userInput: 'Test' }
      );

      expect(result.qualityScore).toBe(75);
    });

    it('should default token usage to 0 if not provided', async () => {
      const mockProcess = {
        stdout: {
          on: vi.fn((event, callback) => {
            if (event === 'data') {
              callback(JSON.stringify({
                result: { test: 'output' },
                qualityScore: 80
                // No tokenUsage provided
              }));
            }
          })
        },
        stderr: {
          on: vi.fn()
        },
        on: vi.fn((event, callback) => {
          if (event === 'close') {
            callback(0);
          }
        }),
        stdin: {
          write: vi.fn(),
          end: vi.fn()
        }
      };

      (spawn as any).mockReturnValue(mockProcess);

      const result = await executor.executeAgent(
        WorkflowStep.OUTLINE_GENERATION,
        { userInput: 'Test' }
      );

      expect(result.tokenUsage).toBe(0);
    });
  });
});