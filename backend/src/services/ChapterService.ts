import { Database } from 'bun:sqlite'

/**
 * ChapterService handles business logic for chapters and volumes.
 * Routes delegate data retrieval to this service.
 */
export class ChapterService {
  private db: Database

  constructor(db: Database) {
    this.db = db
  }

  /**
   * Get all chapters for a project, ordered by volume and chapter number.
   * Returns an empty array if no chapters exist.
   */
  getChaptersByProject(projectId: number): ChapterDto[] {
    const rows = this.db.prepare(`
      SELECT
        c.id,
        c.volume_id,
        c.chapter_number,
        c.name,
        c.summary,
        c.opening_style,
        c.key_events_json,
        c.state_summary,
        c.state_key_events_json,
        c.target_word_count_min,
        c.target_word_count_max,
        c.actual_word_count,
        c.phase,
        c.status,
        v.volume_number
      FROM chapters c
      JOIN volumes v ON c.volume_id = v.id
      WHERE v.project_id = ?
      ORDER BY v.volume_number, c.chapter_number
    `).all(projectId) as any[]

    return rows.map((c) => ({
      id: c.id,
      volumeId: c.volume_id,
      volumeNumber: c.volume_number,
      chapterNumber: c.chapter_number,
      name: c.name,
      summary: c.summary,
      openingStyle: c.opening_style,
      keyEvents: parseChapterKeyEvents(c.key_events_json),
      stateSummary: c.state_summary,
      stateKeyEvents: parseChapterKeyEvents(c.state_key_events_json),
      targetWordCountMin: c.target_word_count_min,
      targetWordCountMax: c.target_word_count_max,
      actualWordCount: c.actual_word_count,
      phase: c.phase,
      status: c.status,
    }))
  }
}

// --- DTOs ---

export interface ChapterDto {
  id: number
  volumeId: number
  volumeNumber: number
  chapterNumber: number
  name: string
  summary: string
  openingStyle: string
  keyEvents: string[]
  stateSummary: string
  stateKeyEvents: string[]
  targetWordCountMin: number
  targetWordCountMax: number
  actualWordCount: number
  phase: string
  status: string
}

// --- Utilities ---

function parseChapterKeyEvents(raw: unknown): string[] {
  if (typeof raw !== 'string' || raw.trim().length === 0) {
    return []
  }

  try {
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) {
      return []
    }

    return parsed
      .map((item) => String(item ?? '').trim())
      .filter((item) => item.length > 0)
  } catch {
    return []
  }
}
