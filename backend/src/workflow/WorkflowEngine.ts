// backend/src/workflow/WorkflowEngine.ts

import type { Database } from 'bun:sqlite';
import type { Server } from 'socket.io';
import { FileManager } from '../services/FileManager.js';
import { CreateNovelInput } from '../models/Workflow.js';
import { RollbackEngine } from './RollbackEngine.js';
import { StepCoordinator } from './StepCoordinator.js';
import { StepExecutor } from './StepExecutor.js';
import { ValidationEngine } from './ValidationEngine.js';
import { WorkflowBroadcaster } from './WorkflowBroadcaster.js';
import { WorkflowRepository } from './WorkflowRepository.js';
import { RollbackRecord, StepRecord, ValidationResult, WorkflowResult, WorkflowState, WorkflowStatus, WorkflowStep } from './types.js';

export class WorkflowEngine {
  private validator: ValidationEngine;
  private rollbackEngine: RollbackEngine;
  private executor: StepExecutor;
  private fileManager: FileManager;
  private repository: WorkflowRepository;
  private broadcaster: WorkflowBroadcaster;
  private state: WorkflowState;
  private readonly WORKFLOW_SEQUENCE: WorkflowStep[] = [WorkflowStep.OUTLINE_GENERATION, WorkflowStep.CHARACTER_DESIGN, WorkflowStep.VOLUME_PLANNING, WorkflowStep.VOLUME_CONTENT_GENERATION, WorkflowStep.CHAPTER_PLANNING, WorkflowStep.CHAPTER_CONTENT_GENERATION, WorkflowStep.CHAPTER_TEXT_GENERATION, WorkflowStep.PLOT_OPTIMIZATION, WorkflowStep.STYLE_UNIFICATION, WorkflowStep.CHARACTER_CONSISTENCY, WorkflowStep.POLISH, WorkflowStep.READER_ASSESSMENT, WorkflowStep.FINAL_APPROVAL];

  constructor(db: Database, io: Server) {
    this.validator = new ValidationEngine();
    this.rollbackEngine = new RollbackEngine();
    this.executor = new StepExecutor(db);
    this.fileManager = new FileManager(db);
    this.repository = new WorkflowRepository(db);
    this.broadcaster = new WorkflowBroadcaster(io);
    this.state = this.initializeState();
  }

  private getCoordinator(): StepCoordinator {
    return new StepCoordinator(this.executor, this.validator, this.rollbackEngine, this.repository, this.broadcaster, this.fileManager);
  }

  private initializeState(): WorkflowState {
    return { projectId: 0, currentStep: WorkflowStep.OUTLINE_GENERATION, status: WorkflowStatus.PENDING, stepHistory: [], rollbackHistory: [], iterationCount: this.createEmptyIterationCount() };
  }

  private createEmptyIterationCount(): Record<WorkflowStep, number> {
    const counts: Partial<Record<WorkflowStep, number>> = {};
    this.WORKFLOW_SEQUENCE.forEach(step => { counts[step] = 0; });
    return counts as Record<WorkflowStep, number>;
  }

