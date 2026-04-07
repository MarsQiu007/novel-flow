import { Router, Request, Response } from 'express';
import { Database } from 'bun:sqlite';
import { Server } from 'socket.io';
import { StepExecutor } from '../workflow/StepExecutor.js';
import { WorkflowStep } from '../workflow/types.js';

export function createAgentTestRouter(db: Database, io?: Server): Router {
  const router = Router();

  /**
   * POST /api/agent-test/execute
   * Test a single agent execution without full workflow
   *
   * Body:
   * - agentType: string (e.g., "OutlineAgent")
   * - input: object (test input data)
   */
  router.post('/execute', async (req: Request, res: Response) => {
    try {
      const { agentType, input } = req.body;

      if (!agentType || !input) {
        return res.status(400).json({
          error: 'Missing required fields: agentType, input'
        });
      }

      // Map agentType to WorkflowStep
      const agentToStep: Record<string, WorkflowStep> = {
        'OutlineAgent': WorkflowStep.OUTLINE_GENERATION,
        'CharacterAgent': WorkflowStep.CHARACTER_DESIGN,
        'VolumeOutlineAgent': WorkflowStep.VOLUME_PLANNING,
        'ChapterOutlineAgent': WorkflowStep.CHAPTER_PLANNING,
        'ContentGenerationAgent': WorkflowStep.CHAPTER_CONTENT_GENERATION,
        'PlotOptimizationAgent': WorkflowStep.PLOT_OPTIMIZATION,
        'StyleConsistencyAgent': WorkflowStep.STYLE_UNIFICATION,
        'CharacterConsistencyAgent': WorkflowStep.CHARACTER_CONSISTENCY,
        'PolishAgent': WorkflowStep.POLISH,
        'ReaderAgent': WorkflowStep.READER_ASSESSMENT
      };

      const step = agentToStep[agentType];
      if (!step) {
        return res.status(400).json({
          error: `Unknown agent type: ${agentType}`
        });
      }

      // Broadcast test start via WebSocket
      const testId = `test-${Date.now()}`;
      if (io) {
        io.emit('agent:test-start', {
          testId,
          agentType,
          step: step,
          inputPreview: JSON.stringify(input).slice(0, 200) + '...'
        });
      }

      console.log(`[AgentTest] Starting test for ${agentType} (step ${step})`);
      console.log(`[AgentTest] Input:`, input);

      // Create executor and run agent
      const executor = new StepExecutor(db);
      const startTime = Date.now();

      try {
        const result = await executor.executeAgent(step, input);
        const duration = Date.now() - startTime;

        console.log(`[AgentTest] Result for ${agentType}:`, result);
        console.log(`[AgentTest] Duration: ${duration}ms`);

        // Broadcast test result
        if (io) {
          io.emit('agent:test-result', {
            testId,
            agentType,
            success: result.success,
            duration,
            qualityScore: result.qualityScore,
            tokenUsage: result.tokenUsage,
            error: result.error,
            outputPreview: result.success
              ? JSON.stringify(result.output).slice(0, 500) + '...'
              : null
          });
        }

        res.json({
          testId,
          agentType,
          success: result.success,
          duration,
          result,
          logs: {
            startTime,
            endTime: Date.now()
          }
        });
      } catch (error) {
        const duration = Date.now() - startTime;
        console.error(`[AgentTest] Execution error for ${agentType}:`, error);

        if (io) {
          io.emit('agent:test-error', {
            testId,
            agentType,
            error: error instanceof Error ? error.message : String(error),
            duration
          });
        }

        res.status(500).json({
          testId,
          agentType,
          error: error instanceof Error ? error.message : String(error),
          duration
        });
      }
    } catch (error) {
      console.error('[AgentTest] Route error:', error);
      res.status(500).json({
        error: 'Internal server error',
        details: error instanceof Error ? error.message : String(error)
      });
    }
  });

  /**
   * GET /api/agent-test/status
   * Get agent test system status
   */
  router.get('/status', (req: Request, res: Response) => {
    const cacheStats = StepExecutor.getCacheStats();

    res.json({
      cache: cacheStats,
      pythonAvailable: true, // Could check this dynamically
      agents: [
        'OutlineAgent',
        'CharacterAgent',
        'VolumeOutlineAgent',
        'ChapterOutlineAgent',
        'ContentGenerationAgent',
        'PlotOptimizationAgent',
        'StyleConsistencyAgent',
        'CharacterConsistencyAgent',
        'PolishAgent',
        'ReaderAgent'
      ]
    });
  });

  /**
   * POST /api/agent-test/clear-cache
   * Clear the agent execution cache
   */
  router.post('/clear-cache', (req: Request, res: Response) => {
    StepExecutor.clearCache();
    res.json({ success: true, message: 'Cache cleared' });
  });

  return router;
}