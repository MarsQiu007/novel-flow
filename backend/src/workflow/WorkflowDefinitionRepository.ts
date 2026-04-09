import { Database } from 'bun:sqlite'
import { STANDARD_WORKFLOW_DEFINITION, type WorkflowDefinition, WORKFLOW_DEFINITION_ID } from './runtime.js'

export class WorkflowDefinitionRepository {
  constructor(private readonly db: Database) {}

  ensureDefinitionTable(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS workflow_definitions (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        version INTEGER NOT NULL,
        definition_json TEXT NOT NULL,
        active INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );
    `)
  }

  seedStandardDefinition(): void {
    this.ensureDefinitionTable()

    const existing = this.db.prepare('SELECT id FROM workflow_definitions WHERE id = ?').get(WORKFLOW_DEFINITION_ID) as any
    if (existing) return

    const now = Date.now()
    this.db.prepare(`
      INSERT INTO workflow_definitions (id, name, version, definition_json, active, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(
      STANDARD_WORKFLOW_DEFINITION.id,
      '标准小说工作流',
      STANDARD_WORKFLOW_DEFINITION.version,
      JSON.stringify(STANDARD_WORKFLOW_DEFINITION),
      1,
      now,
      now
    )
  }

  getActiveDefinition(): WorkflowDefinition {
    this.ensureDefinitionTable()
    this.seedStandardDefinition()

    const row = this.db.prepare(`
      SELECT definition_json
      FROM workflow_definitions
      WHERE active = 1
      ORDER BY updated_at DESC
      LIMIT 1
    `).get() as any

    if (!row) {
      return STANDARD_WORKFLOW_DEFINITION
    }

    return JSON.parse(row.definition_json) as WorkflowDefinition
  }

  getDefinitionById(definitionId: string): WorkflowDefinition {
    this.ensureDefinitionTable()
    this.seedStandardDefinition()

    const row = this.db.prepare('SELECT definition_json FROM workflow_definitions WHERE id = ?').get(definitionId) as any
    if (!row) {
      return STANDARD_WORKFLOW_DEFINITION
    }

    return JSON.parse(row.definition_json) as WorkflowDefinition
  }
}