  async executeWorkflow(input: CreateNovelInput): Promise<WorkflowResult> {
    this.initializeProject(input);
    this.state.projectId = input.projectId;
    this.state.status = WorkflowStatus.RUNNING;
    this.state.currentStep = WorkflowStep.OUTLINE_GENERATION;
    this.repository.updateProjectStatus(input.projectId, 'in_progress');
    let isPaused = false;
    this.broadcaster.broadcastStatus(input.projectId, { projectId: input.projectId, currentStep: WorkflowStep.OUTLINE_GENERATION, status: WorkflowStatus.RUNNING, progress: 0 });

    let currentStepIndex = 0;
    let totalIterations = 0;
    let rollbackCount = 0;
    let finalQuality = 0;
    const completedSteps: Set<WorkflowStep> = new Set();

    while (currentStepIndex < this.WORKFLOW_SEQUENCE.length && !isPaused) {
      const step = this.WORKFLOW_SEQUENCE[currentStepIndex];
      this.state.currentStep = step;
      const stepInput = this.prepareStepInput(step, input);
      const result = await this.executeStepWithRetry(step, stepInput);

      if (result.status === WorkflowStatus.PAUSED) {
        this.state.status = WorkflowStatus.PAUSED;
        this.repository.updateProjectStatus(input.projectId, 'paused');
        isPaused = true;
        this.broadcaster.broadcastStatus(input.projectId, { projectId: input.projectId, currentStep: step, status: WorkflowStatus.PAUSED, reason: 'Max iterations exceeded', iterationCount: this.state.iterationCount[step] });
        break;
      }

      if (result.status === WorkflowStatus.FAILED) {
        this.state.status = WorkflowStatus.FAILED;
        this.repository.updateProjectStatus(input.projectId, 'paused');
        this.broadcaster.broadcastStatus(input.projectId, {
          projectId: input.projectId,
          currentStep: step,
          status: WorkflowStatus.FAILED,
          reason: result.reason || '执行失败',
          validationIssues: result.issues
        });
        break;
      }

      if (result.rollback) {
        rollbackCount++;
        const rollbackIndex = this.WORKFLOW_SEQUENCE.indexOf(result.rollbackTarget!);
        currentStepIndex = rollbackIndex;
        for (let i = rollbackIndex; i < this.WORKFLOW_SEQUENCE.length; i++) {
          this.state.iterationCount[this.WORKFLOW_SEQUENCE[i]] = 0;
        }
        continue;
      }

      completedSteps.add(step);
      totalIterations += result.iterations;
      finalQuality = result.qualityScore;
      currentStepIndex++;
    }

    const stepsCompleted = completedSteps.size;

    if (stepsCompleted === this.WORKFLOW_SEQUENCE.length) {
      this.state.status = WorkflowStatus.COMPLETED;
      this.repository.updateProjectStatus(input.projectId, 'completed');
      this.broadcaster.broadcastStatus(input.projectId, { projectId: input.projectId, currentStep: WorkflowStep.FINAL_APPROVAL, status: WorkflowStatus.COMPLETED, progress: 100, finalQuality });
    }

    return { success: this.state.status === WorkflowStatus.COMPLETED, stepsCompleted, totalIterations, rollbackCount, finalQuality };
  }

  async executeStep(step: WorkflowStep, input: Record<string, unknown>): Promise<{ success: boolean; qualityScore: number; iterations: number; rollback?: boolean; rollbackTarget?: WorkflowStep; reason?: string; issues?: string[]; }> {
    const projectId = input.projectId as number;
    if (!this.repository.projectExists(projectId)) {
      this.repository.createProject(projectId, input);
    }
    this.state.projectId = projectId;
    this.state.currentStep = step;
    const result = await this.executeStepWithRetry(step, input);

    return { success: result.status === WorkflowStatus.COMPLETED, qualityScore: result.qualityScore, iterations: result.iterations, rollback: result.rollback, rollbackTarget: result.rollbackTarget };
  }

  private async executeStepWithRetry(step: WorkflowStep, input: Record<string, unknown>): Promise<{ status: WorkflowStatus; qualityScore: number; iterations: number; rollback?: boolean; rollbackTarget?: WorkflowStep; reason?: string; issues?: string[]; }> {
    return this.getCoordinator().executeStepWithRetry(
      step, input, this.state, this.state.iterationCount, this.state.stepHistory, this.state.rollbackHistory,
      (currentStep, output, currentInput) => this.writeOutputFiles(currentStep, output, currentInput),
      currentStep => this.calculateProgress(currentStep)
    );
  }

