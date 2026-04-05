import { Router, Request, Response } from 'express';
import { Database } from 'bun:sqlite';

export function createCharactersRouter(db: Database): Router {
  const router = Router();

  /**
   * GET /api/characters/:projectId - Query characters
   *
   * Returns all characters for a specific project.
   *
   * Response: Array of:
   * - id: number
   * - project_id: number
   * - character_type: string
   * - name: string
   * - profile: string
   * - relationships: string | null
   * - growth_trajectory: string | null
   * - quality_score: number | null
   * - generation_timestamp: number | null
   */
  router.get('/:projectId', (req: Request, res: Response) => {
    try {
      const projectId = parseInt(req.params.projectId);

      if (isNaN(projectId) || projectId <= 0) {
        return res.status(400).json({ error: 'Invalid project ID' });
      }

      const characters = db.prepare(`
        SELECT
          id,
          project_id,
          character_type,
          name,
          profile,
          relationships,
          growth_trajectory,
          quality_score,
          generation_timestamp
        FROM characters
        WHERE project_id = ?
        ORDER BY id ASC
      `).all(projectId) as any[];

      if (!characters || characters.length === 0) {
        return res.status(404).json({ error: 'No characters found for this project' });
      }

      res.json(characters);
    } catch (error) {
      console.error('Error fetching characters:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  return router;
}