import { Router, Request, Response } from 'express';
import { Database } from 'bun:sqlite';

/**
 * Simple API key obfuscation for storage.
 * NOT cryptographic security - prevents casual plaintext exposure in DB.
 */
const OBFUSCATION_PREFIX = 'obf:';

function obfuscateApiKey(plainKey: string): string {
  const encoded = Buffer.from(plainKey).toString('base64');
  return OBFUSCATION_PREFIX + encoded;
}

function deobfuscateApiKey(stored: string): string {
  if (stored.startsWith(OBFUSCATION_PREFIX)) {
    const encoded = stored.slice(OBFUSCATION_PREFIX.length);
    return Buffer.from(encoded, 'base64').toString('utf-8');
  }

  // Legacy: return as-is for keys stored before obfuscation was added
  return stored;
}

/**
 * Model Configuration Router
 * Handles CRUD operations for available models and connection testing
 */
export function createModelsRouter(db: Database): Router {
  const router = Router();

  /**
   * GET /api/models - List all configured models
   *
   * Returns all available model configurations.
   *
   * Response:
   * - Array of model configurations with id, name, provider, endpoint, etc.
   */
  router.get('/', (_req: Request, res: Response) => {
    try {
      const models = db.prepare(`
        SELECT
          id,
          model_name,
          model_provider,
          api_endpoint,
          max_context_tokens,
          cost_per_1k_tokens,
          status,
          last_used_timestamp,
          usage_count
        FROM available_models
        ORDER BY usage_count DESC, last_used_timestamp DESC
      `).all() as any[];

      res.json(models);
    } catch (error) {
      console.error('Error fetching models:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  /**
   * GET /api/models/:id - Get specific model configuration
   *
   * Returns detailed configuration for a single model.
   */
  router.get('/:id', (req: Request, res: Response) => {
    try {
      const { id } = req.params;

      const model = db.prepare(`
        SELECT
          id,
          model_name,
          model_provider,
          api_endpoint,
          api_key_ref,
          max_context_tokens,
          cost_per_1k_tokens,
          status,
          last_used_timestamp,
          usage_count
        FROM available_models
        WHERE id = ?
      `).get(id) as any;

      if (!model) {
        return res.status(404).json({ error: 'Model not found' });
      }

      // Don't expose full API key in response
      if (model.api_key_ref) {
        model.has_api_key = true;
        delete model.api_key_ref;
      } else {
        model.has_api_key = false;
      }

      res.json(model);
    } catch (error) {
      console.error('Error fetching model:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  /**
   * POST /api/models - Add new model configuration
   *
   * Request body:
   * - model_name: string (unique identifier)
   * - model_provider: string (e.g., 'alibaba', 'anthropic', 'openai')
   * - api_endpoint: string (base URL for API calls)
   * - api_key: string (API key for authentication)
   * - max_context_tokens: number (max context window)
   * - cost_per_1k_tokens: number (optional, cost estimation)
   *
   * Response:
   * - success: boolean
   * - model: created model object (without API key)
   */
  router.post('/', (req: Request, res: Response) => {
    try {
      const {
        model_name,
        model_provider,
        api_endpoint,
        api_key,
        max_context_tokens,
        cost_per_1k_tokens
      } = req.body;

      // Validate required fields
      if (!model_name || !model_provider || !api_endpoint || !api_key || !max_context_tokens) {
        return res.status(400).json({
          error: 'Missing required fields',
          required: ['model_name', 'model_provider', 'api_endpoint', 'api_key', 'max_context_tokens']
        });
      }

      // Check for duplicate model_name
      const existing = db.prepare('SELECT id FROM available_models WHERE model_name = ?').get(model_name);
      if (existing) {
        return res.status(409).json({
          error: 'Model name already exists',
          model_name
        });
      }

      // Insert new model configuration
      const result = db.prepare(`
        INSERT INTO available_models (
          model_name,
          model_provider,
          api_endpoint,
          api_key_ref,
          max_context_tokens,
          cost_per_1k_tokens,
          status,
          usage_count
        ) VALUES (?, ?, ?, ?, ?, ?, 'available', 0)
      `).run(
        model_name,
        model_provider,
        api_endpoint,
        obfuscateApiKey(api_key),
        max_context_tokens,
        cost_per_1k_tokens || 0
      );

      // Fetch created model
      const createdModel = db.prepare(`
        SELECT
          id,
          model_name,
          model_provider,
          api_endpoint,
          max_context_tokens,
          cost_per_1k_tokens,
          status
        FROM available_models
        WHERE id = ?
      `).get(result.lastInsertRowid) as any;

      createdModel.has_api_key = true;

      res.status(201).json({
        success: true,
        model: createdModel
      });
    } catch (error) {
      console.error('Error creating model:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  /**
   * PUT /api/models/:id - Update model configuration
   *
   * Request body: (all optional)
   * - model_name: string
   * - model_provider: string
   * - api_endpoint: string
   * - api_key: string
   * - max_context_tokens: number
   * - cost_per_1k_tokens: number
   * - status: string ('available', 'disabled')
   *
   * Response:
   * - success: boolean
   * - model: updated model object
   */
  router.put('/:id', (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      const updates = req.body;

      // Check if model exists
      const existing = db.prepare('SELECT id FROM available_models WHERE id = ?').get(id);
      if (!existing) {
        return res.status(404).json({ error: 'Model not found' });
      }

      // Build update query dynamically
      const allowedFields = [
        'model_name',
        'model_provider',
        'api_endpoint',
        'api_key',
        'max_context_tokens',
        'cost_per_1k_tokens',
        'status'
      ];

      const updateFields: string[] = [];
      const updateValues: any[] = [];

      Object.entries(updates).forEach(([key, value]) => {
        if (allowedFields.includes(key) && value !== undefined) {
          // Handle API key field name mapping
          if (key === 'api_key') {
            updateFields.push('api_key_ref = ?');
            updateValues.push(obfuscateApiKey(value as string));
          } else {
            updateFields.push(`${key} = ?`);
            updateValues.push(value);
          }
        }
      });

      if (updateFields.length === 0) {
        return res.status(400).json({ error: 'No valid fields to update' });
      }

      updateValues.push(id);

      db.prepare(`
        UPDATE available_models
        SET ${updateFields.join(', ')}
        WHERE id = ?
      `).run(...updateValues);

      // Fetch updated model
      const updatedModel = db.prepare(`
        SELECT
          id,
          model_name,
          model_provider,
          api_endpoint,
          max_context_tokens,
          cost_per_1k_tokens,
          status
        FROM available_models
        WHERE id = ?
      `).get(id) as any;

      updatedModel.has_api_key = true;

      res.json({
        success: true,
        model: updatedModel
      });
    } catch (error) {
      console.error('Error updating model:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  /**
   * DELETE /api/models/:id - Delete model configuration
   *
   * Response:
   * - success: boolean
   * - message: string
   */
  router.delete('/:id', (req: Request, res: Response) => {
    try {
      const { id } = req.params;

      // Check if model exists
      const existing = db.prepare('SELECT model_name FROM available_models WHERE id = ?').get(id as any);
      if (!existing) {
        return res.status(404).json({ error: 'Model not found' });
      }

      db.prepare('DELETE FROM available_models WHERE id = ?').run(id);

      res.json({
        success: true,
        message: `Model '${(existing as any).model_name}' deleted successfully`
      });
    } catch (error) {
      console.error('Error deleting model:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  /**
   * POST /api/models/:id/test - Test model connection
   *
   * Sends a lightweight test prompt to validate configuration.
   *
   * Response:
   * - success: boolean
   * - result: {
   *     connected: boolean,
   *     response_time_ms: number,
   *     error?: string
   *   }
   */
  router.post('/:id/test', async (req: Request, res: Response) => {
    try {
      const { id } = req.params;

      // Get model configuration (including API key)
      const model = db.prepare(`
        SELECT
          model_name,
          model_provider,
          api_endpoint,
          api_key_ref,
          max_context_tokens
        FROM available_models
        WHERE id = ?
      `).get(id) as any;

      if (!model) {
        return res.status(404).json({ error: 'Model not found' });
      }

      if (!model.api_key_ref) {
        return res.status(400).json({
          error: 'Model has no API key configured'
        });
      }

      // Test connection with lightweight prompt
      const startTime = Date.now();

      try {
        // Dynamic import based on provider
        const testResult = await testModelConnection(
          model.api_endpoint,
          deobfuscateApiKey(model.api_key_ref),
          model.model_name,
          model.model_provider
        );

        const responseTime = Date.now() - startTime;

        // Update last_used_timestamp on successful test
        if (testResult.connected) {
          db.prepare(`
            UPDATE available_models
            SET last_used_timestamp = ?, usage_count = usage_count + 1
            WHERE id = ?
          `).run(Date.now(), id);
        }

        res.json({
          success: true,
          result: {
            connected: testResult.connected,
            response_time_ms: responseTime,
            error: testResult.error
          }
        });
      } catch (testError) {
        const responseTime = Date.now() - startTime;

        res.json({
          success: false,
          result: {
            connected: false,
            response_time_ms: responseTime,
            error: testError instanceof Error ? testError.message : 'Connection test failed'
          }
        });
      }
    } catch (error) {
      console.error('Error testing model:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  return router;
}

/**
 * Test model connection with provider-specific implementation
 */
async function testModelConnection(
  endpoint: string,
  apiKey: string,
  modelName: string,
  _provider: string
): Promise<{ connected: boolean; error?: string }> {
  // Lightweight test prompt
  const testPrompt = '你好，这是一个连接测试。请回复"测试成功"。';

  try {
    // Use fetch for HTTP request (compatible with OpenAI-style APIs)
    const response = await fetch(`${endpoint}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model: modelName,
        messages: [
          { role: 'user', content: testPrompt }
        ],
        max_tokens: 10
      })
    });

    if (!response.ok) {
      const errorText = await response.text();
      return {
        connected: false,
        error: `HTTP ${response.status}: ${errorText}`
      };
    }

    const data = await response.json() as any;

    // Validate response structure
    if (!data.choices || !data.choices[0] || !data.choices[0].message) {
      return {
        connected: false,
        error: 'Invalid response structure from API'
      };
    }

    return { connected: true };
  } catch (error) {
    return {
      connected: false,
      error: error instanceof Error ? error.message : 'Unknown connection error'
    };
  }
}
