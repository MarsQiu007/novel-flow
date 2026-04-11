// backend/tests/workflow/step-executor.test.ts

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { StepExecutor, obfuscateApiKey } from '../../src/workflow/StepExecutor.js';
import { WorkflowStep } from '../../src/workflow/types.js';
import { spawn } from 'child_process';
import { Database } from 'bun:sqlite';

// Mock child_process module
vi.mock('child_process', () => ({
  spawn: vi.fn()
}));

/**
 * Create an in-memory SQLite database seeded with settings and available_models
 * for StepExecutor.getModelConfigForAgent() to resolve model configuration.
 */
function createTestDatabase(): Database {
  const db = new Database(':memory:');

  db.exec(`
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at INTEGER NOT NULL DEFAULT 0
    )
  `);

  db.exec(`
    CREATE TABLE IF NOT EXISTS available_models (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      model_name TEXT NOT NULL UNIQUE,
      model_provider TEXT NOT NULL DEFAULT 'test',
      api_endpoint TEXT NOT NULL,
      api_key_ref TEXT NOT NULL,
      max_context_tokens INTEGER NOT NULL DEFAULT 128000,
      cost_per_1k_tokens REAL NOT NULL DEFAULT 0.01,
      status TEXT NOT NULL DEFAULT 'available',
      last_used_timestamp INTEGER,
      usage_count INTEGER NOT NULL DEFAULT 0
    )
  `);

  db.exec(`
    CREATE TABLE IF NOT EXISTS agent_memories (
      project_id INTEGER NOT NULL,
      agent_type TEXT NOT NULL,
      output_data TEXT NOT NULL,
      updated_at INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (project_id, agent_type)
    )
  `);

  db.exec(`
    CREATE TABLE IF NOT EXISTS agent_outputs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      project_id INTEGER NOT NULL,
      agent_type TEXT NOT NULL,
      output_type TEXT NOT NULL,
      output_data TEXT NOT NULL,
      validation_result TEXT NOT NULL,
      retry_count INTEGER NOT NULL DEFAULT 0,
      quality_score INTEGER NOT NULL DEFAULT 0,
      selected_model TEXT NOT NULL,
      token_usage INTEGER NOT NULL DEFAULT 0,
      generation_timestamp INTEGER NOT NULL DEFAULT 0
    )
  `);

  const modelsConfig = JSON.stringify({
    OutlineAgent: 'test-model',
    FactionDesignAgent: 'test-model',
    CharacterAgent: 'test-model',
    VolumeOutlineAgent: 'test-model',
    ChapterOutlineAgent: 'test-model',
    WorldRefreshAgent: 'test-model',
    CharacterRefreshAgent: 'test-model',
    ContentGenerationAgent: 'test-model',
    PlotOptimizationAgent: 'test-model',
    StyleConsistencyAgent: 'test-model',
    CharacterConsistencyAgent: 'test-model',
    PolishAgent: 'test-model',
    ReaderAgent: 'test-model',
    FinalApprovalAgent: 'test-model'
  });
  db.prepare('INSERT INTO settings (key, value) VALUES (?, ?)').run('models', modelsConfig);

  const obfuscatedKey = obfuscateApiKey('test-api-key-for-testing');
  db.prepare(`
    INSERT INTO available_models (model_name, model_provider, api_endpoint, api_key_ref, max_context_tokens, cost_per_1k_tokens)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run('test-model', 'test-provider', 'https://test.api/v1', obfuscatedKey, 128000, 0.01);

  return db;
}

describe('StepExecutor', () => {
  let executor: StepExecutor;

  beforeEach(() => {
    // For getAgentType tests: db is not accessed, pass undefined via cast
    executor = new StepExecutor(undefined as unknown as Database);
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
    let testDb: Database;

    beforeEach(() => {
      testDb = createTestDatabase();
      executor = new StepExecutor(testDb);
      StepExecutor.clearCache();
    });

    afterEach(() => {
      testDb.close();
    });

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
      expect(result.error).toContain('Failed to parse streamed agent output');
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

    it('should emit completion metrics and reuse cache for equivalent inputs', async () => {
      const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
      StepExecutor.clearCache();

      const mockProcess = {
        stdout: {
          on: vi.fn((event, callback) => {
            if (event === 'data') {
              callback(JSON.stringify({
                result: { test: 'output' },
                qualityScore: 82,
                tokenUsage: 12,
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

      const first = await executor.executeAgent(
        WorkflowStep.OUTLINE_GENERATION,
        {
          userInput: 'Test',
          projectId: 1,
          nested: { beta: 2, alpha: 1 }
        }
      );

      const second = await executor.executeAgent(
        WorkflowStep.OUTLINE_GENERATION,
        {
          nested: { alpha: 1, beta: 2 },
          projectId: 1,
          userInput: 'Test'
        }
      );

      expect(spawn).toHaveBeenCalledTimes(1);
      expect(second).toEqual(first);
      expect(logSpy).toHaveBeenCalledWith(
        '[StepExecutor] Agent execution completed',
        expect.objectContaining({
          agentType: 'OutlineAgent',
          step: WorkflowStep.OUTLINE_GENERATION,
          cacheHit: false,
          durationMs: expect.any(Number)
        })
      );
      expect(logSpy).toHaveBeenCalledWith(
        '[StepExecutor] Agent execution cache hit',
        expect.objectContaining({
          agentType: 'OutlineAgent',
          step: WorkflowStep.OUTLINE_GENERATION,
          cacheHit: true,
        })
      );
    });
  });
});
