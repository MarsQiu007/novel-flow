// backend/src/workflow/WorkflowEngine.ts

import { Database } from 'bun:sqlite';
import { Server } from 'socket.io';
import { ValidationEngine } from './ValidationEngine.js';
import { RollbackEngine } from './RollbackEngine.js';
import { StepExecutor } from './StepExecutor.js';
import { FileManager } from '../services/FileManager.js';
import {
  WorkflowStep,
  WorkflowStatus,
  WorkflowState,
  StepRecord,
  RollbackRecord,
  ValidationResult,
  WorkflowResult,
  Outline,
  Characters,
  Volume,
  Chapter
} from './types.js';
import { CreateNovelInput, AgentCallResult } from '../models/Workflow.js';

/**
 * WorkflowEngine
 *
 * The core orchestration component that coordinates the entire 13-step novel creation workflow.
 * Integrates validation, rollback, execution, WebSocket broadcasting, and database persistence.
 *
 * Workflow Flow:
 * 1. Execute step via StepExecutor
 * 2. Validate output via ValidationEngine
 * 3. If validation fails and iterations < MAX_ITERATIONS, rollback to target step
 * 4. If validation fails and iterations >= MAX_ITERATIONS, pause and notify human
 * 5. If validation passes, record to database, broadcast via WebSocket, proceed to next step
 * 6. Repeat until all 13 steps complete
 *
 * @example
 * ```typescript
 * const engine = new WorkflowEngine(db, io);
 * const result = await engine.executeWorkflow({
 *   projectId: 1,
 *   userInput: 'A fantasy novel',
 *   genre: 'fantasy',
 *   targetWordCount: 200000,
 *   chapterCount: 60
 * });
 * ```
 */
export class WorkflowEngine {
  private db: Database;
  private io: Server;
  private validator: ValidationEngine;
  private rollbackEngine: RollbackEngine;
  private executor: StepExecutor;
  private fileManager: FileManager;
  private state: WorkflowState;

  /** Maximum number of iterations allowed per step before pausing */
  private readonly MAX_ITERATIONS = 5;

  /** Ordered sequence of all 13 workflow steps */
  private readonly WORKFLOW_SEQUENCE: WorkflowStep[] = [
    WorkflowStep.OUTLINE_GENERATION,
    WorkflowStep.CHARACTER_DESIGN,
    WorkflowStep.VOLUME_PLANNING,
    WorkflowStep.VOLUME_CONTENT_GENERATION,
    WorkflowStep.CHAPTER_PLANNING,
    WorkflowStep.CHAPTER_CONTENT_GENERATION,
    WorkflowStep.CHAPTER_TEXT_GENERATION,
    WorkflowStep.PLOT_OPTIMIZATION,
    WorkflowStep.STYLE_UNIFICATION,
    WorkflowStep.CHARACTER_CONSISTENCY,
    WorkflowStep.POLISH,
    WorkflowStep.READER_ASSESSMENT,
    WorkflowStep.FINAL_APPROVAL
  ];

  constructor(db: Database, io: Server) {
    this.db = db;
    this.io = io;
    this.validator = new ValidationEngine();
    this.rollbackEngine = new RollbackEngine();
    this.executor = new StepExecutor(db);
    this.fileManager = new FileManager(db);
    this.state = this.initializeState();
  }

  /**
   * Initialize default workflow state
   */
  private initializeState(): WorkflowState {
    return {
      projectId: 0,
      currentStep: WorkflowStep.OUTLINE_GENERATION,
      status: WorkflowStatus.PENDING,
      stepHistory: [],
      rollbackHistory: [],
      iterationCount: this.createEmptyIterationCount()
    };
  }

  /**
   * Create empty iteration count map
   */
  private createEmptyIterationCount(): Record<WorkflowStep, number> {
    const counts: Partial<Record<WorkflowStep, number>> = {};
    this.WORKFLOW_SEQUENCE.forEach(step => {
      counts[step] = 0;
    });
    return counts as Record<WorkflowStep, number>;
  }

