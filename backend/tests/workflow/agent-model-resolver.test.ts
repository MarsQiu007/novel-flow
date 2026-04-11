import { describe, expect, it } from 'vitest'
import { Database } from 'bun:sqlite'
import { obfuscateApiKey } from '../../src/workflow/StepExecutor.js'
import { resolveAgentModelConfig } from '../../src/workflow/agentModelResolver.js'

function createResolverDatabase(): Database {
  const db = new Database(':memory:')

  db.exec(`
    CREATE TABLE settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE available_models (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      model_name TEXT NOT NULL UNIQUE,
      api_endpoint TEXT NOT NULL,
      api_key_ref TEXT NOT NULL,
      max_context_tokens INTEGER NOT NULL
    );
  `)

  db.prepare('INSERT INTO settings (key, value) VALUES (?, ?)').run(
    'models',
    JSON.stringify({
      OutlineAgent: {
        modelName: 'outline-model',
        allowedSkills: ['outline', 'consistency'],
        styleProfile: {
          name: 'cinematic',
          tags: ['epic'],
          promptHint: 'focus on pacing',
        },
      },
    }),
  )

  db.prepare(`
    INSERT INTO available_models (model_name, api_endpoint, api_key_ref, max_context_tokens)
    VALUES (?, ?, ?, ?)
  `).run('outline-model', 'https://example.com/v1', obfuscateApiKey('secret-key'), 32000)

  return db
}

describe('resolveAgentModelConfig', () => {
  it('resolves runtime profile and persisted model config together', () => {
    const db = createResolverDatabase()

    const config = resolveAgentModelConfig(db, 'OutlineAgent')

    expect(config.modelName).toBe('outline-model')
    expect(config.apiEndpoint).toBe('https://example.com/v1')
    expect(config.apiKey).toBe('secret-key')
    expect(config.allowedSkills).toEqual(['outline', 'consistency'])
    expect(config.agentProfile).toEqual(
      expect.objectContaining({
        name: 'OutlineAgent',
        preferredModel: 'outline-model',
        skills: ['outline', 'consistency'],
      }),
    )

    db.close()
  })
})
