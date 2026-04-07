import { beforeEach, describe, expect, test } from 'bun:test';
import { Database } from 'bun:sqlite';
import { Server } from 'socket.io';
import { initializeDatabase } from '../../src/database/index.js';
import { WorkflowRepository } from '../../src/workflow/WorkflowRepository.js';
import { WorkflowBroadcaster } from '../../src/workflow/WorkflowBroadcaster.js';
import { StepCoordinator } from '../../src/workflow/StepCoordinator.js';
import {
  StepRecord,
  ValidationResult,
  WorkflowState,
  WorkflowStatus,
  WorkflowStep
} from '../../src/workflow/types.js';

describe('Extracted workflow modules', () => {
  let db: Database;

  beforeEach(() => {
    db = initializeDatabase(':memory:');
  });

  describe('WorkflowRepository', () => {
    test('persists workflow records and project lifecycle data', async () => {
      const repository = new WorkflowRepository(db);

      expect(repository.projectExists(1)).toBe(false);

      repository.createProject(1, {
        projectId: 1,
        name: 'Repository Test Novel',
        genre: 'fantasy',
        targetWordCount: 200000,
        userInput: 'A fantasy novel',
        outputDirectory: './novels'
      });

      expect(repository.projectExists(1)).toBe(true);

      const stepRecord: StepRecord = {
        stepId: 0,
        step: WorkflowStep.OUTLINE_GENERATION,
        status: WorkflowStatus.COMPLETED,
        agentType: 'OutlineAgent',
        qualityScore: 85,
        startedAt: Date.now(),
        completedAt: Date.now(),
        output: { outline: 'stored output' }
      };

      repository.recordStep(1, stepRecord, {
        [WorkflowStep.OUTLINE_GENERATION]: 1,
        [WorkflowStep.CHARACTER_DESIGN]: 0,
        [WorkflowStep.VOLUME_PLANNING]: 0,
        [WorkflowStep.VOLUME_CONTENT_GENERATION]: 0,
        [WorkflowStep.CHAPTER_PLANNING]: 0,
        [WorkflowStep.CHAPTER_CONTENT_GENERATION]: 0,
        [WorkflowStep.CHAPTER_TEXT_GENERATION]: 0,
        [WorkflowStep.PLOT_OPTIMIZATION]: 0,
        [WorkflowStep.STYLE_UNIFICATION]: 0,
        [WorkflowStep.CHARACTER_CONSISTENCY]: 0,
        [WorkflowStep.POLISH]: 0,
        [WorkflowStep.READER_ASSESSMENT]: 0,
        [WorkflowStep.FINAL_APPROVAL]: 0
      });

      repository.recordValidationResult(stepRecord.stepId, {
        passed: true,
        issues: [],
        qualityScore: 85
      });

      repository.recordRollback({
        id: 0,
        projectId: 1,
        fromStep: WorkflowStep.CHARACTER_DESIGN,
        toStep: WorkflowStep.OUTLINE_GENERATION,
        reason: 'character_problem',
        rollbackAt: Date.now()
      });

      repository.updateProjectStatus(1, 'completed');

      const project = await repository.getProjectData(1);
      expect(project.name).toBe('Repository Test Novel');
      expect(project.status).toBe('completed');

      const steps = db.prepare('SELECT * FROM workflow_steps WHERE project_id = ?').all(1) as any[];
      const validations = db.prepare('SELECT * FROM validation_results WHERE step_id = ?').all(stepRecord.stepId) as any[];
      const rollbacks = db.prepare('SELECT * FROM rollback_history WHERE project_id = ?').all(1) as any[];

      expect(steps).toHaveLength(1);
      expect(steps[0].step_name).toBe('Outline Generation');
      expect(validations).toHaveLength(1);
      expect(rollbacks).toHaveLength(1);
    });
  });

  describe('WorkflowBroadcaster', () => {
    test('emits workflow status to the project room', () => {
      const emitted: Array<{ room: string; event: string; payload: Record<string, unknown> }> = [];
      const io = {
        to(room: string) {
          return {
            emit(event: string, payload: Record<string, unknown>) {
              emitted.push({ room, event, payload });
            }
          };
        }
      } as unknown as Server;

      const broadcaster = new WorkflowBroadcaster(io);
      broadcaster.broadcastStatus(9, {
        projectId: 9,
        currentStep: WorkflowStep.OUTLINE_GENERATION,
        status: WorkflowStatus.RUNNING
      });

      expect(emitted).toHaveLength(1);
      expect(emitted[0]).toEqual({
        room: 'project:9',
        event: 'workflow:status',
        payload: {
          projectId: 9,
          currentStep: WorkflowStep.OUTLINE_GENERATION,
          status: WorkflowStatus.RUNNING
        }
      });
    });
  });

  describe('StepCoordinator', () => {
    function createState(projectId = 1): WorkflowState {
      return {
        projectId,
        currentStep: WorkflowStep.OUTLINE_GENERATION,
        status: WorkflowStatus.PENDING,
        stepHistory: [],
        rollbackHistory: [],
        iterationCount: {
          [WorkflowStep.OUTLINE_GENERATION]: 0,
          [WorkflowStep.CHARACTER_DESIGN]: 0,
          [WorkflowStep.VOLUME_PLANNING]: 0,
          [WorkflowStep.VOLUME_CONTENT_GENERATION]: 0,
          [WorkflowStep.CHAPTER_PLANNING]: 0,
          [WorkflowStep.CHAPTER_CONTENT_GENERATION]: 0,
          [WorkflowStep.CHAPTER_TEXT_GENERATION]: 0,
          [WorkflowStep.PLOT_OPTIMIZATION]: 0,
          [WorkflowStep.STYLE_UNIFICATION]: 0,
          [WorkflowStep.CHARACTER_CONSISTENCY]: 0,
          [WorkflowStep.POLISH]: 0,
          [WorkflowStep.READER_ASSESSMENT]: 0,
          [WorkflowStep.FINAL_APPROVAL]: 0
        }
      };
    }

    test('returns completed result and persists successful step execution', async () => {
      const state = createState(11);
      const recordedSteps: StepRecord[] = [];
      const validationResults: Array<{ stepId: number; validation: ValidationResult }> = [];
      const broadcasts: Array<{ projectId: number; status: Record<string, unknown> }> = [];
      let wroteOutput = false;

      const coordinator = new StepCoordinator(
        {
          executeAgent: async () => ({
            success: true,
            output: { outline: { ok: true } },
            qualityScore: 88,
            tokenUsage: 10
          }),
          getAgentType: () => 'OutlineAgent'
        } as any,
        {
          validate: () => ({ passed: true, issues: [], qualityScore: 88 })
        } as any,
        {
          canRollback: () => true,
          decideRollbackTarget: () => WorkflowStep.OUTLINE_GENERATION,
          recordRollback: () => ({
            id: 0,
            projectId: 11,
            fromStep: WorkflowStep.OUTLINE_GENERATION,
            toStep: WorkflowStep.OUTLINE_GENERATION,
            reason: 'outline_problem',
            rollbackAt: Date.now()
          })
        } as any,
        {
          recordStep: (projectId: number, stepRecord: StepRecord) => {
            stepRecord.stepId = 101;
            recordedSteps.push({ ...stepRecord });
          },
          recordValidationResult: (stepId: number, validation: ValidationResult) => {
            validationResults.push({ stepId, validation });
          },
          recordRollback: () => {
            throw new Error('rollback should not be recorded');
          }
        } as any,
        {
          broadcastStatus: (projectId: number, status: Record<string, unknown>) => {
            broadcasts.push({ projectId, status });
          }
        } as any,
        {} as any
      );

      const result = await coordinator.executeStepWithRetry(
        WorkflowStep.OUTLINE_GENERATION,
        { projectId: 11, plannedVolumes: 4 },
        state,
        state.iterationCount,
        state.stepHistory,
        state.rollbackHistory,
        async () => {
          wroteOutput = true;
        },
        () => 8
      );

      expect(result).toEqual({
        status: WorkflowStatus.COMPLETED,
        qualityScore: 88,
        iterations: 1
      });
      expect(wroteOutput).toBe(true);
      expect(recordedSteps).toHaveLength(1);
      expect(validationResults).toHaveLength(1);
      expect(state.stepHistory).toHaveLength(1);
      expect(broadcasts.at(-1)?.status.status).toBe(WorkflowStatus.COMPLETED);
    });

    test('records rollback and broadcasts when validation failure can roll back', async () => {
      const state = createState(15);
      const rollbackHistory = state.rollbackHistory;
      const broadcasts: Array<Record<string, unknown>> = [];
      const rollbackRecords: Array<Record<string, unknown>> = [];

      const coordinator = new StepCoordinator(
        {} as any,
        {} as any,
        {
          canRollback: () => true,
          decideRollbackTarget: () => WorkflowStep.CHARACTER_DESIGN,
          recordRollback: () => ({
            id: 0,
            projectId: 15,
            fromStep: WorkflowStep.CHARACTER_CONSISTENCY,
            toStep: WorkflowStep.CHARACTER_DESIGN,
            reason: 'character_problem',
            rollbackAt: Date.now()
          })
        } as any,
        {
          recordRollback: (record: Record<string, unknown>) => {
            rollbackRecords.push(record);
          }
        } as any,
        {
          broadcastStatus: (_projectId: number, status: Record<string, unknown>) => {
            broadcasts.push(status);
          }
        } as any,
        {} as any
      );

      const rollbackTarget = await coordinator.handleValidationFailure(
        WorkflowStep.CHARACTER_CONSISTENCY,
        {
          passed: false,
          issues: ['Character consistency problem detected'],
          qualityScore: 40
        },
        { projectId: 15 },
        state,
        state.iterationCount,
        state.stepHistory,
        rollbackHistory
      );

      expect(rollbackTarget).toBe(WorkflowStep.CHARACTER_DESIGN);
      expect(rollbackRecords).toHaveLength(1);
      expect(rollbackHistory).toHaveLength(1);
      expect(broadcasts.at(-1)?.status).toBe(WorkflowStatus.ROLLBACK);
    });

    test('maps validation issues to rollback reasons', () => {
      const coordinator = new StepCoordinator(
        {} as any,
        {} as any,
        {} as any,
        {} as any,
        {} as any,
        {} as any
      );

      expect(coordinator.determineRollbackReason(['Style inconsistency found'])).toBe('style_problem');
      expect(coordinator.determineRollbackReason(['Character arc regression found'])).toBe('character_problem');
      expect(coordinator.determineRollbackReason(['Unexpected issue'])).toBe('outline_problem');
    });
  });
});