  /**
   * Execute the full 13-step workflow
   *
   * @param input - Novel creation input parameters
   * @returns WorkflowResult with success status, steps completed, and quality metrics
   */
  async executeWorkflow(input: CreateNovelInput): Promise<WorkflowResult> {
    // Initialize project in database
    this.initializeProject(input);

    // Set initial state
    this.state.projectId = input.projectId;
    this.state.status = WorkflowStatus.RUNNING;
    this.state.currentStep = WorkflowStep.OUTLINE_GENERATION;

    // Track pause state separately to avoid TypeScript narrowing issues
    let isPaused = false;

    // Broadcast workflow start
    this.broadcastStatus({
      projectId: input.projectId,
      currentStep: WorkflowStep.OUTLINE_GENERATION,
      status: WorkflowStatus.RUNNING,
      progress: 0
    });

    let currentStepIndex = 0;
    let totalIterations = 0;
    let rollbackCount = 0;
    let finalQuality = 0;
    const completedSteps: Set<WorkflowStep> = new Set();

    // Execute workflow in loop
    while (currentStepIndex < this.WORKFLOW_SEQUENCE.length && !isPaused) {
      const step = this.WORKFLOW_SEQUENCE[currentStepIndex];
      this.state.currentStep = step;

      // Prepare input for current step
      const stepInput = this.prepareStepInput(step, input);

      // Execute step with validation and rollback handling
      const result = await this.executeStepWithRetry(step, stepInput);

      if (result.status === WorkflowStatus.PAUSED) {
        this.state.status = WorkflowStatus.PAUSED;
        isPaused = true;
        this.broadcastStatus({
          projectId: input.projectId,
          currentStep: step,
          status: WorkflowStatus.PAUSED,
          reason: 'Max iterations exceeded',
          iterationCount: this.state.iterationCount[step]
        });
        break;
      }

      if (result.rollback) {
        rollbackCount++;
        // Jump back to rollback target
        const rollbackIndex = this.WORKFLOW_SEQUENCE.indexOf(result.rollbackTarget!);
        currentStepIndex = rollbackIndex;
        // Reset iteration counts for steps from rollback target onwards
        for (let i = rollbackIndex; i < this.WORKFLOW_SEQUENCE.length; i++) {
          this.state.iterationCount[this.WORKFLOW_SEQUENCE[i]] = 0;
        }
        continue;
      }

      // Step completed successfully - move to next step
      completedSteps.add(step);
      totalIterations += result.iterations;
      finalQuality = result.qualityScore;
      currentStepIndex++;
    }

    const stepsCompleted = completedSteps.size;

    // Mark workflow completed if all steps finished
    if (stepsCompleted === this.WORKFLOW_SEQUENCE.length) {
      this.state.status = WorkflowStatus.COMPLETED;
      this.updateProjectStatus(input.projectId, 'completed');
      this.broadcastStatus({
        projectId: input.projectId,
        currentStep: WorkflowStep.FINAL_APPROVAL,
        status: WorkflowStatus.COMPLETED,
        progress: 100,
        finalQuality
      });
    }

    return {
      success: this.state.status === WorkflowStatus.COMPLETED,
      stepsCompleted,
      totalIterations,
      rollbackCount,
      finalQuality
    };
  }

  /**
   * Execute a single workflow step with validation
   *
   * @param step - The workflow step to execute
   * @param input - Input data for the step
   * @returns Step execution result with success status and quality metrics
   */
  async executeStep(step: WorkflowStep, input: Record<string, unknown>): Promise<{
    success: boolean;
    qualityScore: number;
    iterations: number;
    rollback?: boolean;
    rollbackTarget?: WorkflowStep;
  }> {
    // Ensure project exists in database
    const projectId = input.projectId as number;
    if (!this.projectExists(projectId)) {
      this.createProject(projectId, input);
    }

    // Reset state for single step execution
    this.state.projectId = projectId;
    this.state.currentStep = step;

    const result = await this.executeStepWithRetry(step, input);

    // Return iteration count for this specific execution
    const iterationsThisExecution = result.iterations;

    return {
      success: result.status === WorkflowStatus.COMPLETED,
      qualityScore: result.qualityScore,
      iterations: iterationsThisExecution,
      rollback: result.rollback,
      rollbackTarget: result.rollbackTarget
    };
  }