  private async writeOutputFiles(step: WorkflowStep, output: any, _input: Record<string, unknown>): Promise<void> {
    const projectId = this.state.projectId;

    try {
      const project = await this.repository.getProjectData(projectId);
      const directoryExists = await this.fileManager.projectDirectoryExists(projectId);
      if (!directoryExists) {
        await this.fileManager.createProjectDirectory(project);
      }

      switch (step) {
        case WorkflowStep.OUTLINE_GENERATION:
          if (output.outline) await this.fileManager.writeOutline(projectId, output.outline);
          break;
        case WorkflowStep.CHARACTER_DESIGN:
          if (output.characters) await this.fileManager.writeCharacters(projectId, output.characters);
          break;
        case WorkflowStep.CHAPTER_TEXT_GENERATION:
          if (output.volumeNum && output.chapterNum && output.chapter && output.chapterText) {
            await this.fileManager.writeChapter(projectId, output.volumeNum, output.chapterNum, output.chapter, output.chapterText);
          }
          break;
        case WorkflowStep.FINAL_APPROVAL:
          await this.fileManager.exportFullNovel(projectId);
          break;
      }
    } catch (error) {
      console.error(`[WorkflowEngine] Error writing output files for step ${step}:`, error);
    }
  }

  handleValidationFailure(step: WorkflowStep, validation: ValidationResult, input: Record<string, unknown>): Promise<WorkflowStep | null> {
    return this.getCoordinator().handleValidationFailure(step, validation, input, this.state, this.state.iterationCount, this.state.stepHistory, this.state.rollbackHistory);
  }

  recordStep(projectId: number, stepRecord: StepRecord): void {
    const persistedRecord = { ...stepRecord, iterationCount: this.state.iterationCount[stepRecord.step] || 0 };
    this.repository.recordStep(projectId, persistedRecord);
    stepRecord.stepId = persistedRecord.stepId;
  }

  recordValidationResult(stepId: number, validation: ValidationResult): void {
    this.repository.recordValidationResult(stepId, validation);
  }

  recordRollback(rollbackRecord: RollbackRecord): void {
    this.repository.recordRollback(rollbackRecord);
  }

  broadcastStatus(status: Record<string, unknown>): void {
    this.broadcaster.broadcastStatus(Number(status.projectId), status);
  }

  getState(): WorkflowState {
    return this.state;
  }

  private initializeProject(input: CreateNovelInput): void {
    this.repository.createProject(input.projectId, input);
  }

  private calculateProgress(step: WorkflowStep): number {
    return Math.round((this.WORKFLOW_SEQUENCE.indexOf(step) / this.WORKFLOW_SEQUENCE.length) * 100);
  }

  private prepareStepInput(step: WorkflowStep, baseInput: CreateNovelInput): Record<string, unknown> {
    const input: Record<string, unknown> = { projectId: baseInput.projectId, userInput: baseInput.userInput, genre: baseInput.genre, targetWordCount: baseInput.targetWordCount, chapterCount: baseInput.chapterCount, plannedVolumes: 4 };

    if (this.state.stepHistory.length > 0) {
      for (const stepRecord of this.state.stepHistory) {
        if (step === WorkflowStep.CHARACTER_DESIGN && stepRecord.step === WorkflowStep.OUTLINE_GENERATION) {
          const outlineOutput = stepRecord.output;
          if (outlineOutput) {
            input.outline = outlineOutput.mainPlot || outlineOutput.outline || '';
            input.world_setting = outlineOutput.worldSetting?.powerSystem || outlineOutput.worldSetting || outlineOutput.world_setting || '';
          }
        }

        if ((step === WorkflowStep.VOLUME_PLANNING || step === WorkflowStep.VOLUME_CONTENT_GENERATION) && stepRecord.step === WorkflowStep.OUTLINE_GENERATION) {
          const outlineOutput = stepRecord.output;
          if (outlineOutput) {
            input.outline = outlineOutput.mainPlot || outlineOutput.outline || '';
            input.worldSetting = outlineOutput.worldSetting;
          }
        }

        if (step === WorkflowStep.CHAPTER_PLANNING && stepRecord.step === WorkflowStep.VOLUME_PLANNING) {
          input.volumeInfo = stepRecord.output;
        }
      }
    }

    return input;
  }
}
