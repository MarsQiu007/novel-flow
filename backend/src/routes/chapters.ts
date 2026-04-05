import { Router, Request, Response } from 'express';
import { Database } from 'bun:sqlite';

export function createChaptersRouter(db: Database): Router {
  const router = Router();

  /**
   * GET /api/chapters/:id - Query chapter content
   *
   * Returns the chapter content and metadata for a specific chapter.
   *
   * Response:
   * - id: number
   * - chapter_id: number
   * - chapter_text: string
   * - word_count: number
   * - agent_type: string
   * - core_event: string | null
   * - hook: string | null
   * - has_dialogue: boolean
   * - iteration_count: number
   * - rollback_count: number
   * - quality_score: number | null
   * - generation_timestamp: number | null
   */
  router.get('/:id', (req: Request, res: Response) => {
    try {
      const chapterId = parseInt(req.params.id);

      if (isNaN(chapterId) || chapterId <= 0) {
        return res.status(400).json({ error: 'Invalid chapter ID' });
      }

      const chapter = db.prepare(`
        SELECT
          id,
          chapter_id,
          chapter_text,
          word_count,
          agent_type,
          core_event,
          hook,
          has_dialogue,
          iteration_count,
          rollback_count,
          quality_score,
          generation_timestamp
        FROM chapter_contents
        WHERE chapter_id = ?
      `).get(chapterId) as any;

      if (!chapter) {
        return res.status(404).json({ error: 'Chapter not found' });
      }

      res.json(chapter);
    } catch (error) {
      console.error('Error fetching chapter:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  return router;
}