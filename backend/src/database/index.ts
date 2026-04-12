import { Database } from 'bun:sqlite';
import fs from 'fs';
import path from 'path';

/**
 * Run database migrations for existing tables
 * Handles schema updates that CREATE TABLE IF NOT EXISTS can't apply
 */
function runMigrations(db: Database): void {
  // Migration 1: Add output_directory column to novel_projects
  const novelProjectsColumns = db.prepare('PRAGMA table_info(novel_projects)').all() as any[];
  const hasOutputDirectory = novelProjectsColumns.some(col => col.name === 'output_directory');

  if (!hasOutputDirectory) {
    console.log('[Database] Running migration: Adding output_directory column to novel_projects');
    db.exec(`ALTER TABLE novel_projects ADD COLUMN output_directory TEXT NOT NULL DEFAULT './novels'`);
    console.log('[Database] Migration complete: output_directory column added');
  }

  const hasChapterWordCountMin = novelProjectsColumns.some(col => col.name === 'chapter_word_count_min');
  if (!hasChapterWordCountMin) {
    console.log('[Database] Running migration: Adding chapter_word_count_min column to novel_projects');
    db.exec(`ALTER TABLE novel_projects ADD COLUMN chapter_word_count_min INTEGER NOT NULL DEFAULT 2800`);
    console.log('[Database] Migration complete: chapter_word_count_min column added');
  }

  const hasChapterWordCountMax = novelProjectsColumns.some(col => col.name === 'chapter_word_count_max');
  if (!hasChapterWordCountMax) {
    console.log('[Database] Running migration: Adding chapter_word_count_max column to novel_projects');
    db.exec(`ALTER TABLE novel_projects ADD COLUMN chapter_word_count_max INTEGER NOT NULL DEFAULT 4500`);
    console.log('[Database] Migration complete: chapter_word_count_max column added');
  }

  const chapterColumns = db.prepare('PRAGMA table_info(chapters)').all() as any[];
  const hasChapterSummary = chapterColumns.some(col => col.name === 'summary');
  if (!hasChapterSummary) {
    console.log('[Database] Running migration: Adding summary column to chapters');
    db.exec('ALTER TABLE chapters ADD COLUMN summary TEXT');
    console.log('[Database] Migration complete: summary column added');
  }

  const hasChapterKeyEvents = chapterColumns.some(col => col.name === 'key_events_json');
  if (!hasChapterKeyEvents) {
    console.log('[Database] Running migration: Adding key_events_json column to chapters');
    db.exec('ALTER TABLE chapters ADD COLUMN key_events_json TEXT');
    console.log('[Database] Migration complete: key_events_json column added');
  }

  const hasChapterOpeningStyle = chapterColumns.some(col => col.name === 'opening_style');
  if (!hasChapterOpeningStyle) {
    console.log('[Database] Running migration: Adding opening_style column to chapters');
    db.exec('ALTER TABLE chapters ADD COLUMN opening_style TEXT');
    console.log('[Database] Migration complete: opening_style column added');
  }

  const hasChapterStateSummary = chapterColumns.some(col => col.name === 'state_summary');
  if (!hasChapterStateSummary) {
    console.log('[Database] Running migration: Adding state_summary column to chapters');
    db.exec('ALTER TABLE chapters ADD COLUMN state_summary TEXT');
    console.log('[Database] Migration complete: state_summary column added');
  }

  const hasChapterStateKeyEvents = chapterColumns.some(col => col.name === 'state_key_events_json');
  if (!hasChapterStateKeyEvents) {
    console.log('[Database] Running migration: Adding state_key_events_json column to chapters');
    db.exec('ALTER TABLE chapters ADD COLUMN state_key_events_json TEXT');
    console.log('[Database] Migration complete: state_key_events_json column added');
  }

  db.exec(`
    CREATE TABLE IF NOT EXISTS agent_memories (
      project_id INTEGER NOT NULL,
      agent_type TEXT NOT NULL,
      output_data TEXT NOT NULL,
      updated_at INTEGER NOT NULL,
      PRIMARY KEY (project_id, agent_type),
      FOREIGN KEY (project_id) REFERENCES novel_projects(id) ON DELETE CASCADE
    )
  `)

  db.exec('CREATE INDEX IF NOT EXISTS idx_agent_memories_project ON agent_memories(project_id)')
}

/**
 * Initialize SQLite database with schema
 * @param dbPath - Path to the database file
 * @returns Initialized Database instance
 * @throws Error if database initialization fails
 */
export function initializeDatabase(dbPath: string): Database {
  // Input validation
  if (!dbPath || typeof dbPath !== 'string' || dbPath.trim() === '') {
    throw new Error('Database path must be a non-empty string');
  }

  try {
    // Ensure directory exists
    const dbDir = path.dirname(dbPath);
    if (!fs.existsSync(dbDir)) {
      fs.mkdirSync(dbDir, { recursive: true });
    }

    // Create or connect to database
    const db = new Database(dbPath);

    // Enable foreign key constraints
    db.exec('PRAGMA foreign_keys = ON');

    // Enable performance optimizations (skip WAL for in-memory databases)
    if (dbPath !== ':memory:') {
      db.exec('PRAGMA journal_mode = WAL'); // Write-Ahead Logging for better concurrency
      db.exec('PRAGMA synchronous = NORMAL'); // Balance between safety and performance
      db.exec('PRAGMA cache_size = -64000'); // 64MB cache
      db.exec('PRAGMA temp_store = MEMORY'); // Store temp tables in memory
      console.log('[Database] Performance optimizations enabled: WAL mode, 64MB cache, memory temp store');
    } else {
      // In-memory database optimizations
      db.exec('PRAGMA cache_size = -64000'); // 64MB cache
      console.log('[Database] In-memory database optimizations enabled: 64MB cache');
    }

    // Read and execute schema
    const schemaPath = path.join(__dirname, 'schema.sql');

    if (!fs.existsSync(schemaPath)) {
      throw new Error(`Schema file not found: ${schemaPath}`);
    }

    const schema = fs.readFileSync(schemaPath, 'utf8');
    db.exec(schema);

    // Run migrations for existing tables
    runMigrations(db);

    console.log(`Database initialized at ${dbPath}`);

    return db;
  } catch (error) {
    throw new Error(
      `Failed to initialize database at ${dbPath}: ${
        error instanceof Error ? error.message : String(error)
      }`
    );
  }
}

export default initializeDatabase;
