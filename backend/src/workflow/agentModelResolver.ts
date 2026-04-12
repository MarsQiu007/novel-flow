import type { Database } from 'bun:sqlite'
import {
  getNormalizedAgentModelConfig,
  type AgentStyleProfile,
  type AgentVerificationProfile,
} from './agentModelConfig.js'
import { deobfuscateApiKey } from './StepExecutor.js'

export interface ResolvedAgentModelConfig {
  modelId: number | null
  modelName: string
  apiEndpoint: string
  apiKey: string
  maxTokens: number
  allowedSkills: string[]
  styleProfile: AgentStyleProfile
  verificationProfile: AgentVerificationProfile
  agentProfile: Record<string, unknown>
}

export function resolveAgentModelConfig(db: Database, agentType: string): ResolvedAgentModelConfig {
  const settingsRow = db.prepare('SELECT value FROM settings WHERE key = ?').get('models') as { value?: string } | null
  const modelsConfig = getNormalizedAgentModelConfig(settingsRow?.value)
  const fallbackAgentType = agentType === 'ChapterStateExtractor' ? 'ChapterOutlineAgent' : agentType
  const runtimeProfile = modelsConfig[agentType as keyof typeof modelsConfig]
    ?? modelsConfig[fallbackAgentType as keyof typeof modelsConfig]
  const modelName = runtimeProfile?.modelName || ''

  if (!modelName) {
    throw new Error(`Model not configured for ${agentType}. Missing field: ${agentType}`)
  }

  const modelRow = db.prepare(`
    SELECT id, model_name, api_endpoint, api_key_ref, max_context_tokens
    FROM available_models
    WHERE model_name = ?
    LIMIT 1
  `).get(modelName) as {
    id: number
    model_name: string
    api_endpoint: string
    api_key_ref: string
    max_context_tokens: number
  } | null

  if (!modelRow) {
    throw new Error(`Model '${modelName}' not found in available_models table.`)
  }

  return {
    modelId: modelRow.id,
    modelName: modelRow.model_name,
    apiEndpoint: modelRow.api_endpoint,
    apiKey: deobfuscateApiKey(modelRow.api_key_ref),
    maxTokens: modelRow.max_context_tokens,
    allowedSkills: runtimeProfile?.allowedSkills || [],
    styleProfile: runtimeProfile?.styleProfile || {},
    verificationProfile: runtimeProfile?.verificationProfile || {},
    agentProfile: {
      name: agentType,
      preferredModel: modelRow.model_name,
      skills: runtimeProfile?.allowedSkills || [],
      memoryProfile: runtimeProfile?.memoryProfile || {},
      styleProfile: runtimeProfile?.styleProfile || {},
      verificationProfile: runtimeProfile?.verificationProfile || {},
      improvementProfile: runtimeProfile?.improvementProfile || {},
    },
  }
}
