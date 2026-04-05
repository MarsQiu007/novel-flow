// backend/src/workflow/RollbackEngine.ts

import { WorkflowStep, RollbackRecord } from './types.js';

/** Maximum number of rollback iterations allowed for any workflow step */
const MAX_ITERATION_COUNT = 5;

export class RollbackEngine {
  private readonly rollbackMapping = {
    'style_problem': WorkflowStep.POLISH,
    'chapter_logic_problem': WorkflowStep.CHAPTER_CONTENT_GENERATION,
    'volume_logic_problem': WorkflowStep.VOLUME_CONTENT_GENERATION,
    'character_problem': WorkflowStep.CHARACTER_DESIGN,
    'outline_problem': WorkflowStep.OUTLINE_GENERATION,
    'plot_problem': WorkflowStep.PLOT_OPTIMIZATION
  } as const;

  /**
   * Determines the appropriate rollback target step based on the current step and rollback reason.
   *
   * @param currentStep - The current workflow step
   * @param reason - The reason for rollback (e.g., 'style_problem', 'character_problem')
   * @returns The target workflow step to rollback to, defaults to OUTLINE_GENERATION if reason is not recognized
   */
  decideRollbackTarget(_currentStep: WorkflowStep, reason: string): WorkflowStep {
    // currentStep is intentionally not used - rollback target depends only on problem type
    const target = this.rollbackMapping[reason as keyof typeof this.rollbackMapping];
    return target || WorkflowStep.OUTLINE_GENERATION;
  }

  /**
   * Checks if a rollback can be performed for a given step based on iteration count.
   *
   * @param step - The workflow step to check
   * @param iterationCount - Map tracking the number of rollback iterations per step
   * @returns True if rollback is allowed (iteration count < MAX_ITERATION_COUNT), false otherwise
   */
  canRollback(step: WorkflowStep, iterationCount: Map<WorkflowStep, number>): boolean {
    const count = iterationCount.get(step) || 0;
    return count < MAX_ITERATION_COUNT;
  }

  /**
   * Creates a record of a rollback operation for persistence.
   *
   * @param projectId - The ID of the project
   * @param fromStep - The workflow step being rolled back from
   * @param toStep - The target workflow step being rolled back to
   * @param reason - The reason for the rollback
   * @returns A RollbackRecord object with the rollback details
   */
  recordRollback(
    projectId: number,
    fromStep: WorkflowStep,
    toStep: WorkflowStep,
    reason: string
  ): RollbackRecord {
    return {
      id: 0, // Will be set by database auto-increment
      projectId,
      fromStep,
      toStep,
      reason,
      rollbackAt: Date.now()
    };
  }
}