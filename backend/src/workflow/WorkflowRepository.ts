import { Database } from 'bun:sqlite';
import type { Project } from '../models/Project.js';
import { RollbackRecord, StepRecord, ValidationResult, WorkflowStep } from './types.js';
import { CONFIGURABLE_AGENT_TYPES, normalizeAgentModelConfig } from './agentModelConfig.js';
import { resolveChapterWordCountRange } from './chapterWordCount.js';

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
       (id, name, genre, target_word_count_min, target_word_count_max, target_word_count_optimal, chapter_word_count_min, chapter_word_count_max, user_input, output_directory, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    const name = (input.name as string) || `Novel ${projectId}`;
    const genre = (input.genre as string) || 'fantasy';
    const targetWordCount = (input.targetWordCount as number) || 200000;
    const chapterWordCountRange = resolveChapterWordCountRange(input);
    const userInput = (input.userInput as string) || 'A fantasy novel';
    const outputDirectory = (input.outputDirectory as string) || './novels';
    stmt.run(
      projectId,
      name,
      genre,
      targetWordCount - 10000,
      targetWordCount + 10000,
      targetWordCount,
      chapterWordCountRange.min,
      chapterWordCountRange.max,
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

  validateWorkflowModelConfig(): { valid: boolean; reason?: string } {
    const modelsRow = this.db.prepare('SELECT value FROM settings WHERE key = ?').get('models') as any;

    if (!modelsRow || !modelsRow.value) {
      return { valid: false, reason: '未配置模型映射，请先在设置页面配置模型' };
    }

    let modelsConfig: any;
    try {
      modelsConfig = normalizeAgentModelConfig(JSON.parse(modelsRow.value));
    } catch {
      return { valid: false, reason: '模型配置格式错误，请重新保存模型设置' };
    }

    const requiredFields = CONFIGURABLE_AGENT_TYPES;
    const missingFields = requiredFields.filter((field) => !modelsConfig[field]?.modelName);
    if (missingFields.length > 0) {
      return {
        valid: false,
        reason: `缺少模型配置字段：${missingFields.join('、')}`
      };
    }

    const modelRows = this.db.prepare(
      'SELECT model_name FROM available_models WHERE status = ?'
    ).all('available') as Array<{ model_name: string }>;

    const availableModelSet = new Set(modelRows.map((row) => row.model_name));
    const configuredModels = requiredFields.map((field) => modelsConfig[field].modelName);
    const missingModels = configuredModels.filter((modelName: string) => !availableModelSet.has(modelName));

    if (missingModels.length > 0) {
      return {
        valid: false,
        reason: `以下模型未在可用模型中启用：${missingModels.join('、')}`
      };
    }

    return { valid: true };
  }

  getLatestWorkflowStatus(projectId: number): {
    status: string;
    step: number;
    progress: number;
    reason?: string;
    updatedAt?: number;
  } | null {
    const latestStep = this.db.prepare(
      `SELECT
         step_number,
         status,
         completed_at,
         started_at,
         created_at
       FROM workflow_steps
       WHERE project_id = ?
       ORDER BY created_at DESC
       LIMIT 1`
    ).get(projectId) as any;

    if (!latestStep) {
      return null;
    }

    const totalSteps = 13;
    const step = Number(latestStep.step_number || 0);
    const progress = Math.min(100, Math.round((step / totalSteps) * 100));

    const latestValidation = this.db.prepare(
      `SELECT issues
       FROM validation_results vr
       JOIN workflow_steps ws ON vr.step_id = ws.id
       WHERE ws.project_id = ?
       ORDER BY vr.validated_at DESC
       LIMIT 1`
    ).get(projectId) as any;

    let reason: string | undefined;
    if (latestValidation?.issues) {
      try {
        const issues = JSON.parse(latestValidation.issues);
        if (Array.isArray(issues) && issues.length > 0) {
          reason = issues.join('；');
        }
      } catch {
        reason = undefined;
      }
    }

    return {
      status: latestStep.status,
      step,
      progress,
      reason,
      updatedAt: latestStep.completed_at || latestStep.started_at || latestStep.created_at
    };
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
      chapterWordCountMin: row.chapter_word_count_min,
      chapterWordCountMax: row.chapter_word_count_max,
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
