import { Database } from 'bun:sqlite';
import type { Project } from '../models/Project.js';
import { RollbackRecord, StepRecord, ValidationResult, WorkflowStep } from './types.js';

type StepRecordWithIteration = StepRecord & { iterationCount?: number };

export class WorkflowRepository {
  constructor(private readonly db: Database) {}

  recordStep(projectId: number, stepRecord: StepRecordWithIteration): void {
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
      stepRecord.iterationCount || 0,
      stepRecord.qualityScore || null,
      stepRecord.output ? JSON.stringify(stepRecord.output) : null,
      stepRecord.startedAt,
      stepRecord.completedAt || null,
      Date.now()
    );

    stepRecord.stepId = result.lastInsertRowid as number;
  }

  recordValidationResult(stepId: number, validation: ValidationResult): void {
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

  recordRollback(rollbackRecord: RollbackRecord): void {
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

  projectExists(projectId: number): boolean {
    const existing = this.db.query('SELECT id FROM novel_projects WHERE id = ?').get(projectId);
    return existing !== null;
  }

  createProject(projectId: number, input: Record<string, unknown>): void {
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

  updateProjectStatus(projectId: number, status: string): void {
    const stmt = this.db.prepare(
      'UPDATE novel_projects SET status = ?, updated_at = ? WHERE id = ?'
    );
    stmt.run(status, Date.now(), projectId);
  }

  async getProjectData(projectId: number): Promise<Project> {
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
}
