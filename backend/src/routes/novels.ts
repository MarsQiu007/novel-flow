import { Router, Request, Response } from 'express'
import { Database } from 'bun:sqlite'
import { Server } from 'socket.io'
import { WorkflowOrchestrator } from '../workflow/WorkflowOrchestrator.js'
import { NovelService, ValidationError, ConflictError, RuntimeError } from '../services/NovelService.js'

export function createNovelsRouter(db: Database, io: Server): Router {
  const router = Router()
  const novelService = new NovelService(db)
  const orchestrator = new WorkflowOrchestrator(db, io)

  /**
   * POST /api/novels/create - Start novel creation workflow
   *
   * Accepts CreateNovelInput and initializes WorkflowOrchestrator to execute the full workflow.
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
      const result = novelService.startNovelCreation(req.body, {
        onStartWorkflow: (input) => {
          orchestrator.start(input)
        }
      })

      res.status(202).json({
        projectId: result.projectId,
        status: 'running',
        message: 'Novel creation workflow started successfully. Monitor progress via WebSocket.'
      })
    } catch (error) {
      if (error instanceof ValidationError) {
        return res.status(400).json({ error: error.message })
      }
      if (error instanceof ConflictError) {
        return res.status(409).json({ error: error.message })
      }
      if (error instanceof RuntimeError) {
        return res.status(500).json({ error: error.message })
      }
      console.error('Error starting novel creation workflow:', error)
      res.status(500).json({ error: error instanceof Error ? error.message : 'Internal server error' })
    }
  })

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
      const projectId = parseInt(req.params.id)
      const status = novelService.getWorkflowStatus(projectId)
      res.json(status)
    } catch (error) {
      if (error instanceof ValidationError) {
        return res.status(400).json({ error: error.message })
      }
      if (error instanceof Error && error.name === 'NotFoundError') {
        return res.status(404).json({ error: error.message })
      }
      console.error('Error fetching workflow status:', error)
      res.status(500).json({ error: 'Internal server error' })
    }
  })

  return router
}
