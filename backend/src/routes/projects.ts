import { Router, Request, Response } from 'express'
import { Database } from 'bun:sqlite'
import { Server } from 'socket.io'
import { WorkflowOrchestrator } from '../workflow/WorkflowOrchestrator.js'
import { WorkflowRepository } from '../workflow/WorkflowRepository.js'
import { validateAgentRuntime } from '../workflow/StepExecutor.js'
import type { RevisionPlan } from '../workflow/revisionPlanner.js'
import type { WorkflowPatch, WorkflowRevisionContext } from '../workflow/runtime.js'
import { ProjectService, ValidationError, RuntimeError } from '../services/ProjectService.js'
import { OutlineService } from '../services/OutlineService.js'
import { ChapterService } from '../services/ChapterService.js'

export function createProjectsRouter(db: Database, io?: Server): Router {
  const router = Router()
  const projectService = new ProjectService(db)
  const outlineService = new OutlineService(db)
  const chapterService = new ChapterService(db)
  const workflowRepository = new WorkflowRepository(db)
  const orchestrator = io ? new WorkflowOrchestrator(db, io) : null

  router.get('/', (_req: Request, res: Response) => {
    try {
      res.json(projectService.getAllProjects())
    } catch (error) {
      console.error('Error fetching projects:', error)
      res.status(500).json({ error: 'Internal server error' })
    }
  })

  router.post('/', (req: Request, res: Response) => {
    try {
      const project = projectService.createProject(req.body, {
        validateEnvironment: () => {
          const workflowValidation = workflowRepository.validateWorkflowModelConfig()
          if (!workflowValidation.valid) {
            throw new ValidationError(workflowValidation.reason || '工作流模型配置无效，请先完成模型设置')
          }
          const runtimeValidation = validateAgentRuntime()
          if (!runtimeValidation.valid) {
            throw new RuntimeError(runtimeValidation.reason || 'Agent 运行环境不可用，请检查服务端配置')
          }
        },
        onStartWorkflow: (params) => {
          if (orchestrator) {
            orchestrator.start(params)
          }
        }
      })

      res.status(201).json(project)
    } catch (error) {
      if (error instanceof ValidationError) {
        return res.status(400).json({ error: error.message })
      }
      if (error instanceof RuntimeError) {
        return res.status(500).json({ error: error.message })
      }
      console.error('Error creating project:', error)
      res.status(500).json({ error: 'Internal server error' })
    }
  })

  router.get('/:id', (req: Request, res: Response) => {
    try {
      const id = parseInt(req.params.id)
      if (isNaN(id)) {
        return res.status(400).json({ error: 'Invalid project ID' })
      }

      const project = projectService.getProjectById(id)
      if (!project) {
        return res.status(404).json({ error: 'Project not found' })
      }

      res.json(project)
    } catch (error) {
      console.error('Error fetching project:', error)
      res.status(500).json({ error: 'Internal server error' })
    }
  })

  router.delete('/:id', (req: Request, res: Response) => {
    try {
      const id = parseInt(req.params.id)
      if (isNaN(id)) {
        return res.status(400).json({ error: 'Invalid project ID' })
      }

      const deleted = projectService.deleteProject(id)
      if (!deleted) {
        return res.status(404).json({ error: 'Project not found' })
      }

      res.json({ success: true, message: 'Project deleted' })
    } catch (error) {
      console.error('Error deleting project:', error)
      res.status(500).json({ error: 'Internal server error' })
    }
  })

  router.get('/:id/workflow', (req: Request, res: Response) => {
    try {
      const id = parseInt(req.params.id)
      if (isNaN(id)) {
        return res.status(400).json({ error: 'Invalid project ID' })
      }

      const project = projectService.getProjectById(id)
      if (!project) {
        return res.status(404).json({ error: 'Project not found' })
      }

      // The workflow instance is already enriched in the project
      // Return the workflow-related fields
      res.json({
        projectId: project.id,
        workflowStatus: project.workflowStatus,
        workflowStep: project.workflowStep,
        workflowProgress: project.workflowProgress,
        workflowReason: project.workflowReason,
        workflowUpdatedAt: project.workflowUpdatedAt,
      })
    } catch (error) {
      console.error('Error fetching workflow:', error)
      res.status(500).json({ error: 'Internal server error' })
    }
  })

  router.post('/:id/workflow/pause', (req: Request, res: Response) => {
    if (!orchestrator) {
      return res.status(503).json({ error: 'Workflow orchestrator unavailable' })
    }

    const id = parseInt(req.params.id)
    orchestrator.pause(id, req.body?.reason || '用户请求暂停').then((instance) => res.json(instance)).catch((error) => {
      console.error('Error pausing workflow:', error)
      res.status(500).json({ error: error instanceof Error ? error.message : 'Internal server error' })
    })
  })

  router.post('/:id/workflow/resume', (req: Request, res: Response) => {
    if (!orchestrator) {
      return res.status(503).json({ error: 'Workflow orchestrator unavailable' })
    }

    const id = parseInt(req.params.id)
    orchestrator.resume(id).then((instance) => res.json(instance)).catch((error) => {
      console.error('Error resuming workflow:', error)
      res.status(500).json({ error: error instanceof Error ? error.message : 'Internal server error' })
    })
  })

  router.post('/:id/workflow/patch', (req: Request, res: Response) => {
    if (!orchestrator) {
      return res.status(503).json({ error: 'Workflow orchestrator unavailable' })
    }

    const id = parseInt(req.params.id)
    orchestrator.patch(id, req.body).then((instance) => res.json(instance)).catch((error) => {
      console.error('Error applying workflow patch:', error)
      res.status(500).json({ error: error instanceof Error ? error.message : 'Internal server error' })
    })
  })

  router.post('/:id/workflow/apply-revision-plan', (req: Request, res: Response) => {
    if (!orchestrator) {
      return res.status(503).json({ error: 'Workflow orchestrator unavailable' })
    }

    const id = parseInt(req.params.id)
    if (isNaN(id)) {
      return res.status(400).json({ error: 'Invalid project ID' })
    }

    const plan = (req.body?.plan ?? req.body) as RevisionPlan | undefined
    if (!plan || typeof plan !== 'object' || !plan.targetNodeId || !plan.reason) {
      return res.status(400).json({ error: 'Invalid revision plan payload' })
    }

    const project = projectService.getProjectById(id)
    if (!project) {
      return res.status(404).json({ error: 'Project not found' })
    }

    const now = Date.now()
    const revisionContext: WorkflowRevisionContext = {
      summary: plan.summary,
      userRequest: plan.userRequest,
      changeType: plan.changeType,
      targetNodeId: plan.targetNodeId,
      affectedChapterNumbers: plan.impact?.affectedChapterNumbers ?? [],
      affectedCharacterNames: plan.impact?.affectedCharacterNames ?? [],
      startVolumeNumber: plan.startVolumeNumber,
      startChapterNumber: plan.startChapterNumber,
      endChapterNumber: plan.endChapterNumber,
      reason: plan.reason,
      generatedAt: now,
    }

    db.prepare(`
      INSERT INTO human_interventions (
        project_id,
        chapter_id,
        agent_type,
        intervention_type,
        intervention_content,
        intervention_reason,
        intervention_timestamp,
        applied
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      null,
      'RevisionPlannerAgent',
      'revision_plan',
      JSON.stringify(plan),
      plan.reason,
      now,
      1,
    )

    const patchPayload: WorkflowPatch = {
      targetCheckpointId: typeof req.body?.targetCheckpointId === 'number' ? req.body.targetCheckpointId : undefined,
      targetNodeId: plan.targetNodeId,
      patchType: plan.execution?.patchType ?? 'replan_branch',
      payload: {
        revisionContext,
        startVolumeNumber: plan.startVolumeNumber,
        startChapterNumber: plan.startChapterNumber,
        endChapterNumber: plan.endChapterNumber,
      },
      reason: plan.reason,
    }

    orchestrator.patch(id, patchPayload).then((updatedInstance) => {
      res.json({
        success: true,
        revisionPlan: plan,
        instance: updatedInstance,
      })
    }).catch((error) => {
      console.error('Error applying revision plan:', error)
      res.status(500).json({ error: error instanceof Error ? error.message : 'Internal server error' })
    })
  })

  router.get('/:id/outline', (req: Request, res: Response) => {
    try {
      const id = parseInt(req.params.id)
      if (isNaN(id)) {
        return res.status(400).json({ error: 'Invalid project ID' })
      }

      const outline = outlineService.getOutlineByProject(id)
      if (!outline) {
        return res.status(404).json({ error: 'Outline not found' })
      }

      res.json(outline)
    } catch (error) {
      console.error('Error fetching outline:', error)
      res.status(500).json({ error: 'Internal server error' })
    }
  })

  router.get('/:id/characters', (req: Request, res: Response) => {
    try {
      const id = parseInt(req.params.id)
      if (isNaN(id)) {
        return res.status(400).json({ error: 'Invalid project ID' })
      }

      res.json(outlineService.getCharactersByProject(id))
    } catch (error) {
      console.error('Error fetching characters:', error)
      res.status(500).json({ error: 'Internal server error' })
    }
  })

  router.get('/:id/chapters', (req: Request, res: Response) => {
    try {
      const id = parseInt(req.params.id)
      if (isNaN(id)) {
        return res.status(400).json({ error: 'Invalid project ID' })
      }

      res.json(chapterService.getChaptersByProject(id))
    } catch (error) {
      console.error('Error fetching chapters:', error)
      res.status(500).json({ error: 'Internal server error' })
    }
  })

  router.get('/:id/volumes', (req: Request, res: Response) => {
    try {
      const id = parseInt(req.params.id)
      if (isNaN(id)) {
        return res.status(400).json({ error: 'Invalid project ID' })
      }

      res.json(projectService.getVolumes(id))
    } catch (error) {
      console.error('Error fetching volumes:', error)
      res.status(500).json({ error: 'Internal server error' })
    }
  })

  return router
}
