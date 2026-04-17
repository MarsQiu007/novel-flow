// backend/tests/workflow/workflow-engine.test.ts
// ⚠️ LEGACY TEST - DEPRECATED
// WorkflowEngine has been removed (Task 8). This test file is preserved for historical reference only.
// All tests are skipped - do not use WorkflowEngine in new code.

import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import { Database } from 'bun:sqlite';
// LEGACY: WorkflowEngine removed - import preserved for historical reference
// import { WorkflowEngine } from '../../src/workflow/WorkflowEngine.js';
import { WorkflowStep, WorkflowStatus } from '../../src/workflow/types.js';
import { initializeDatabase } from '../../src/database/index.js';
import { Server } from 'socket.io';
import { StepExecutor } from '../../src/workflow/StepExecutor.js';

// LEGACY TEST SUITE - SKIPPED
// WorkflowEngine.ts was deleted in Task 8. Tests preserved for historical reference.
describe.skip('WorkflowEngine - LEGACY (DEPRECATED)', () => {
  let db: Database;
  let engine: WorkflowEngine;
  let io: Server;
  let mockExecutor: StepExecutor;

  beforeEach(() => {
    // Initialize in-memory database for testing
    db = initializeDatabase(':memory:');

    // Create mock Socket.io server
    io = {
      emit: vi.fn(),
      to: vi.fn().mockReturnValue({ emit: vi.fn() })
    } as any;

    // Mock StepExecutor
    mockExecutor = {
      getAgentType: vi.fn().mockReturnValue('TestAgent'),
      executeAgent: vi.fn().mockResolvedValue({
        success: true,
        output: {
          mainPlot: 'A'.repeat(600),
          worldSetting: {
            era: 'Modern',
            geography: 'Urban',
            society: 'Complex',
            powerSystem: 'Magic'
          },
          volumeCount: 4,
          protagonist: {
            name: 'John',
            age: 25,
            personality: 'Brave',
            background: 'Unknown',
            abilities: 'Magic',
            growthGoal: 'Become stronger'
          },
          coreCharacters: [{ name: 'Alice' }, { name: 'Bob' }, { name: 'Charlie' }],
          relationships: new Array(5).fill({ from: 'A', to: 'B', type: 'friend' }),
          structure: { hasCompleteArc: true },
          chapterCount: 15,
          targetWordCount: { min: 50000, max: 80000, optimal: 65000 },
          hasTurningPoint: true,
          hasClimax: true,
          coreEvent: 'A'.repeat(150),
          chapterWordCount: 3000,
          hasDialogue: true,
          qualityScore: 85
        },
        qualityScore: 85,
        tokenUsage: 1000
      })
    } as any;

    engine = new WorkflowEngine(db, io);

    // Replace executor with mock
    (engine as any).executor = mockExecutor;
  });

  afterEach(() => {
    db.close();
  });

  /**
   * Helper to create a project in the database for tests
   */
  function createProject(projectId: number) {
    const stmt = db.prepare(
      `INSERT INTO novel_projects
       (id, name, genre, target_word_count_min, target_word_count_max, target_word_count_optimal, chapter_word_count_min, chapter_word_count_max, user_input, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    stmt.run(
      projectId,
      `Test Novel ${projectId}`,
      'fantasy',
      190000,
      210000,
      200000,
      2800,
      4500,
      'A test fantasy novel',
      Date.now(),
      Date.now()
    );
  }

  describe('constructor', () => {
    it('should initialize with all components', () => {
      expect(engine).toBeDefined();
      expect(engine.getState()).toBeDefined();
    });

    it('should initialize with pending status', () => {
      const state = engine.getState();
      expect(state.status).toBe(WorkflowStatus.PENDING);
      expect(state.currentStep).toBe(WorkflowStep.OUTLINE_GENERATION);
    });
  });

  describe('executeWorkflow', () => {
    it('should execute workflow and record steps', async () => {
      const input = {
        projectId: 1,
        userInput: 'A fantasy novel about magic',
        genre: 'fantasy',
        targetWordCount: 200000,
        chapterCount: 60,
        plannedVolumes: 4
      };

      // Mock successful execution for all steps
      const result = await engine.executeWorkflow(input);

      // Should have executed some steps (may not complete all due to validation)
      expect(result.stepsCompleted).toBeGreaterThan(0);
      expect(result.finalQuality).toBeGreaterThanOrEqual(70);
      expect(io.to).toHaveBeenCalledWith('project:1');
    });

    it('should broadcast status updates via WebSocket', async () => {
      const input = {
        projectId: 1,
        userInput: 'A fantasy novel',
        genre: 'fantasy',
        targetWordCount: 200000,
        chapterCount: 60,
        plannedVolumes: 4
      };

      await engine.executeWorkflow(input);

      // Verify WebSocket broadcasts were called
      expect(io.to).toHaveBeenCalled();
    });
  });

  describe('executeStep', () => {
    it('should execute a single step successfully', async () => {
      const input = {
        projectId: 1,
        mainPlot: 'A'.repeat(600),
        worldSetting: {
          era: 'Modern',
          geography: 'Urban',
          society: 'Complex',
          powerSystem: 'Magic'
        },
        plannedVolumes: 4
      };

      const result = await engine.executeStep(WorkflowStep.OUTLINE_GENERATION, input);

      expect(result.success).toBe(true);
      expect(result.qualityScore).toBeGreaterThanOrEqual(70);
    });

    it('should increment iteration count on execution', async () => {
      const input = {
        projectId: 1,
        mainPlot: 'A'.repeat(600),
        worldSetting: {
          era: 'Modern',
          geography: 'Urban',
          society: 'Complex',
          powerSystem: 'Magic'
        },
        plannedVolumes: 4
      };

      // Execute step
      await engine.executeStep(WorkflowStep.OUTLINE_GENERATION, input);
      const state = engine.getState();

      expect(state.iterationCount[WorkflowStep.OUTLINE_GENERATION]).toBeGreaterThan(0);
    });

    it('should record step execution in database', async () => {
      const input = {
        projectId: 1,
        mainPlot: 'A'.repeat(600),
        worldSetting: {
          era: 'Modern',
          geography: 'Urban',
          society: 'Complex',
          powerSystem: 'Magic'
        },
        plannedVolumes: 4
      };

      await engine.executeStep(WorkflowStep.OUTLINE_GENERATION, input);

      // Check database record
      const rows = db.query('SELECT * FROM workflow_steps WHERE project_id = ?').all(1);
      expect(rows.length).toBeGreaterThan(0);
    });
  });

  describe('handleValidationFailure', () => {
    it('should trigger rollback on validation failure', async () => {
      createProject(1);

      const validation = {
        passed: false,
        issues: ['Character design incomplete'],
        qualityScore: 50
      };

      const input = {
        projectId: 1,
        step: WorkflowStep.CHARACTER_DESIGN
      };

      const rollbackStep = await engine.handleValidationFailure(
        WorkflowStep.CHARACTER_DESIGN,
        validation,
        input
      );

      expect(rollbackStep).toBeDefined();
    });

    it('should record rollback in history', async () => {
      createProject(1);

      const validation = {
        passed: false,
        issues: ['Style problem'],
        qualityScore: 50
      };

      const input = {
        projectId: 1
      };

      await engine.handleValidationFailure(WorkflowStep.POLISH, validation, input);

      // Check rollback history
      const rows = db.query('SELECT * FROM rollback_history WHERE project_id = ?').all(1);
      expect(rows.length).toBeGreaterThan(0);
    });

    it('should pause when max iterations exceeded', async () => {
      createProject(1);

      // Set iteration count to max
      engine.getState().iterationCount[WorkflowStep.CHARACTER_DESIGN] = 5;

      const validation = {
        passed: false,
        issues: ['Persistent failure'],
        qualityScore: 50
      };

      const input = {
        projectId: 1
      };

      const result = await engine.handleValidationFailure(
        WorkflowStep.CHARACTER_DESIGN,
        validation,
        input
      );

      expect(result).toBeNull(); // No rollback possible
      expect(engine.getState().status).toBe(WorkflowStatus.PAUSED);
    });
  });

  describe('recordStep', () => {
    it('should save step execution to database', async () => {
      createProject(1);
      engine.getState().projectId = 1;

      const stepRecord = {
        stepId: 0,
        step: WorkflowStep.OUTLINE_GENERATION,
        status: WorkflowStatus.COMPLETED,
        agentType: 'OutlineAgent',
        qualityScore: 85,
        startedAt: Date.now(),
        completedAt: Date.now() + 1000
      };

      engine.recordStep(1, stepRecord);

      const rows = db.query('SELECT * FROM workflow_steps WHERE project_id = ?').all(1);
      expect(rows.length).toBeGreaterThan(0);
      expect(rows.length).toBeGreaterThan(0);
      expect(rows[0].step_number).toBe(WorkflowStep.OUTLINE_GENERATION);
    });

    it('should save validation result to database', async () => {
      createProject(1);
      engine.getState().projectId = 1;

      const stepRecord = {
        stepId: 0,
        step: WorkflowStep.OUTLINE_GENERATION,
        status: WorkflowStatus.COMPLETED,
        agentType: 'OutlineAgent',
        qualityScore: 85,
        startedAt: Date.now(),
        completedAt: Date.now()
      };

      engine.recordStep(1, stepRecord);

      const validation = {
        passed: true,
        issues: [],
        qualityScore: 85
      };

      // Insert validation result
      const stmt = db.prepare(
        'INSERT INTO validation_results (step_id, passed, issues, quality_score, validated_at) VALUES (?, ?, ?, ?, ?)'
      );
      stmt.run(
        stepRecord.stepId,
        validation.passed ? 1 : 0,
        JSON.stringify(validation.issues),
        validation.qualityScore,
        Date.now()
      );

      const rows = db.query('SELECT * FROM validation_results WHERE step_id = ?').all(stepRecord.stepId);
      expect(rows.length).toBeGreaterThan(0);
    });
  });

  describe('broadcastStatus', () => {
    it('should emit status update to project room', () => {
      const status = {
        projectId: 1,
        currentStep: WorkflowStep.CHARACTER_DESIGN,
        status: WorkflowStatus.RUNNING,
        progress: 50
      };

      engine.broadcastStatus(status);

      expect(io.to).toHaveBeenCalledWith('project:1');
    });

    it('should broadcast step completion', () => {
      const status = {
        projectId: 1,
        currentStep: WorkflowStep.OUTLINE_GENERATION,
        status: WorkflowStatus.COMPLETED,
        qualityScore: 85,
        progress: 10
      };

      engine.broadcastStatus(status);

      expect(io.to).toHaveBeenCalled();
    });

    it('should broadcast rollback events', () => {
      const status = {
        projectId: 1,
        currentStep: WorkflowStep.CHARACTER_DESIGN,
        status: WorkflowStatus.ROLLBACK,
        rollbackTarget: WorkflowStep.OUTLINE_GENERATION,
        reason: 'character_problem'
      };

      engine.broadcastStatus(status);

      expect(io.to).toHaveBeenCalled();
    });
  });

  describe('getState', () => {
    it('should return current workflow state', () => {
      const state = engine.getState();

      expect(state).toBeDefined();
      expect(state.projectId).toBeDefined();
      expect(state.currentStep).toBeDefined();
      expect(state.status).toBeDefined();
      expect(state.stepHistory).toBeDefined();
      expect(state.rollbackHistory).toBeDefined();
      expect(state.iterationCount).toBeDefined();
    });

    it('should maintain state after step execution', async () => {
      const input = {
        projectId: 1,
        mainPlot: 'A'.repeat(600),
        worldSetting: {
          era: 'Modern',
          geography: 'Urban',
          society: 'Complex',
          powerSystem: 'Magic'
        },
        plannedVolumes: 4
      };

      await engine.executeStep(WorkflowStep.OUTLINE_GENERATION, input);

      const state = engine.getState();
      expect(state.stepHistory.length).toBeGreaterThan(0);
      expect(state.projectId).toBe(1);
    });
  });

  describe('workflow flow', () => {
    it('should execute steps in sequence', async () => {
      const input = {
        projectId: 1,
        userInput: 'A fantasy novel',
        genre: 'fantasy',
        targetWordCount: 200000,
        chapterCount: 60,
        plannedVolumes: 4
      };

      // Mock successful execution
      await engine.executeWorkflow(input);

      const state = engine.getState();
      expect(state.stepHistory.length).toBeGreaterThan(0);

      // Verify steps were executed in order
      const stepNumbers = state.stepHistory.map(record => record.step);
      for (let i = 1; i < stepNumbers.length; i++) {
        expect(stepNumbers[i]).toBeGreaterThanOrEqual(stepNumbers[i-1]);
      }
    });

    it('should rollback to correct step based on failure reason', async () => {
      createProject(1);

      const input = {
        projectId: 1,
        userInput: 'A novel',
        genre: 'fantasy',
        targetWordCount: 200000,
        chapterCount: 60,
        plannedVolumes: 4
      };

      // Simulate style problem at POLISH step
      const validation = {
        passed: false,
        issues: ['style_problem'],
        qualityScore: 50
      };

      const rollbackTarget = await engine.handleValidationFailure(
        WorkflowStep.POLISH,
        validation,
        input
      );

      expect(rollbackTarget).toBe(WorkflowStep.POLISH); // Style problem rolls back to POLISH
    });

    it('should rollback to CHARACTER_DESIGN for character problem', async () => {
      createProject(1);

      const validation = {
        passed: false,
        issues: ['character_problem'],
        qualityScore: 50
      };

      const input = { projectId: 1 };

      const rollbackTarget = await engine.handleValidationFailure(
        WorkflowStep.CHARACTER_CONSISTENCY,
        validation,
        input
      );

      expect(rollbackTarget).toBe(WorkflowStep.CHARACTER_DESIGN);
    });
  });

  describe('iteration tracking', () => {
    it('should track iterations per step', async () => {
      // Create mock executor that fails validation
      mockExecutor.executeAgent = vi.fn().mockResolvedValue({
        success: true,
        output: {
          mainPlot: 'Short', // Will fail validation
          worldSetting: {
            era: 'Modern',
            geography: 'Urban'
          },
          volumeCount: 4
        },
        qualityScore: 50,
        tokenUsage: 1000
      });

      const input = {
        projectId: 1,
        mainPlot: 'Short',
        worldSetting: {
          era: 'Modern',
          geography: 'Urban'
        },
        plannedVolumes: 4
      };

      // Execute once - it will retry up to MAX_ITERATIONS
      await engine.executeStep(WorkflowStep.OUTLINE_GENERATION, input);

      const state = engine.getState();
      // After one executeStep call, it will have done multiple retry iterations
      expect(state.iterationCount[WorkflowStep.OUTLINE_GENERATION]).toBeGreaterThan(0);
      expect(state.iterationCount[WorkflowStep.OUTLINE_GENERATION]).toBeLessThanOrEqual(5);
    });

    it('should stop at max iteration count', async () => {
      // Create mock executor that fails validation
      mockExecutor.executeAgent = vi.fn().mockResolvedValue({
        success: true,
        output: {
          mainPlot: 'Short',
          worldSetting: {
            era: 'Modern'
          },
          volumeCount: 4
        },
        qualityScore: 50,
        tokenUsage: 1000
      });

      const input = {
        projectId: 1,
        mainPlot: 'Short',
        worldSetting: {
          era: 'Modern'
        },
        plannedVolumes: 4
      };

      // Execute - it will reach max iterations and pause
      const result = await engine.executeStep(WorkflowStep.OUTLINE_GENERATION, input);

      const state = engine.getState();
      expect(state.iterationCount[WorkflowStep.OUTLINE_GENERATION]).toBe(5);
      expect(state.status).toBe(WorkflowStatus.PAUSED);
      expect(result.success).toBe(false);
    });
  });

  describe('database persistence', () => {
    it('should persist workflow state to database', async () => {
      const input = {
        projectId: 1,
        userInput: 'A fantasy novel',
        genre: 'fantasy',
        targetWordCount: 200000,
        chapterCount: 60,
        plannedVolumes: 4
      };

      await engine.executeWorkflow(input);

      // Check workflow_steps table
      const stepRows = db.query('SELECT * FROM workflow_steps WHERE project_id = ?').all(1);
      expect(stepRows.length).toBeGreaterThan(0);

      // Check validation_results table
      const validationRows = db.query('SELECT * FROM validation_results').all();
      expect(validationRows.length).toBeGreaterThan(0);
    });

    it('should persist rollback history', async () => {
      createProject(1);

      const validation = {
        passed: false,
        issues: ['character_problem'],
        qualityScore: 50
      };

      const input = { projectId: 1 };

      await engine.handleValidationFailure(WorkflowStep.CHARACTER_DESIGN, validation, input);

      const rollbackRows = db.query('SELECT * FROM rollback_history WHERE project_id = ?').all(1);
      expect(rollbackRows.length).toBeGreaterThan(0);
      expect(rollbackRows[0].from_step).toBe(WorkflowStep.CHARACTER_DESIGN);
    });

    it('should create project in database', async () => {
      const input = {
        projectId: 1,
        userInput: 'A fantasy novel',
        genre: 'fantasy',
        targetWordCount: 200000,
        chapterCount: 60,
        plannedVolumes: 4
      };

      await engine.executeWorkflow(input);

      const projectRows = db.query('SELECT * FROM novel_projects WHERE id = ?').all(1);
      expect(projectRows.length).toBeGreaterThan(0);
    });
  });
});
