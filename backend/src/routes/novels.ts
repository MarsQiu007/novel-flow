import { Router, Request, Response } from 'express';
import { Database } from 'bun:sqlite';
import { Server } from 'socket.io';
import { WorkflowEngine } from '../workflow/WorkflowEngine.js';
import { WorkflowRepository } from '../workflow/WorkflowRepository.js';
import { validateAgentRuntime } from '../workflow/StepExecutor.js';
import { CreateNovelInput } from '../models/Workflow.js';
import { WorkflowStep, WorkflowStatus } from '../workflow/types.js';

export function createNovelsRouter(db: Database, io: Server): Router {
  const router = Router();
  const workflowRepository = new WorkflowRepository(db);

  /**
   * POST /api/novels/create - Start novel creation workflow
   *
   * Accepts CreateNovelInput and initializes WorkflowEngine to execute the full workflow.
   * The workflow runs asynchronously and broadcasts status updates via WebSocket.
   *
   * Request body:
   * - projectId: number (required)
   * - userInput: string (required)
   * - genre: string (required)
   * - targetWordCount: number (required)
   * - chapterCount: number (required)
   *
   * Response:
   * - projectId: number
   * - status: 'running'
   * - message: string
   */
  router.post('/create', async (req: Request, res: Response) => {
    try {
      const input = req.body as CreateNovelInput;

      // Validate required fields
      if (!input.projectId || !input.userInput || !input.genre || !input.targetWordCount || !input.chapterCount) {
        return res.status(400).json({
          error: 'Missing required fields: projectId, userInput, genre, targetWordCount, chapterCount'
        });
      }

      // Validate numeric fields
      if (typeof input.projectId !== 'number' || input.projectId <= 0) {
        return res.status(400).json({ error: 'projectId must be a positive number' });
      }
      if (typeof input.targetWordCount !== 'number' || input.targetWordCount <= 0) {
        return res.status(400).json({ error: 'targetWordCount must be a positive number' });
      }
      if (typeof input.chapterCount !== 'number' || input.chapterCount <= 0) {
        return res.status(400).json({ error: 'chapterCount must be a positive number' });
      }

      const workflowValidation = workflowRepository.validateWorkflowModelConfig();
      if (!workflowValidation.valid) {
        return res.status(400).json({
          error: workflowValidation.reason || '工作流模型配置无效，请先完成模型设置'
        });
      }

      const runtimeValidation = validateAgentRuntime();
      if (!runtimeValidation.valid) {
        return res.status(500).json({
          error: runtimeValidation.reason || 'Agent 运行环境不可用，请检查服务端配置'
        });
      }

      // Initialize WorkflowEngine
      const engine = new WorkflowEngine(db, io);

      // Execute workflow asynchronously (non-blocking)
      engine.executeWorkflow(input).then(result => {
        console.log(`Workflow completed for project ${input.projectId}:`, result);
      }).catch(error => {
        console.error(`Workflow failed for project ${input.projectId}:`, error);
      });

      // Return immediate response
      res.status(202).json({
        projectId: input.projectId,
        status: 'running',
        message: 'Novel creation workflow started successfully. Monitor progress via WebSocket.'
      });
    } catch (error) {
      console.error('Error starting novel creation workflow:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  /**
   * GET /api/novels/:id/status - Get workflow status
   *
   * Queries workflow_steps table to return current progress and completed steps.
   *
   * Response:
   * - projectId: number
   * - currentStep: string (step name)
   * - currentStepNumber: number
   * - status: WorkflowStatus
   * - completedSteps: array of completed step names
   * - progress: number (percentage)
   * - lastQualityScore: number | null
   * - lastUpdated: number (timestamp)
   */
  router.get('/:id/status', (req: Request, res: Response) => {
    try {
      const projectId = parseInt(req.params.id);

      if (isNaN(projectId) || projectId <= 0) {
        return res.status(400).json({ error: 'Invalid project ID' });
      }

      // Check if project exists
      const project = db.prepare('SELECT id, status FROM novel_projects WHERE id = ?').get(projectId) as any;
      if (!project) {
        return res.status(404).json({ error: 'Project not found' });
      }

      // Query workflow steps for this project
      const steps = db.prepare(`
        SELECT
          step_number,
          step_name,
          status,
          quality_score,
          started_at,
          completed_at,
          iteration_count
        FROM workflow_steps
        WHERE project_id = ?
        ORDER BY step_number ASC
      `).all(projectId) as any[];

      // Get rollback history
      const rollbackHistory = db.prepare(`
        SELECT
          from_step,
          to_step,
          reason,
          rollback_timestamp as rollback_at
        FROM rollback_history
        WHERE project_id = ?
        ORDER BY rollback_timestamp DESC
        LIMIT 5
      `).all(projectId) as any[];

      // Calculate progress
      const totalSteps = 13; // Total workflow steps
      const completedSteps = steps.filter(s => s.status === 'completed');
      const runningStep = steps.find(s => s.status === 'running');
      const pausedStep = steps.find(s => s.status === 'paused');

      // Determine current step and status
      let currentStep: WorkflowStep;
      let currentStatus: WorkflowStatus;

      if (pausedStep) {
        currentStep = pausedStep.step_number as WorkflowStep;
        currentStatus = WorkflowStatus.PAUSED;
      } else if (runningStep) {
        currentStep = runningStep.step_number as WorkflowStep;
        currentStatus = WorkflowStatus.RUNNING;
      } else if (completedSteps.length === totalSteps) {
        currentStep = WorkflowStep.FINAL_APPROVAL;
        currentStatus = WorkflowStatus.COMPLETED;
      } else {
        // If no steps yet, starting at first step
        currentStep = WorkflowStep.OUTLINE_GENERATION;
        currentStatus = project.status === 'completed' ? WorkflowStatus.COMPLETED : WorkflowStatus.PENDING;
      }

      // Calculate progress percentage
      const progress = Math.round((completedSteps.length / totalSteps) * 100);

      // Get last quality score from most recent completed step
      const lastQualityScore = completedSteps.length > 0
        ? completedSteps[completedSteps.length - 1].quality_score
        : null;

      // Get last updated timestamp
      const lastUpdated = steps.length > 0
        ? Math.max(...steps.map(s => s.completed_at || s.started_at || 0))
        : null;

      res.json({
        projectId,
        currentStep: getStepName(currentStep),
        currentStepNumber: currentStep,
        status: currentStatus,
        completedSteps: completedSteps.map(s => s.step_name),
        progress,
        totalIterations: steps.reduce((sum, s) => sum + (s.iteration_count || 0), 0),
        rollbackCount: rollbackHistory.length,
        lastQualityScore,
        lastUpdated,
        rollbackHistory: rollbackHistory.map(r => ({
          fromStep: getStepName(r.from_step as WorkflowStep),
          toStep: getStepName(r.to_step as WorkflowStep),
          reason: r.reason,
          rollbackAt: r.rollback_at
        }))
      });
    } catch (error) {
      console.error('Error fetching workflow status:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  return router;
}

/**
 * Get human-readable step name from WorkflowStep enum
 *
 * @param step - WorkflowStep enum value
 * @returns Step name string
 */
function getStepName(step: WorkflowStep): string {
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
