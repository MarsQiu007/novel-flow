import Database from 'better-sqlite3';
import fs from 'fs';
import path from 'path';

/**
 * Initialize SQLite database with schema
 * @param dbPath - Path to the database file
 * @returns Initialized Database instance
 * @throws Error if database initialization fails
 */
export function initializeDatabase(dbPath: string): Database.Database {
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
    db.pragma('foreign_keys = ON');

    // Read and execute schema
    const schemaPath = path.join(__dirname, 'schema.sql');

    if (!fs.existsSync(schemaPath)) {
      throw new Error(`Schema file not found: ${schemaPath}`);
    }

    const schema = fs.readFileSync(schemaPath, 'utf8');
    db.exec(schema);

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