  /**
   * Execute step with retry logic and rollback handling
   *
   * @param step - The workflow step to execute
   * @param input - Input data for the step
   * @returns Execution result with status, quality, iterations, and rollback info
   */
  private async executeStepWithRetry(step: WorkflowStep, input: Record<string, unknown>): Promise<{
    status: WorkflowStatus;
    qualityScore: number;
    iterations: number;
    rollback?: boolean;
    rollbackTarget?: WorkflowStep;
  }> {
    const startTime = Date.now();
    let iterations = 0;
    let qualityScore = 0;
    let lastValidation: ValidationResult | null = null;
    let lastOutput: any = null;

    // Get current iteration count for this step
    const currentIterationCount = this.state.iterationCount[step] || 0;

    // Retry loop - only retry if under max iterations total
    while (iterations < this.MAX_ITERATIONS && currentIterationCount + iterations < this.MAX_ITERATIONS) {
      iterations++;
      this.state.iterationCount[step]++;

      // Broadcast step execution start
      this.broadcastStatus({
        projectId: this.state.projectId,
        currentStep: step,
        status: WorkflowStatus.RUNNING,
        iteration: iterations,
        progress: this.calculateProgress(step)
      });

      // Execute agent
      const agentResult = await this.executor.executeAgent(step, input);

      if (!agentResult.success) {
        // Agent execution failed
        lastValidation = {
          passed: false,
          issues: [agentResult.error || 'Agent execution failed'],
          qualityScore: 0
        };
        continue;
      }

      lastOutput = agentResult.output;
      qualityScore = agentResult.qualityScore;

      // Validate output
      const validation = this.validator.validate(step, lastOutput, {
        plannedVolumes: input.plannedVolumes as number
      });

      lastValidation = validation;

      if (validation.passed) {
        // Validation passed - write files, record and proceed
        await this.writeOutputFiles(step, lastOutput, input);

        const stepRecord: StepRecord = {
          stepId: 0,
          step,
          status: WorkflowStatus.COMPLETED,
          agentType: this.executor.getAgentType(step),
          qualityScore: validation.qualityScore,
          startedAt: startTime,
          completedAt: Date.now()
        };

        this.recordStep(this.state.projectId, stepRecord);
        this.recordValidationResult(stepRecord.stepId, validation);
        this.state.stepHistory.push(stepRecord);

        // Broadcast step completion
        this.broadcastStatus({
          projectId: this.state.projectId,
          currentStep: step,
          status: WorkflowStatus.COMPLETED,
          qualityScore: validation.qualityScore,
          progress: this.calculateProgress(step)
        });

        return {
          status: WorkflowStatus.COMPLETED,
          qualityScore: validation.qualityScore,
          iterations
        };
      }

      // Validation failed - increment iteration count and retry
      this.broadcastStatus({
        projectId: this.state.projectId,
        currentStep: step,
        status: WorkflowStatus.RUNNING,
        validationFailed: true,
        issues: validation.issues,
        iteration: iterations
      });
    }

    // Max iterations exceeded - trigger rollback or pause
    if (iterations >= this.MAX_ITERATIONS && lastValidation && !lastValidation.passed) {
      const rollbackTarget = await this.handleValidationFailure(step, lastValidation, input);

      if (rollbackTarget === null) {
        // Cannot rollback - pause workflow
        return {
          status: WorkflowStatus.PAUSED,
          qualityScore: 0,
          iterations
        };
      }

      // Rollback to target step
      return {
        status: WorkflowStatus.ROLLBACK,
        qualityScore: 0,
        iterations,
        rollback: true,
        rollbackTarget
      };
    }

    return {
      status: WorkflowStatus.FAILED,
      qualityScore: 0,
      iterations
    };
  }

