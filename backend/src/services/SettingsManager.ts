import { Database } from 'bun:sqlite';

/**
 * Default settings configuration
 * Note: Model names must be configured in available_models table via Settings UI
 */
export const DEFAULT_SETTINGS = {
  models: {
    outlineModel: '',  // Must be configured by user
    characterModel: '',  // Must be configured by user
    contentModel: '',  // Must be configured by user
    qualityModel: ''  // Must be configured by user
  },
  output: {
    defaultDirectory: './novels',
    defaultFormat: 'markdown'
  }
};

/**
 * SettingsManager handles global application settings
 * Provides get/set operations with JSON serialization and default initialization
 */
export class SettingsManager {
  private db: Database;

  constructor(db: Database) {
    this.db = db;
    this.initializeDefaults();
  }

  /**
   * Initialize default settings if not present
   */
  private initializeDefaults(): void {
    const existingSettings = this.db.prepare('SELECT COUNT(*) as count FROM settings').get() as any;

    if (existingSettings.count === 0) {
      console.log('[SettingsManager] Initializing default settings...');
      const now = Date.now();

      Object.entries(DEFAULT_SETTINGS).forEach(([key, value]) => {
        this.db.prepare(`
          INSERT INTO settings (key, value, updated_at)
          VALUES (?, ?, ?)
        `).run(key, JSON.stringify(value), now);
      });

      console.log('[SettingsManager] Default settings initialized');
    }
  }

  /**
   * Get all settings
   * @returns Object containing all settings
   */
  getAll(): Record<string, any> {
    const rows = this.db.prepare('SELECT key, value FROM settings').all() as any[];
    const settings: Record<string, any> = {};

    rows.forEach(row => {
      try {
        settings[row.key] = JSON.parse(row.value);
      } catch (error) {
        console.error(`[SettingsManager] Error parsing setting ${row.key}:`, error);
        settings[row.key] = null;
      }
    });

    return settings;
  }

  /**
   * Get a specific setting by key
   * @param key - Setting key
   * @returns Setting value or null if not found
   */
  get(key: string): any {
    const row = this.db.prepare('SELECT value FROM settings WHERE key = ?').get(key) as any;

    if (!row) {
      return null;
    }

    try {
      return JSON.parse(row.value);
    } catch (error) {
      console.error(`[SettingsManager] Error parsing setting ${key}:`, error);
      return null;
    }
  }

  /**
   * Update a specific setting
   * @param key - Setting key
   * @param value - Setting value (will be JSON serialized)
   */
  set(key: string, value: any): void {
    const now = Date.now();
    const valueStr = JSON.stringify(value);

    this.db.prepare(`
      INSERT INTO settings (key, value, updated_at)
      VALUES (?, ?, ?)
      ON CONFLICT(key) DO UPDATE SET
        value = excluded.value,
        updated_at = excluded.updated_at
    `).run(key, valueStr, now);
  }

  /**
   * Update multiple settings at once
   * @param settings - Object with key-value pairs to update
   */
  updateMany(settings: Record<string, any>): void {
    const now = Date.now();

    Object.entries(settings).forEach(([key, value]) => {
      const valueStr = JSON.stringify(value);
      this.db.prepare(`
        INSERT INTO settings (key, value, updated_at)
        VALUES (?, ?, ?)
        ON CONFLICT(key) DO UPDATE SET
          value = excluded.value,
          updated_at = excluded.updated_at
      `).run(key, valueStr, now);
    });
  }

  /**
   * Get model configuration specifically
   * @returns Model configuration object
   */
  getModelConfig(): any {
    return this.get('models') || DEFAULT_SETTINGS.models;
  }

  /**
   * Update model configuration
   * @param models - Model configuration object
   */
  setModelConfig(models: any): void {
    this.set('models', models);
  }
}