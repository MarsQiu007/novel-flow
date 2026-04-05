// backend/tests/workflow/rollback-engine.test.ts

import { describe, it, expect } from 'vitest';
import { RollbackEngine } from '../../src/workflow/RollbackEngine.js';
import { WorkflowStep } from '../../src/workflow/types.js';

describe('RollbackEngine', () => {
  const engine = new RollbackEngine();

  describe('decideRollbackTarget', () => {
    it('should map style_problem to POLISH', () => {
      const currentStep = WorkflowStep.READER_ASSESSMENT;
      const reason = 'style_problem';

      const target = engine.decideRollbackTarget(currentStep, reason);

      expect(target).toBe(WorkflowStep.POLISH);
    });

    it('should map chapter_logic_problem to CHAPTER_CONTENT_GENERATION', () => {
      const currentStep = WorkflowStep.READER_ASSESSMENT;
      const reason = 'chapter_logic_problem';

      const target = engine.decideRollbackTarget(currentStep, reason);

      expect(target).toBe(WorkflowStep.CHAPTER_CONTENT_GENERATION);
    });

    it('should map volume_logic_problem to VOLUME_CONTENT_GENERATION', () => {
      const currentStep = WorkflowStep.READER_ASSESSMENT;
      const reason = 'volume_logic_problem';

      const target = engine.decideRollbackTarget(currentStep, reason);

      expect(target).toBe(WorkflowStep.VOLUME_CONTENT_GENERATION);
    });

    it('should map character_problem to CHARACTER_DESIGN', () => {
      const currentStep = WorkflowStep.READER_ASSESSMENT;
      const reason = 'character_problem';

      const target = engine.decideRollbackTarget(currentStep, reason);

      expect(target).toBe(WorkflowStep.CHARACTER_DESIGN);
    });

    it('should map outline_problem to OUTLINE_GENERATION', () => {
      const currentStep = WorkflowStep.READER_ASSESSMENT;
      const reason = 'outline_problem';

      const target = engine.decideRollbackTarget(currentStep, reason);

      expect(target).toBe(WorkflowStep.OUTLINE_GENERATION);
    });

    it('should map plot_problem to PLOT_OPTIMIZATION', () => {
      const currentStep = WorkflowStep.READER_ASSESSMENT;
      const reason = 'plot_problem';

      const target = engine.decideRollbackTarget(currentStep, reason);

      expect(target).toBe(WorkflowStep.PLOT_OPTIMIZATION);
    });

    it('should default to OUTLINE_GENERATION for unknown reason', () => {
      const currentStep = WorkflowStep.READER_ASSESSMENT;
      const reason = 'unknown_problem';

      const target = engine.decideRollbackTarget(currentStep, reason);

      expect(target).toBe(WorkflowStep.OUTLINE_GENERATION);
    });
  });

  describe('canRollback', () => {
    it('should allow rollback when iteration count is below limit', () => {
      const iterationCount = new Map<WorkflowStep, number>();
      iterationCount.set(WorkflowStep.POLISH, 3);

      const canRollback = engine.canRollback(WorkflowStep.POLISH, iterationCount);

      expect(canRollback).toBe(true);
    });

    it('should allow rollback when iteration count is zero', () => {
      const iterationCount = new Map<WorkflowStep, number>();

      const canRollback = engine.canRollback(WorkflowStep.POLISH, iterationCount);

      expect(canRollback).toBe(true);
    });

    it('should allow rollback when iteration count is 4 (below max)', () => {
      const iterationCount = new Map<WorkflowStep, number>();
      iterationCount.set(WorkflowStep.POLISH, 4);

      const canRollback = engine.canRollback(WorkflowStep.POLISH, iterationCount);

      expect(canRollback).toBe(true);
    });

    it('should deny rollback when iteration count reaches limit (5)', () => {
      const iterationCount = new Map<WorkflowStep, number>();
      iterationCount.set(WorkflowStep.POLISH, 5);

      const canRollback = engine.canRollback(WorkflowStep.POLISH, iterationCount);

      expect(canRollback).toBe(false);
    });

    it('should deny rollback when iteration count exceeds limit', () => {
      const iterationCount = new Map<WorkflowStep, number>();
      iterationCount.set(WorkflowStep.POLISH, 6);

      const canRollback = engine.canRollback(WorkflowStep.POLISH, iterationCount);

      expect(canRollback).toBe(false);
    });

    it('should check iteration count for different steps independently', () => {
      const iterationCount = new Map<WorkflowStep, number>();
      iterationCount.set(WorkflowStep.POLISH, 5);
      iterationCount.set(WorkflowStep.CHARACTER_DESIGN, 3);

      expect(engine.canRollback(WorkflowStep.POLISH, iterationCount)).toBe(false);
      expect(engine.canRollback(WorkflowStep.CHARACTER_DESIGN, iterationCount)).toBe(true);
    });
  });

  describe('recordRollback', () => {
    it('should create a rollback record with all fields', () => {
      const projectId = 42;
      const fromStep = WorkflowStep.READER_ASSESSMENT;
      const toStep = WorkflowStep.POLISH;
      const reason = 'style_problem';

      const record = engine.recordRollback(projectId, fromStep, toStep, reason);

      expect(record.id).toBe(0);
      expect(record.projectId).toBe(projectId);
      expect(record.fromStep).toBe(fromStep);
      expect(record.toStep).toBe(toStep);
      expect(record.reason).toBe(reason);
      expect(record.rollbackAt).toBeGreaterThan(0);
    });

    it('should create different records with different timestamps', async () => {
      const projectId = 42;
      const fromStep = WorkflowStep.READER_ASSESSMENT;
      const toStep = WorkflowStep.POLISH;
      const reason = 'style_problem';

      const record1 = engine.recordRollback(projectId, fromStep, toStep, reason);
      await new Promise(resolve => setTimeout(resolve, 10));
      const record2 = engine.recordRollback(projectId, fromStep, toStep, reason);

      expect(record2.rollbackAt).toBeGreaterThanOrEqual(record1.rollbackAt);
    });

    it('should create records for different rollback scenarios', () => {
      const projectId = 100;

      const record1 = engine.recordRollback(
        projectId,
        WorkflowStep.READER_ASSESSMENT,
        WorkflowStep.OUTLINE_GENERATION,
        'outline_problem'
      );

      const record2 = engine.recordRollback(
        projectId,
        WorkflowStep.FINAL_APPROVAL,
        WorkflowStep.CHARACTER_DESIGN,
        'character_problem'
      );

      expect(record1.reason).toBe('outline_problem');
      expect(record1.fromStep).toBe(WorkflowStep.READER_ASSESSMENT);
      expect(record1.toStep).toBe(WorkflowStep.OUTLINE_GENERATION);

      expect(record2.reason).toBe('character_problem');
      expect(record2.fromStep).toBe(WorkflowStep.FINAL_APPROVAL);
      expect(record2.toStep).toBe(WorkflowStep.CHARACTER_DESIGN);
    });
  });
});