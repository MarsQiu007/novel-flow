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

export interface AgentMemoryProfile {
  enabled: boolean
  maxWorkingItems: number
  maxEpisodes: number
  summaryMode: 'rolling' | 'chapter' | 'project'
}

export interface AgentStyleProfile {
  name: string
  tags: string[]
  promptHint: string
}

export interface AgentVerificationProfile {
  enabled: boolean
  threshold: number
  requireStoryContinuity: boolean
  requireFactCheck: boolean
}

export interface AgentImprovementProfile {
  enabled: boolean
  strategy: string
}

export interface AgentRuntimeProfile {
  modelName: string
  allowedSkills: string[]
  memoryProfile: AgentMemoryProfile
  styleProfile: AgentStyleProfile
  verificationProfile: AgentVerificationProfile
  improvementProfile: AgentImprovementProfile
}

export type AgentModelConfig = Record<ConfigurableAgentType, AgentRuntimeProfile>

const normalizedConfigCache = new Map<string, AgentModelConfig>()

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

export function createDefaultRuntimeProfile(defaultModelName = ''): AgentRuntimeProfile {
  return {
    modelName: defaultModelName,
    allowedSkills: [],
    memoryProfile: {
      enabled: true,
      maxWorkingItems: 12,
      maxEpisodes: 40,
      summaryMode: 'rolling',
    },
    styleProfile: {
      name: '',
      tags: [],
      promptHint: '',
    },
    verificationProfile: {
      enabled: true,
      threshold: 75,
      requireStoryContinuity: true,
      requireFactCheck: false,
    },
    improvementProfile: {
      enabled: true,
      strategy: 'reflection-lite',
    },
  }
}

export function createEmptyAgentModelConfig(defaultValue = ''): AgentModelConfig {
  return Object.fromEntries(
    CONFIGURABLE_AGENT_TYPES.map((agentType) => [agentType, createDefaultRuntimeProfile(defaultValue)]),
  ) as AgentModelConfig
}

export function normalizeAgentModelConfig(raw: unknown): AgentModelConfig {
  const normalized = createEmptyAgentModelConfig()

  if (!raw || typeof raw !== 'object') {
    return normalized
  }

  const config = raw as Record<string, unknown>

  for (const agentType of CONFIGURABLE_AGENT_TYPES) {
    const value = config[agentType]

    if (typeof value === 'string') {
      normalized[agentType] = {
        ...createDefaultRuntimeProfile(),
        modelName: value,
      }
      continue
    }

    if (value && typeof value === 'object') {
      normalized[agentType] = normalizeRuntimeProfile(value)
    }
  }

  for (const [legacyField, agentTypes] of Object.entries(LEGACY_MODEL_GROUPS)) {
    const legacyValue = config[legacyField]
    if (typeof legacyValue !== 'string') {
      continue
    }

    for (const agentType of agentTypes) {
      if (!normalized[agentType].modelName) {
        normalized[agentType].modelName = legacyValue
      }
    }
  }

  return normalized
}

export function getNormalizedAgentModelConfig(raw: string | null | undefined): AgentModelConfig {
  const cacheKey = raw ?? ''
  const cached = normalizedConfigCache.get(cacheKey)
  if (cached) {
    return cached
  }

  let parsed: unknown = {}
  if (raw) {
    try {
      parsed = JSON.parse(raw)
    } catch {
      parsed = {}
    }
  }

  const normalized = normalizeAgentModelConfig(parsed)
  normalizedConfigCache.set(cacheKey, normalized)
  return normalized
}

export function clearNormalizedAgentModelConfigCache(): void {
  normalizedConfigCache.clear()
}

export function normalizeRuntimeProfile(raw: unknown): AgentRuntimeProfile {
  const profile = createDefaultRuntimeProfile()

  if (!raw || typeof raw !== 'object') {
    return profile
  }

  const value = raw as Record<string, unknown>

  if (typeof value.modelName === 'string') {
    profile.modelName = value.modelName
  }

  if (Array.isArray(value.allowedSkills)) {
    profile.allowedSkills = value.allowedSkills
      .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
  }

  if (value.memoryProfile && typeof value.memoryProfile === 'object') {
    const memoryProfile = value.memoryProfile as Record<string, unknown>
    profile.memoryProfile = {
      enabled: typeof memoryProfile.enabled === 'boolean' ? memoryProfile.enabled : profile.memoryProfile.enabled,
      maxWorkingItems: typeof memoryProfile.maxWorkingItems === 'number' ? memoryProfile.maxWorkingItems : profile.memoryProfile.maxWorkingItems,
      maxEpisodes: typeof memoryProfile.maxEpisodes === 'number' ? memoryProfile.maxEpisodes : profile.memoryProfile.maxEpisodes,
      summaryMode: memoryProfile.summaryMode === 'chapter' || memoryProfile.summaryMode === 'project' || memoryProfile.summaryMode === 'rolling'
        ? memoryProfile.summaryMode
        : profile.memoryProfile.summaryMode,
    }
  }

  if (value.styleProfile && typeof value.styleProfile === 'object') {
    const styleProfile = value.styleProfile as Record<string, unknown>
    profile.styleProfile = {
      name: typeof styleProfile.name === 'string' ? styleProfile.name : profile.styleProfile.name,
      tags: Array.isArray(styleProfile.tags)
        ? styleProfile.tags.filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
        : profile.styleProfile.tags,
      promptHint: typeof styleProfile.promptHint === 'string' ? styleProfile.promptHint : profile.styleProfile.promptHint,
    }
  }

  if (value.verificationProfile && typeof value.verificationProfile === 'object') {
    const verificationProfile = value.verificationProfile as Record<string, unknown>
    profile.verificationProfile = {
      enabled: typeof verificationProfile.enabled === 'boolean' ? verificationProfile.enabled : profile.verificationProfile.enabled,
      threshold: typeof verificationProfile.threshold === 'number' ? verificationProfile.threshold : profile.verificationProfile.threshold,
      requireStoryContinuity: typeof verificationProfile.requireStoryContinuity === 'boolean'
        ? verificationProfile.requireStoryContinuity
        : profile.verificationProfile.requireStoryContinuity,
      requireFactCheck: typeof verificationProfile.requireFactCheck === 'boolean'
        ? verificationProfile.requireFactCheck
        : profile.verificationProfile.requireFactCheck,
    }
  }

  if (value.improvementProfile && typeof value.improvementProfile === 'object') {
    const improvementProfile = value.improvementProfile as Record<string, unknown>
    profile.improvementProfile = {
      enabled: typeof improvementProfile.enabled === 'boolean' ? improvementProfile.enabled : profile.improvementProfile.enabled,
      strategy: typeof improvementProfile.strategy === 'string' ? improvementProfile.strategy : profile.improvementProfile.strategy,
    }
  }

  return profile
}
