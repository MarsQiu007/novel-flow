import { Router, Request, Response } from 'express';
import { Database } from 'bun:sqlite';
import { SettingsManager } from '../services/SettingsManager.js';
import { normalizeAgentModelConfig } from '../workflow/agentModelConfig.js';

export function createSettingsRouter(db: Database): Router {
  const router = Router();
  const settingsManager = new SettingsManager(db);

  /**
   * GET /api/settings - Get all settings
   *
   * Returns all global settings.
   *
   * Response:
     * - models: object (keyed by agent type, e.g. OutlineAgent, CharacterAgent, ...)
   * - output: object (defaultDirectory, defaultFormat)
   */
  router.get('/', (req: Request, res: Response) => {
    try {
      const settings = settingsManager.getAll();
      res.json(settings);
    } catch (error) {
      console.error('Error fetching settings:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  /**
   * PUT /api/settings - Update settings
   *
   * Updates one or more settings.
   *
   * Request body:
   * - models: (optional) object with model configuration
   * - output: (optional) object with output configuration
   *
   * Response:
   * - success: boolean
   * - settings: updated settings object
   */
  router.put('/', (req: Request, res: Response) => {
    try {
      const updates = req.body;

      if (!updates || typeof updates !== 'object') {
        return res.status(400).json({ error: 'Invalid request body' });
      }

      // Validate the updates
      const validKeys = ['models', 'output'];
      const invalidKeys = Object.keys(updates).filter(key => !validKeys.includes(key));

      if (invalidKeys.length > 0) {
        return res.status(400).json({
          error: 'Invalid settings keys',
          invalidKeys,
          validKeys
        });
      }

       if (updates.models) {
         updates.models = normalizeAgentModelConfig(updates.models);
       }

       // Update settings
       settingsManager.updateMany(updates);

      // Return updated settings
      const updatedSettings = settingsManager.getAll();
      res.json({
        success: true,
        settings: updatedSettings
      });
    } catch (error) {
      console.error('Error updating settings:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  /**
   * GET /api/settings/models - Get model configuration
   *
   * Returns the model configuration specifically.
   *
   * Response:
     * - one string field per configurable agent type
   */
  router.get('/models', (req: Request, res: Response) => {
    try {
      const modelConfig = settingsManager.getModelConfig();
      res.json(modelConfig);
    } catch (error) {
      console.error('Error fetching model config:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  /**
   * PUT /api/settings/models - Update model configuration
   *
   * Updates the model configuration.
   *
   * Request body:
     * - each configurable agent type can be provided as an optional string
   *
   * Response:
   * - success: boolean
   * - models: updated model configuration
   */
  router.put('/models', (req: Request, res: Response) => {
    try {
      const updates = req.body;

      if (!updates || typeof updates !== 'object') {
        return res.status(400).json({ error: 'Invalid request body' });
      }

      // Get current model config
      const currentConfig = settingsManager.getModelConfig();

      // Merge updates with current config
       const newConfig = normalizeAgentModelConfig({ ...currentConfig, ...updates });

      // Update settings
      settingsManager.setModelConfig(newConfig);

      res.json({
        success: true,
        models: newConfig
      });
    } catch (error) {
      console.error('Error updating model config:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  return router;
}
