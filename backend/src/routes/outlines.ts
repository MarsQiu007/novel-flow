import { Router, Request, Response } from 'express';
import { Database } from 'bun:sqlite';

export function createOutlinesRouter(db: Database): Router {
  const router = Router();

  /**
   * GET /api/outlines/:projectId - Query outline
   *
   * Returns the outline for a specific project.
   *
   * Response:
   * - id: number
   * - project_id: number
   * - main_plot: string
   * - world_setting: string
   * - agent_type: string
   * - volume_count: number
   * - total_chapters: number
   * - word_count: number
   * - quality_score: number | null
   * - generation_timestamp: number | null
   */
  router.get('/:projectId', (req: Request, res: Response) => {
    try {
      const projectId = parseInt(req.params.projectId);

      if (isNaN(projectId) || projectId <= 0) {
        return res.status(400).json({ error: 'Invalid project ID' });
      }

      const outline = db.prepare(`
        SELECT
          id,
          project_id,
          main_plot,
          world_setting,
          agent_type,
          volume_count,
          total_chapters,
          word_count,
          quality_score,
          generation_timestamp
        FROM outlines
        WHERE project_id = ?
      `).get(projectId) as any;

      if (!outline) {
        return res.status(404).json({ error: 'Outline not found' });
      }

      res.json(outline);
    } catch (error) {
      console.error('Error fetching outline:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  return router;
}