  /**
   * Write output files after step completion
   *
   * @param step - Workflow step
   * @param output - Step output data
   * @param input - Input data
   */
  private async writeOutputFiles(step: WorkflowStep, output: any, input: Record<string, unknown>): Promise<void> {
    const projectId = this.state.projectId;

    try {
      // Ensure project directory exists
      const project = await this.getProjectData(projectId);
      const directoryExists = await this.fileManager.projectDirectoryExists(projectId);
      if (!directoryExists) {
        await this.fileManager.createProjectDirectory(project);
      }

      // Write files based on step type
      switch (step) {
        case WorkflowStep.OUTLINE_GENERATION:
          if (output.outline) {
            await this.fileManager.writeOutline(projectId, output.outline);
          }
          break;

        case WorkflowStep.CHARACTER_DESIGN:
          if (output.characters) {
            await this.fileManager.writeCharacters(projectId, output.characters);
          }
          break;

        case WorkflowStep.CHAPTER_TEXT_GENERATION:
          if (output.volumeNum && output.chapterNum && output.chapter && output.chapterText) {
            await this.fileManager.writeChapter(
              projectId,
              output.volumeNum,
              output.chapterNum,
              output.chapter,
              output.chapterText
            );
          }
          break;

        case WorkflowStep.FINAL_APPROVAL:
          // Export full novel on final approval
          await this.fileManager.exportFullNovel(projectId);
          break;
      }
    } catch (error) {
      console.error(`[WorkflowEngine] Error writing output files for step ${step}:`, error);
      // Don't fail workflow on file writing errors - files are supplementary
    }
  }

  /**
   * Get project data from database
   *
   * @param projectId - Project ID
   * @returns Project data
   */
  private async getProjectData(projectId: number): Promise<any> {
    const row = this.db.prepare('SELECT * FROM novel_projects WHERE id = ?').get(projectId) as any;
    if (!row) {
      throw new Error(`Project ${projectId} not found`);
    }
    return {
      id: row.id,
      name: row.name,
      genre: row.genre,
      targetWordCountMin: row.target_word_count_min,
      targetWordCountMax: row.target_word_count_max,
      targetWordCountOptimal: row.target_word_count_optimal,
      actualWordCount: row.actual_word_count,
      status: row.status,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      userInput: row.user_input,
      outputDirectory: row.output_directory || './novels'
    };
  }

  /**
   * Handle validation failure by triggering rollback or pausing
   *
   * @param step - The current workflow step that failed validation
   * @param validation - The validation result
   * @param input - Input data
   * @returns Target rollback step, or null if rollback is not possible
   */
  async handleValidationFailure(
    step: WorkflowStep,
    validation: ValidationResult,
    input: Record<string, unknown>
  ): Promise<WorkflowStep | null> {
    // Ensure projectId is set in state
    const projectId = input.projectId as number;
    if (this.state.projectId !== projectId) {
      this.state.projectId = projectId;
    }

    // Determine rollback reason from validation issues
    const reason = this.determineRollbackReason(validation.issues);

    // Check if rollback is possible
    const iterationCountMap = new Map<WorkflowStep, number>();
    Object.entries(this.state.iterationCount).forEach(([key, value]) => {
      iterationCountMap.set(Number(key) as WorkflowStep, value);
    });

    if (!this.rollbackEngine.canRollback(step, iterationCountMap)) {
      // Cannot rollback - max iterations exceeded
      this.state.status = WorkflowStatus.PAUSED;

      // Broadcast pause notification
      this.broadcastStatus({
        projectId: this.state.projectId,
        currentStep: step,
        status: WorkflowStatus.PAUSED,
        reason: 'Max rollback iterations exceeded',
        validationIssues: validation.issues
      });

      return null;
    }

    // Determine rollback target
    const rollbackTarget = this.rollbackEngine.decideRollbackTarget(step, reason);

    // Record rollback
    const rollbackRecord = this.rollbackEngine.recordRollback(
      this.state.projectId,
      step,
      rollbackTarget,
      reason
    );

    // Save rollback to database
    this.recordRollback(rollbackRecord);
    this.state.rollbackHistory.push(rollbackRecord);

    // Reset iteration count for rollback target
    this.state.iterationCount[rollbackTarget] = 0;

    // Broadcast rollback
    this.broadcastStatus({
      projectId: this.state.projectId,
      currentStep: step,
      status: WorkflowStatus.ROLLBACK,
      rollbackTarget,
      reason,
      rollbackCount: this.state.rollbackHistory.length
    });

    return rollbackTarget;
  }

