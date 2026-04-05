import { Database } from 'bun:sqlite';
import fs from 'fs';
import path from 'path';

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

    console.log(`Database initialized at ${dbPath}`);
    console.log('[Database] Performance optimizations enabled: WAL mode, 64MB cache, memory temp store');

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