export const CONFIGURABLE_AGENT_TYPES = [
  'OutlineAgent',
  'FactionDesignAgent',
  'CharacterAgent',
  'VolumeOutlineAgent',
  'ChapterOutlineAgent',
  'WorldRefreshAgent',
  'CharacterRefreshAgent',
  'ContentGenerationAgent',
  'PlotOptimizationAgent',
  'StyleConsistencyAgent',
  'CharacterConsistencyAgent',
  'PolishAgent',
  'ReaderAgent',
  'FinalApprovalAgent',
] as const

export type ConfigurableAgentType = (typeof CONFIGURABLE_AGENT_TYPES)[number]
export type AgentModelConfig = Record<ConfigurableAgentType, string>

const LEGACY_MODEL_GROUPS: Record<string, ConfigurableAgentType[]> = {
  outlineModel: ['OutlineAgent'],
  characterModel: ['CharacterAgent', 'CharacterRefreshAgent'],
  contentModel: [
    'FactionDesignAgent',
    'VolumeOutlineAgent',
    'ChapterOutlineAgent',
    'WorldRefreshAgent',
    'ContentGenerationAgent',
    'PlotOptimizationAgent',
  ],
  qualityModel: [
    'StyleConsistencyAgent',
    'CharacterConsistencyAgent',
    'PolishAgent',
    'ReaderAgent',
    'FinalApprovalAgent',
  ],
}

export function createEmptyAgentModelConfig(defaultValue = ''): AgentModelConfig {
  return Object.fromEntries(
    CONFIGURABLE_AGENT_TYPES.map((agentType) => [agentType, defaultValue]),
  ) as AgentModelConfig
}

export function normalizeAgentModelConfig(raw: unknown): AgentModelConfig {
  const normalized = createEmptyAgentModelConfig()

  if (!raw || typeof raw !== 'object') {
    return normalized
  }

  const config = raw as Record<string, unknown>

  for (const agentType of CONFIGURABLE_AGENT_TYPES) {
    if (typeof config[agentType] === 'string') {
      normalized[agentType] = config[agentType] as string
    }
  }

  for (const [legacyField, agentTypes] of Object.entries(LEGACY_MODEL_GROUPS)) {
    const legacyValue = config[legacyField]
    if (typeof legacyValue !== 'string') {
      continue
    }

    for (const agentType of agentTypes) {
      if (!normalized[agentType]) {
        normalized[agentType] = legacyValue
      }
    }
  }

  return normalized
}
