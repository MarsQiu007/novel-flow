export const configurableAgentTypes = [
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

export type ConfigurableAgentType = (typeof configurableAgentTypes)[number]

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

export type ModelConfig = Record<ConfigurableAgentType, AgentRuntimeProfile>
export interface AgentModelFieldMeta {
  agentType: ConfigurableAgentType
  label: string
  description: string
}

export interface AgentModelGroup {
  id: string
  title: string
  description: string
  agentTypes: ConfigurableAgentType[]
}

const legacyModelGroups: Record<string, ConfigurableAgentType[]> = {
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

export const agentModelFieldMeta: AgentModelFieldMeta[] = [
  {
    agentType: 'OutlineAgent',
    label: '大纲生成 Agent',
    description: '负责生成故事主线、主题和整体结构。',
  },
  {
    agentType: 'FactionDesignAgent',
    label: '阵营设计 Agent',
    description: '负责整理势力关系、阵营冲突和世界格局。',
  },
  {
    agentType: 'CharacterAgent',
    label: '人物设计 Agent',
    description: '负责主角与核心角色设定。',
  },
  {
    agentType: 'VolumeOutlineAgent',
    label: '卷规划 Agent',
    description: '负责分卷结构与阶段目标规划。',
  },
  {
    agentType: 'ChapterOutlineAgent',
    label: '章节规划 Agent',
    description: '负责章节级节奏、事件和提纲拆解。',
  },
  {
    agentType: 'WorldRefreshAgent',
    label: '世界刷新 Agent',
    description: '负责在章节推进后刷新世界设定与上下文。',
  },
  {
    agentType: 'CharacterRefreshAgent',
    label: '人物刷新 Agent',
    description: '负责同步角色状态、成长线与人物卡。',
  },
  {
    agentType: 'ContentGenerationAgent',
    label: '内容生成 Agent',
    description: '负责生成章节正文与关键场景。',
  },
  {
    agentType: 'PlotOptimizationAgent',
    label: '情节优化 Agent',
    description: '负责校正冲突强度、转折和戏剧张力。',
  },
  {
    agentType: 'StyleConsistencyAgent',
    label: '风格一致性 Agent',
    description: '负责统一行文风格和叙述口吻。',
  },
  {
    agentType: 'CharacterConsistencyAgent',
    label: '人物一致性 Agent',
    description: '负责检查人物行为、动机和关系前后一致。',
  },
  {
    agentType: 'PolishAgent',
    label: '润色 Agent',
    description: '负责提升表达质量、细节和可读性。',
  },
  {
    agentType: 'ReaderAgent',
    label: '读者评估 Agent',
    description: '负责从读者视角评估节奏、爽点与理解成本。',
  },
  {
    agentType: 'FinalApprovalAgent',
    label: '最终审批 Agent',
    description: '负责最终审核与交付前的整体验收。',
  },
]

export const agentModelGroups: AgentModelGroup[] = [
  {
    id: 'planning',
    title: '创作筹备',
    description: '负责世界、角色与结构搭建，决定项目从无到有的起点质量。',
    agentTypes: [
      'OutlineAgent',
      'FactionDesignAgent',
      'CharacterAgent',
      'VolumeOutlineAgent',
      'ChapterOutlineAgent',
    ],
  },
  {
    id: 'generation',
    title: '章节推进',
    description: '负责章节展开、上下文刷新与正文生成，决定连续创作的节奏。',
    agentTypes: [
      'WorldRefreshAgent',
      'CharacterRefreshAgent',
      'ContentGenerationAgent',
      'PlotOptimizationAgent',
    ],
  },
  {
    id: 'review',
    title: '质检交付',
    description: '负责一致性校验、润色、读者视角评估和最终交付前审核。',
    agentTypes: [
      'StyleConsistencyAgent',
      'CharacterConsistencyAgent',
      'PolishAgent',
      'ReaderAgent',
      'FinalApprovalAgent',
    ],
  },
]

export function createDefaultRuntimeProfile(modelName = ''): AgentRuntimeProfile {
  return {
    modelName,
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

function cloneRuntimeProfile(profile: AgentRuntimeProfile): AgentRuntimeProfile {
  return {
    modelName: profile.modelName,
    allowedSkills: [...profile.allowedSkills],
    memoryProfile: { ...profile.memoryProfile },
    styleProfile: {
      ...profile.styleProfile,
      tags: [...profile.styleProfile.tags],
    },
    verificationProfile: { ...profile.verificationProfile },
    improvementProfile: { ...profile.improvementProfile },
  }
}

function cloneModelConfig(config: ModelConfig): ModelConfig {
  return configurableAgentTypes.reduce((result, agentType) => {
    result[agentType] = cloneRuntimeProfile(config[agentType])
    return result
  }, {} as ModelConfig)
}

export function createDefaultModelConfig(): ModelConfig {
  return {
    OutlineAgent: createDefaultRuntimeProfile('qwen-long'),
    FactionDesignAgent: createDefaultRuntimeProfile('qwen-long'),
    CharacterAgent: createDefaultRuntimeProfile('qwen-max'),
    VolumeOutlineAgent: createDefaultRuntimeProfile('qwen-long'),
    ChapterOutlineAgent: createDefaultRuntimeProfile('qwen-long'),
    WorldRefreshAgent: createDefaultRuntimeProfile('qwen-long'),
    CharacterRefreshAgent: createDefaultRuntimeProfile('qwen-max'),
    ContentGenerationAgent: createDefaultRuntimeProfile('qwen-long'),
    PlotOptimizationAgent: createDefaultRuntimeProfile('qwen-long'),
    StyleConsistencyAgent: createDefaultRuntimeProfile('qwen-plus'),
    CharacterConsistencyAgent: createDefaultRuntimeProfile('qwen-plus'),
    PolishAgent: createDefaultRuntimeProfile('qwen-plus'),
    ReaderAgent: createDefaultRuntimeProfile('qwen-plus'),
    FinalApprovalAgent: createDefaultRuntimeProfile('qwen-plus'),
  }
}

export function normalizeRuntimeProfile(raw: unknown, fallback = createDefaultRuntimeProfile()): AgentRuntimeProfile {
  const normalized = cloneRuntimeProfile(fallback)

  if (typeof raw === 'string') {
    normalized.modelName = raw
    return normalized
  }

  if (!raw || typeof raw !== 'object') {
    return normalized
  }

  const value = raw as Record<string, unknown>

  if (typeof value.modelName === 'string') {
    normalized.modelName = value.modelName
  }

  if (Array.isArray(value.allowedSkills)) {
    normalized.allowedSkills = value.allowedSkills.filter(
      (item): item is string => typeof item === 'string' && item.trim().length > 0,
    )
  }

  if (value.memoryProfile && typeof value.memoryProfile === 'object') {
    const memory = value.memoryProfile as Record<string, unknown>
    normalized.memoryProfile = {
      enabled: typeof memory.enabled === 'boolean' ? memory.enabled : normalized.memoryProfile.enabled,
      maxWorkingItems: typeof memory.maxWorkingItems === 'number' ? memory.maxWorkingItems : normalized.memoryProfile.maxWorkingItems,
      maxEpisodes: typeof memory.maxEpisodes === 'number' ? memory.maxEpisodes : normalized.memoryProfile.maxEpisodes,
      summaryMode: memory.summaryMode === 'chapter' || memory.summaryMode === 'project' || memory.summaryMode === 'rolling'
        ? memory.summaryMode
        : normalized.memoryProfile.summaryMode,
    }
  }

  if (value.styleProfile && typeof value.styleProfile === 'object') {
    const style = value.styleProfile as Record<string, unknown>
    normalized.styleProfile = {
      name: typeof style.name === 'string' ? style.name : normalized.styleProfile.name,
      tags: Array.isArray(style.tags)
        ? style.tags.filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
        : normalized.styleProfile.tags,
      promptHint: typeof style.promptHint === 'string' ? style.promptHint : normalized.styleProfile.promptHint,
    }
  }

  if (value.verificationProfile && typeof value.verificationProfile === 'object') {
    const verification = value.verificationProfile as Record<string, unknown>
    normalized.verificationProfile = {
      enabled: typeof verification.enabled === 'boolean' ? verification.enabled : normalized.verificationProfile.enabled,
      threshold: typeof verification.threshold === 'number' ? verification.threshold : normalized.verificationProfile.threshold,
      requireStoryContinuity: typeof verification.requireStoryContinuity === 'boolean'
        ? verification.requireStoryContinuity
        : normalized.verificationProfile.requireStoryContinuity,
      requireFactCheck: typeof verification.requireFactCheck === 'boolean'
        ? verification.requireFactCheck
        : normalized.verificationProfile.requireFactCheck,
    }
  }

  if (value.improvementProfile && typeof value.improvementProfile === 'object') {
    const improvement = value.improvementProfile as Record<string, unknown>
    normalized.improvementProfile = {
      enabled: typeof improvement.enabled === 'boolean' ? improvement.enabled : normalized.improvementProfile.enabled,
      strategy: typeof improvement.strategy === 'string' ? improvement.strategy : normalized.improvementProfile.strategy,
    }
  }

  return normalized
}

export function normalizeModelConfig(
  raw: unknown,
  fallback: ModelConfig = createDefaultModelConfig(),
): ModelConfig {
  const normalized = cloneModelConfig(fallback)

  if (!raw || typeof raw !== 'object') {
    return normalized
  }

  const config = raw as Record<string, unknown>

  for (const agentType of configurableAgentTypes) {
    if (config[agentType] !== undefined) {
      normalized[agentType] = normalizeRuntimeProfile(config[agentType], fallback[agentType])
    }
  }

  for (const [legacyField, agentTypes] of Object.entries(legacyModelGroups)) {
    const legacyValue = config[legacyField]
    if (typeof legacyValue !== 'string') {
      continue
    }

    for (const agentType of agentTypes) {
      if (!(agentType in config) && !normalized[agentType].modelName) {
        normalized[agentType].modelName = legacyValue
      }
    }
  }

  return normalized
}
