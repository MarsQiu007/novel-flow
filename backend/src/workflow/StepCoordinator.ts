import { FileManager } from '../services/FileManager.js';
import { RollbackEngine } from './RollbackEngine.js';
import { StepExecutor } from './StepExecutor.js';
import { ValidationEngine } from './ValidationEngine.js';
import { WorkflowBroadcaster } from './WorkflowBroadcaster.js';
import { WorkflowRepository } from './WorkflowRepository.js';
import {
  RollbackRecord,
  StepRecord,
  ValidationResult,
  WorkflowState,
  WorkflowStatus,
  WorkflowStep
} from './types.js';

type ExecuteStepResult = {
  status: WorkflowStatus;
  qualityScore: number;
  iterations: number;
  rollback?: boolean;
  rollbackTarget?: WorkflowStep;
  reason?: string;
  issues?: string[];
};

export class StepCoordinator {
  private readonly MAX_ITERATIONS = 5;

  constructor(
    private readonly executor: StepExecutor,
    private readonly validator: ValidationEngine,
    private readonly rollbackEngine: RollbackEngine,
    private readonly repository: WorkflowRepository,
    private readonly broadcaster: WorkflowBroadcaster,
    fileManager: FileManager
  ) {
    void fileManager;
  }

  async executeStepWithRetry(
    step: WorkflowStep,
    input: Record<string, unknown>,
    state: WorkflowState,
    iterationCount: Record<WorkflowStep, number>,
    stepHistory: StepRecord[],
    rollbackHistory: RollbackRecord[],
    writeOutputFiles: (step: WorkflowStep, output: unknown, input: Record<string, unknown>) => Promise<void>,
    calculateProgress: (step: WorkflowStep) => number
  ): Promise<ExecuteStepResult> {
    const startTime = Date.now();
    let iterations = 0;
    let lastValidation: ValidationResult | null = null;
    let lastOutput: unknown = null;
    const currentIterationCount = iterationCount[step] || 0;

    while (iterations < this.MAX_ITERATIONS && currentIterationCount + iterations < this.MAX_ITERATIONS) {
      iterations++;
      iterationCount[step]++;

      this.broadcaster.broadcastStatus(state.projectId, {
        projectId: state.projectId,
        currentStep: step,
        status: WorkflowStatus.RUNNING,
        currentStepNumber: step,
        currentIteration: iterations,
        progress: calculateProgress(step)
      });

      const agentResult = await this.executor.executeAgent(step, input);

      if (!agentResult.success) {
        lastValidation = {
          passed: false,
          issues: [agentResult.error || 'Agent execution failed'],
          qualityScore: 0
        };
        continue;
      }

      lastOutput = agentResult.output;
      const validation = this.validator.validate(step, lastOutput, {
        plannedVolumes: input.plannedVolumes as number,
        chapterWordCountMin: input.chapterWordCountMin as number,
        chapterWordCountMax: input.chapterWordCountMax as number,
      });

      lastValidation = validation;

      if (validation.passed) {
        await writeOutputFiles(step, lastOutput, input);

        const stepRecord: StepRecord & { iterationCount: number } = {
          stepId: 0,
          step,
          status: WorkflowStatus.COMPLETED,
          agentType: this.executor.getAgentType(step),
          qualityScore: validation.qualityScore,
          startedAt: startTime,
          completedAt: Date.now(),
          output: lastOutput,
          iterationCount: iterationCount[step] || 0
        };

        this.repository.recordStep(state.projectId, stepRecord);
        this.repository.recordValidationResult(stepRecord.stepId, validation);
        stepHistory.push(stepRecord);

        this.broadcaster.broadcastStatus(state.projectId, {
          projectId: state.projectId,
          currentStep: step,
          status: WorkflowStatus.COMPLETED,
          currentStepNumber: step,
          currentIteration: iterations,
          qualityScore: validation.qualityScore,
          progress: calculateProgress(step)
        });

        return {
          status: WorkflowStatus.COMPLETED,
          qualityScore: validation.qualityScore,
          iterations
        };
      }

      this.broadcaster.broadcastStatus(state.projectId, {
        projectId: state.projectId,
        currentStep: step,
        status: WorkflowStatus.RUNNING,
        currentStepNumber: step,
        currentIteration: iterations,
        validationFailed: true,
        issues: validation.issues
      });
    }

    if (iterations >= this.MAX_ITERATIONS && lastValidation && !lastValidation.passed) {
      const rollbackTarget = await this.handleValidationFailure(
        step,
        lastValidation,
        input,
        state,
        iterationCount,
        stepHistory,
        rollbackHistory
      );

      if (rollbackTarget === null) {
        return {
          status: WorkflowStatus.PAUSED,
          qualityScore: 0,
          iterations
        };
      }

      return {
        status: WorkflowStatus.ROLLBACK,
        qualityScore: 0,
        iterations,
        rollback: true,
        rollbackTarget
      };
    }

    // Broadcast FAILED status to frontend before returning
    const failedReason = 'Step execution failed after all retries';
    const failedIssues = lastValidation ? lastValidation.issues : [];

    const failedStepRecord: StepRecord & { iterationCount: number } = {
      stepId: 0,
      step,
      status: WorkflowStatus.FAILED,
      agentType: this.executor.getAgentType(step),
      qualityScore: 0,
      startedAt: startTime,
      completedAt: Date.now(),
      output: lastOutput,
      iterationCount: iterationCount[step] || 0
    };

    this.repository.recordStep(state.projectId, failedStepRecord);
    if (lastValidation) {
      this.repository.recordValidationResult(failedStepRecord.stepId, lastValidation);
    }
    stepHistory.push(failedStepRecord);

    this.broadcaster.broadcastStatus(state.projectId, {
      projectId: state.projectId,
      currentStep: step,
      status: WorkflowStatus.FAILED,
      currentStepNumber: step,
      reason: failedReason,
      validationIssues: failedIssues
    });

    return {
      status: WorkflowStatus.FAILED,
      qualityScore: 0,
      iterations,
      reason: failedReason,
      issues: failedIssues
    };
  }

