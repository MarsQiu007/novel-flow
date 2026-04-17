import { Database } from 'bun:sqlite'

/**
 * OutlineService handles business logic for outlines and characters.
 * Routes delegate data retrieval to this service.
 */
export class OutlineService {
  private db: Database

  constructor(db: Database) {
    this.db = db
  }

  /**
   * Get the outline for a project.
   * Returns null if not found.
   */
  getOutlineByProject(projectId: number): OutlineDto | null {
    const row = this.db.prepare('SELECT * FROM outlines WHERE project_id = ?').get(projectId) as any
    if (!row) return null

    return {
      id: row.id,
      projectId: row.project_id,
      mainPlot: row.main_plot,
      worldSetting: row.world_setting,
      agentType: row.agent_type,
      volumeCount: row.volume_count,
      totalChapters: row.total_chapters,
      wordCount: row.word_count,
      qualityScore: row.quality_score,
      generationTimestamp: row.generation_timestamp,
    }
  }

  /**
   * Get all characters for a project.
   * Returns an empty array if no characters exist.
   */
  getCharactersByProject(projectId: number): CharacterDto[] {
    const rows = this.db.prepare('SELECT * FROM characters WHERE project_id = ?').all(projectId) as any[]

    return rows.map((c) => ({
      id: c.id,
      projectId: c.project_id,
      characterType: c.character_type,
      name: c.name,
      profile: c.profile,
      relationships: c.relationships,
      growthTrajectory: c.growth_trajectory,
      qualityScore: c.quality_score,
      generationTimestamp: c.generation_timestamp,
    }))
  }
}

// --- DTOs ---

export interface OutlineDto {
  id: number
  projectId: number
  mainPlot: string
  worldSetting: string
  agentType: string
  volumeCount: number
  totalChapters: number
  wordCount: number
  qualityScore: number
  generationTimestamp: number
}

export interface CharacterDto {
  id: number
  projectId: number
  characterType: string
  name: string
  profile: string
  relationships: string | null
  growthTrajectory: string | null
  qualityScore: number
  generationTimestamp: number
}