  /**
   * Determine rollback reason from validation issues
   *
   * @param issues - List of validation issues
   * @returns Rollback reason string
   */
  private determineRollbackReason(issues: string[]): string {
    // Map validation issues to rollback reasons
    const issueToReasonMap: Record<string, string> = {
      'style': 'style_problem',
      'chapter logic': 'chapter_logic_problem',
      'volume logic': 'volume_logic_problem',
      'character': 'character_problem',
      'outline': 'outline_problem',
      'plot': 'plot_problem'
    };

    for (const issue of issues) {
      for (const [keyword, reason] of Object.entries(issueToReasonMap)) {
        if (issue.toLowerCase().includes(keyword)) {
          return reason;
        }
      }
    }

    // Default rollback reason
    return 'outline_problem';
  }

  /**
   * Record step execution to database
   *
   * @param projectId - Project ID
   * @param stepRecord - Step execution record
   */
  recordStep(projectId: number, stepRecord: StepRecord): void {
    const stmt = this.db.prepare(
      `INSERT INTO workflow_steps
       (project_id, step_number, step_name, status, agent_type, iteration_count, quality_score, output_data, started_at, completed_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    const result = stmt.run(
      projectId,
      stepRecord.step,
      this.getStepName(stepRecord.step),
      stepRecord.status,
      stepRecord.agentType,
      this.state.iterationCount[stepRecord.step] || 0,
      stepRecord.qualityScore || null,
      null, // Output data would be stored separately
      stepRecord.startedAt,
      stepRecord.completedAt || null,
      Date.now()
    );

    // Set stepId from database
    stepRecord.stepId = result.lastInsertRowid as number;
  }

  /**
   * Record validation result to database
   *
   * @param stepId - Step ID from workflow_steps table
   * @param validation - Validation result
   */
  private recordValidationResult(stepId: number, validation: ValidationResult): void {
    const stmt = this.db.prepare(
      `INSERT INTO validation_results
       (step_id, passed, issues, quality_score, validated_at)
       VALUES (?, ?, ?, ?, ?)`
    );
    stmt.run(
      stepId,
      validation.passed ? 1 : 0,
      JSON.stringify(validation.issues),
      validation.qualityScore,
      Date.now()
    );
  }

  /**
   * Record rollback operation to database
   *
   * @param rollbackRecord - Rollback record
   */
  private recordRollback(rollbackRecord: RollbackRecord): void {
    const stmt = this.db.prepare(
      `INSERT INTO rollback_history
       (project_id, from_step, to_step, reason, rollback_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    );
    stmt.run(
      rollbackRecord.projectId,
      rollbackRecord.fromStep,
      rollbackRecord.toStep,
      rollbackRecord.reason,
      rollbackRecord.rollbackAt,
      Date.now()
    );
  }

  /**
   * Broadcast workflow status via WebSocket
   *
   * @param status - Status object to broadcast
   */
  broadcastStatus(status: Record<string, unknown>): void {
    const room = `project:${status.projectId}`;
    this.io.to(room).emit('workflow:status', status);
  }

  /**
   * Get current workflow state
   *
   * @returns Current WorkflowState
   */
  getState(): WorkflowState {
    return this.state;
  }

  /**
   * Initialize project in database
   *
   * @param input - Novel creation input
   */
  private initializeProject(input: CreateNovelInput): void {
    this.createProject(input.projectId, input);
  }

  /**
   * Check if project exists in database
   *
   * @param projectId - Project ID
   * @returns True if project exists
   */
  private projectExists(projectId: number): boolean {
    const existing = this.db.query('SELECT id FROM novel_projects WHERE id = ?').get(projectId);
    return existing !== null;
  }

  /**
   * Create project in database
   *
   * @param projectId - Project ID
   * @param input - Input data
   */
  private createProject(projectId: number, input: Record<string, unknown>): void {
    const stmt = this.db.prepare(
      `INSERT OR IGNORE INTO novel_projects
       (id, name, genre, target_word_count_min, target_word_count_max, target_word_count_optimal, user_input, output_directory, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    const name = (input.name as string) || `Novel ${projectId}`;
    const genre = (input.genre as string) || 'fantasy';
    const targetWordCount = (input.targetWordCount as number) || 200000;
    const userInput = (input.userInput as string) || 'A fantasy novel';
    const outputDirectory = (input.outputDirectory as string) || './novels';
    stmt.run(
      projectId,
      name,
      genre,
      targetWordCount - 10000,
      targetWordCount + 10000,
      targetWordCount,
      userInput,
      outputDirectory,
      Date.now(),
      Date.now()
    );
  }

  /**
   * Update project status in database
   *
   * @param projectId - Project ID
   * @param status - New status
   */
  private updateProjectStatus(projectId: number, status: string): void {
    const stmt = this.db.prepare(
      'UPDATE novel_projects SET status = ?, updated_at = ? WHERE id = ?'
    );
    stmt.run(status, Date.now(), projectId);
  }

  /**
   * Get human-readable step name
   *
   * @param step - Workflow step enum
   * @returns Step name string
   */
  private getStepName(step: WorkflowStep): string {
    const stepNames: Record<WorkflowStep, string> = {
      [WorkflowStep.OUTLINE_GENERATION]: 'Outline Generation',
      [WorkflowStep.CHARACTER_DESIGN]: 'Character Design',
      [WorkflowStep.VOLUME_PLANNING]: 'Volume Planning',
      [WorkflowStep.VOLUME_CONTENT_GENERATION]: 'Volume Content Generation',
      [WorkflowStep.CHAPTER_PLANNING]: 'Chapter Planning',
      [WorkflowStep.CHAPTER_CONTENT_GENERATION]: 'Chapter Content Generation',
      [WorkflowStep.CHAPTER_TEXT_GENERATION]: 'Chapter Text Generation',
      [WorkflowStep.PLOT_OPTIMIZATION]: 'Plot Optimization',
      [WorkflowStep.STYLE_UNIFICATION]: 'Style Unification',
      [WorkflowStep.CHARACTER_CONSISTENCY]: 'Character Consistency',
      [WorkflowStep.POLISH]: 'Polish',
      [WorkflowStep.READER_ASSESSMENT]: 'Reader Assessment',
      [WorkflowStep.FINAL_APPROVAL]: 'Final Approval'
    };
    return stepNames[step] || 'Unknown Step';
  }

  /**
   * Calculate progress percentage based on current step
   *
   * @param step - Current workflow step
   * @returns Progress percentage (0-100)
   */
  private calculateProgress(step: WorkflowStep): number {
    const stepIndex = this.WORKFLOW_SEQUENCE.indexOf(step);
    return Math.round((stepIndex / this.WORKFLOW_SEQUENCE.length) * 100);
  }

  /**
   * Prepare input data for a specific step
   *
   * @param step - Workflow step
   * @param baseInput - Base input from workflow start
   * @returns Step-specific input
   */
  private prepareStepInput(step: WorkflowStep, baseInput: CreateNovelInput): Record<string, unknown> {
    // Prepare input based on step requirements
    const input: Record<string, unknown> = {
      projectId: baseInput.projectId,
      userInput: baseInput.userInput,
      genre: baseInput.genre,
      targetWordCount: baseInput.targetWordCount,
      chapterCount: baseInput.chapterCount,
      plannedVolumes: 4 // Default to 4 volumes
    };

    // Add step-specific context from previous step outputs
    // This would be populated from database or state in real implementation
    if (this.state.stepHistory.length > 0) {
      const lastStep = this.state.stepHistory[this.state.stepHistory.length - 1];
      input.previousOutput = lastStep; // Would contain actual output data
    }

    return input;
  }
}