  async handleValidationFailure(
    step: WorkflowStep,
    validation: ValidationResult,
    input: Record<string, unknown>,
    state: WorkflowState,
    iterationCount: Record<WorkflowStep, number>,
    _stepHistory: StepRecord[],
    rollbackHistory: RollbackRecord[]
  ): Promise<WorkflowStep | null> {
    const projectId = input.projectId as number;
    if (state.projectId !== projectId) {
      state.projectId = projectId;
    }

    const reason = this.determineRollbackReason(validation.issues);
    const iterationCountMap = new Map<WorkflowStep, number>();
    Object.entries(iterationCount).forEach(([key, value]) => {
      iterationCountMap.set(Number(key) as WorkflowStep, value);
    });

    if (!this.rollbackEngine.canRollback(step, iterationCountMap)) {
      state.status = WorkflowStatus.PAUSED;
      this.broadcaster.broadcastStatus(state.projectId, {
        projectId: state.projectId,
        currentStep: step,
        status: WorkflowStatus.PAUSED,
        currentStepNumber: step,
        reason: 'Max rollback iterations exceeded',
        validationIssues: validation.issues
      });
      return null;
    }

    const rollbackTarget = this.rollbackEngine.decideRollbackTarget(step, reason);
    const rollbackRecord = this.rollbackEngine.recordRollback(
      state.projectId,
      step,
      rollbackTarget,
      reason
    );

    this.repository.recordRollback(rollbackRecord);
    rollbackHistory.push(rollbackRecord);
    iterationCount[rollbackTarget] = 0;

    this.broadcaster.broadcastStatus(state.projectId, {
      projectId: state.projectId,
      currentStep: step,
      status: WorkflowStatus.ROLLBACK,
      currentStepNumber: step,
      rollbackTarget,
      reason,
      rollbackCount: rollbackHistory.length
    });

    return rollbackTarget;
  }

  determineRollbackReason(issues: string[]): string {
    const issueToReasonMap: Record<string, string> = {
      style: 'style_problem',
      'chapter logic': 'chapter_logic_problem',
      'volume logic': 'volume_logic_problem',
      character: 'character_problem',
      outline: 'outline_problem',
      plot: 'plot_problem'
    };

    for (const issue of issues) {
      for (const [keyword, reason] of Object.entries(issueToReasonMap)) {
        if (issue.toLowerCase().includes(keyword)) {
          return reason;
        }
      }
    }

    return 'outline_problem';
  }
}
