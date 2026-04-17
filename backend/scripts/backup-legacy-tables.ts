#!/usr/bin/env bun
/**
 * Database Backup Script for LEGACY Tables
 * 
 * Backs up LEGACY-related tables before cleanup:
 * - workflow_steps
 * - validation_results
 * 
 * Saves backup to: backups/legacy-tables-{timestamp}.sql
 */

import { Database } from 'bun:sqlite';
import fs from 'fs';
import path from 'path';

// Database path from environment or default
const DATABASE_PATH = process.env.DATABASE_PATH || path.join(__dirname, '../../data/novel-flow.db');
const BACKUPS_DIR = path.join(__dirname, '../../backups');

/**
 * Check if a table exists in the database
 */
function tableExists(db: Database, tableName: string): boolean {
  const result = db.prepare('SELECT name FROM sqlite_master WHERE type=? AND name=?').get('table', tableName);
  return result !== undefined;
}

/**
 * Export table data to SQL INSERT statements
 */
function exportTableToSQL(db: Database, tableName: string): string {
  const sqlStatements: string[] = [];
  
  // Add table header comment
  sqlStatements.push(`\n-- Data from table: ${tableName}`);
  
  // Get all rows from the table
  const rows = db.prepare(`SELECT * FROM ${tableName}`).all() as any[];
  
  if (rows.length === 0) {
    sqlStatements.push(`-- Table ${tableName} is empty`);
    return sqlStatements.join('\n');
  }
  
  // Get column names
  const columns = db.prepare(`PRAGMA table_info(${tableName})`).all() as any[];
  const columnNames = columns.map(col => col.name);
  
  // Generate INSERT statements for each row
  for (const row of rows) {
    const values = columnNames.map(colName => {
      const value = row[colName];
      if (value === null) {
        return 'NULL';
      } else if (typeof value === 'number' || typeof value === 'bigint') {
        return value.toString();
      } else if (typeof value === 'boolean') {
        return value ? '1' : '0';
      } else {
        // Escape single quotes in strings
        const escaped = String(value).replace(/'/g, "''");
        return `'${escaped}'`;
      }
    });
    
    const columnsStr = columnNames.join(', ');
    const valuesStr = values.join(', ');
    sqlStatements.push(`INSERT INTO ${tableName} (${columnsStr}) VALUES (${valuesStr});`);
  }
  
  return sqlStatements.join('\n');
}

/**
 * Main backup function
 */
async function backupLegacyTables(): Promise<string | null> {
  console.log('='.repeat(60));
  console.log('LEGACY Tables Backup Script');
  console.log('='.repeat(60));
  console.log(`Database path: ${DATABASE_PATH}`);
  console.log(`Backups directory: ${BACKUPS_DIR}`);
  console.log('');
  
  // Check if database exists
  if (!fs.existsSync(DATABASE_PATH)) {
    console.error(`❌ Error: Database not found at ${DATABASE_PATH}`);
    console.error('   Make sure the database has been initialized.');
    return null;
  }
  
  // Ensure backups directory exists
  if (!fs.existsSync(BACKUPS_DIR)) {
    console.log(`📁 Creating backups directory: ${BACKUPS_DIR}`);
    fs.mkdirSync(BACKUPS_DIR, { recursive: true });
  }
  
  // Open database connection
  let db: Database;
  try {
    db = new Database(DATABASE_PATH, { readonly: true });
    console.log('✅ Database connection established');
  } catch (error) {
    console.error(`❌ Error opening database: ${error instanceof Error ? error.message : String(error)}`);
    return null;
  }
  
  // Tables to backup
  const legacyTables = ['workflow_steps', 'validation_results'];
  const tablesToBackup: string[] = [];
  
  // Check which tables exist
  console.log('\n🔍 Checking for LEGACY tables...');
  for (const tableName of legacyTables) {
    const exists = tableExists(db, tableName);
    if (exists) {
      console.log(`   ✓ Found table: ${tableName}`);
      tablesToBackup.push(tableName);
    } else {
      console.log(`   - Table not found: ${tableName} (skipping)`);
    }
  }
  
  if (tablesToBackup.length === 0) {
    console.log('\n⚠️  No LEGACY tables found to backup.');
    console.log('   This is normal if LEGACY cleanup has already been performed.');
    db.close();
    return null;
  }
  
  console.log(`\n📦 Found ${tablesToBackup.length} table(s) to backup`);
  
  // Generate backup SQL
  console.log('\n📝 Generating backup SQL...');
  const backupSql: string[] = [
    '-- LEGACY Tables Backup',
    `-- Generated: ${new Date().toISOString()}`,
    `-- Database: ${DATABASE_PATH}`,
    '--',
    '-- This file contains INSERT statements to restore LEGACY table data.',
    '-- Run this SQL file against a database to restore the backed up data.',
    ''
  ];
  
  for (const tableName of tablesToBackup) {
    const tableSql = exportTableToSQL(db, tableName);
    backupSql.push(tableSql);
    
    // Count rows for reporting
    const rowCount = (db.prepare(`SELECT COUNT(*) as count FROM ${tableName}`).get() as any).count;
    console.log(`   ✓ Exported ${rowCount} rows from ${tableName}`);
  }
  
  // Close database connection
  db.close();
  console.log('\n✅ Database connection closed');
  
  // Generate backup filename with timestamp
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, -5); // Remove milliseconds
  const backupFilename = `legacy-tables-${timestamp}.sql`;
  const backupPath = path.join(BACKUPS_DIR, backupFilename);
  
  // Write backup file
  console.log(`\n💾 Writing backup file...`);
  const fullBackupContent = backupSql.join('\n\n');
  fs.writeFileSync(backupPath, fullBackupContent, 'utf8');
  
  const fileSize = fs.statSync(backupPath).size;
  console.log(`   ✓ Backup saved to: ${backupPath}`);
  console.log(`   ✓ File size: ${(fileSize / 1024).toFixed(2)} KB`);
  
  console.log('\n' + '='.repeat(60));
  console.log('✅ Backup completed successfully!');
  console.log('='.repeat(60));
  
  return backupPath;
}

// Run backup
backupLegacyTables()
  .then(backupPath => {
    if (backupPath) {
      console.log(`\n📌 Backup location: ${backupPath}`);
      process.exit(0);
    } else {
      console.log('\n⚠️  No backup created (no LEGACY tables found)');
      process.exit(0);
    }
  })
  .catch(error => {
    console.error('\n❌ Backup failed with error:');
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  });
