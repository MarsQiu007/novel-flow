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
export type ModelConfig = Record<ConfigurableAgentType, string>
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

export function createDefaultModelConfig(): ModelConfig {
  return {
    OutlineAgent: 'qwen-long',
    FactionDesignAgent: 'qwen-long',
    CharacterAgent: 'qwen-max',
    VolumeOutlineAgent: 'qwen-long',
    ChapterOutlineAgent: 'qwen-long',
    WorldRefreshAgent: 'qwen-long',
    CharacterRefreshAgent: 'qwen-max',
    ContentGenerationAgent: 'qwen-long',
    PlotOptimizationAgent: 'qwen-long',
    StyleConsistencyAgent: 'qwen-plus',
    CharacterConsistencyAgent: 'qwen-plus',
    PolishAgent: 'qwen-plus',
    ReaderAgent: 'qwen-plus',
    FinalApprovalAgent: 'qwen-plus',
  }
}

export function normalizeModelConfig(
  raw: unknown,
  fallback: ModelConfig = createDefaultModelConfig(),
): ModelConfig {
  const normalized = { ...fallback }

  if (!raw || typeof raw !== 'object') {
    return normalized
  }

  const config = raw as Record<string, unknown>

  for (const agentType of configurableAgentTypes) {
    if (typeof config[agentType] === 'string') {
      normalized[agentType] = config[agentType] as string
    }
  }

  for (const [legacyField, agentTypes] of Object.entries(legacyModelGroups)) {
    const legacyValue = config[legacyField]
    if (typeof legacyValue !== 'string') {
      continue
    }

    for (const agentType of agentTypes) {
      if (!(agentType in config)) {
        normalized[agentType] = legacyValue
      }
    }
  }

  return normalized
}
