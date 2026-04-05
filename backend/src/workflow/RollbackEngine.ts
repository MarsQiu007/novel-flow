// backend/src/workflow/RollbackEngine.ts

import { WorkflowStep, RollbackRecord } from './types.js';

export class RollbackEngine {
  private readonly rollbackMapping = {
    'style_problem': WorkflowStep.POLISH,
    'chapter_logic_problem': WorkflowStep.CHAPTER_CONTENT_GENERATION,
    'volume_logic_problem': WorkflowStep.VOLUME_CONTENT_GENERATION,
    'character_problem': WorkflowStep.CHARACTER_DESIGN,
    'outline_problem': WorkflowStep.OUTLINE_GENERATION,
    'plot_problem': WorkflowStep.PLOT_OPTIMIZATION
  };

  decideRollbackTarget(currentStep: WorkflowStep, reason: string): WorkflowStep {
    const target = this.rollbackMapping[reason as keyof typeof this.rollbackMapping];
    return target || WorkflowStep.OUTLINE_GENERATION;
  }

  canRollback(step: WorkflowStep, iterationCount: Map<WorkflowStep, number>): boolean {
    const count = iterationCount.get(step) || 0;
    return count < 5;
  }

  recordRollback(
    projectId: number,
    fromStep: WorkflowStep,
    toStep: WorkflowStep,
    reason: string
  ): RollbackRecord {
    return {
      id: 0,
      projectId,
      fromStep,
      toStep,
      reason,
      rollbackAt: Date.now()
    };
  }
}