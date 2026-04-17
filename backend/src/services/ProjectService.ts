import { Database } from 'bun:sqlite'
import { Project, CreateProjectInput } from '../models/Project.js'
import { WorkflowInstanceRepository } from '../workflow/WorkflowInstanceRepository.js'
import {
  estimateChapterCount,
  isValidChapterWordCountRange,
  resolveChapterWordCountRange,
} from '../workflow/chapterWordCount.js'

/**
 * ProjectService handles all business logic related to novel projects.
 * Routes should delegate to this service for CRUD, enrichment, and workflow queries.
 */
export class ProjectService {
  private db: Database
  private instanceRepository: WorkflowInstanceRepository

  constructor(db: Database) {
    this.db = db
    this.instanceRepository = new WorkflowInstanceRepository(db)
  }

  /**
   * Get all projects, enriched with workflow status.
   */
  getAllProjects(): Project[] {
    const rows = this.db.prepare(`SELECT * FROM novel_projects ORDER BY created_at DESC`).all() as any[]
    return rows.map((row) => this.enrichProject(this.formatProject(row)))
  }

  /**
   * Get a single project by ID, enriched with workflow status.
   * Returns null if not found.
   */
  getProjectById(id: number): Project | null {
    const row = this.db.prepare('SELECT * FROM novel_projects WHERE id = ?').get(id) as any
    if (!row) return null
    return this.enrichProject(this.formatProject(row))
  }

  /**
   * Create a new project. Validates input, calculates word count ranges,
   * and optionally starts the workflow orchestrator.
   *
   * Returns the created project or throws on validation failure.
   */
  createProject(
    input: CreateProjectInput,
    opts?: {
      onStartWorkflow?: (params: StartWorkflowParams) => void
      /** Called after input validation, before DB insert. Use for environment/runtime checks. */
      validateEnvironment?: () => void
    }
  ): Project {
    // Validate required fields
    if (!input.name || !input.genre || !input.targetWordCount || !input.userInput) {
      throw new ValidationError('Missing required fields: name, genre, targetWordCount, userInput')
    }

    if (typeof input.targetWordCount !== 'number' || input.targetWordCount <= 0) {
      throw new ValidationError('targetWordCount must be a positive number')
    }

    if (
      (input.chapterWordCountMin != null || input.chapterWordCountMax != null) &&
      !isValidChapterWordCountRange({
        chapterWordCountMin: input.chapterWordCountMin,
        chapterWordCountMax: input.chapterWordCountMax,
      })
    ) {
      throw new ValidationError(
        'chapterWordCountMin and chapterWordCountMax must be positive integers and min cannot exceed max'
      )
    }

    // Environment validation (after input validation, before DB operations)
    opts?.validateEnvironment?.()

    const wordCountRange = calculateWordCountRange(input.targetWordCount)
    const chapterWordCountRange = resolveChapterWordCountRange(input)
    const chapterCount = estimateChapterCount(input.targetWordCount, chapterWordCountRange)
    const now = Date.now()

    const stmt = this.db.prepare(`
      INSERT INTO novel_projects (
        name, genre, target_word_count_min, target_word_count_max,
        target_word_count_optimal, chapter_word_count_min, chapter_word_count_max,
        user_input, output_directory, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)

    const result = stmt.run(
      input.name,
      input.genre,
      wordCountRange.min,
      wordCountRange.max,
      input.targetWordCount,
      chapterWordCountRange.min,
      chapterWordCountRange.max,
      input.userInput,
      input.outputDirectory || './novels',
      now,
      now
    )

    const projectId = Number(result.lastInsertRowid)
    const project = this.db.prepare('SELECT * FROM novel_projects WHERE id = ?').get(projectId) as any

    // Trigger workflow start if callback provided
    if (opts?.onStartWorkflow) {
      opts.onStartWorkflow({
        projectId,
        userInput: input.userInput,
        genre: input.genre,
        targetWordCount: input.targetWordCount,
        chapterCount,
        chapterWordCountMin: chapterWordCountRange.min,
        chapterWordCountMax: chapterWordCountRange.max,
        outputDirectory: input.outputDirectory,
      })
    }

    return this.enrichProject(this.formatProject(project))
  }

  /**
   * Delete a project by ID. Returns true if deleted, false if not found.
   */
  deleteProject(id: number): boolean {
    const existing = this.db.prepare('SELECT id FROM novel_projects WHERE id = ?').get(id)
    if (!existing) return false

    this.db.prepare('DELETE FROM novel_projects WHERE id = ?').run(id)
    return true
  }

  /**
   * Get volumes for a project, ordered by volume_number.
   */
  getVolumes(projectId: number): VolumeDto[] {
    const rows = this.db.prepare(
      'SELECT * FROM volumes WHERE project_id = ? ORDER BY volume_number'
    ).all(projectId) as any[]

    return rows.map((v) => ({
      id: v.id,
      projectId: v.project_id,
      volumeNumber: v.volume_number,
      name: v.name,
      targetWordCountMin: v.target_word_count_min,
      targetWordCountMax: v.target_word_count_max,
      actualWordCount: v.actual_word_count,
      chapterCount: v.chapter_count,
      status: v.status,
    }))
  }

  // --- Private helpers ---

  private formatProject(row: any): Project {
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
      outputDirectory: row.output_directory,
    }
  }

  private enrichProject(project: Project): Project {
    const instance = this.instanceRepository.getInstanceByProjectId(project.id)
    if (!instance) return project
    return {
      ...project,
      workflowStatus: instance.status,
      workflowStep: nodeIdToNumber(instance.currentNodeId),
      workflowProgress: workflowProgressByNode(instance.currentNodeId),
      workflowReason: instance.lastReason || undefined,
      workflowUpdatedAt: instance.updatedAt,
    }
  }
}

// --- DTOs ---

export interface VolumeDto {
  id: number
  projectId: number
  volumeNumber: number
  name: string
  targetWordCountMin: number
  targetWordCountMax: number
  actualWordCount: number
  chapterCount: number
  status: string
}

export interface StartWorkflowParams {
  projectId: number
  userInput: string
  genre: string
  targetWordCount: number
  chapterCount: number
  chapterWordCountMin: number
  chapterWordCountMax: number
  outputDirectory?: string
}

export class ValidationError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ValidationError'
  }
}

export class RuntimeError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'RuntimeError'
  }
}

// --- Shared utilities (also used by NovelService) ---

export function calculateWordCountRange(target: number): { min: number; max: number } {
  return { min: Math.floor(target * 0.85), max: Math.floor(target * 1.15) }
}

function nodeIdToNumber(nodeId: string): number {
  const map: Record<string, number> = { A: 1, B: 2, C: 3, D: 4, E: 5, F: 6, G: 7, H: 8 }
  return map[nodeId] || 0
}

export function workflowProgressByNode(nodeId: string): number {
  const map: Record<string, number> = { A: 12, B: 25, C: 37, D: 50, E: 62, F: 75, G: 87, H: 100 }
  return map[nodeId] || 0
}
