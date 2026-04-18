const workflowStepLabels: Record<number, string> = {
  0: '等待启动',
  1: '大纲生成',
  2: '阵营设计',
  3: '人物设计',
  4: '卷规划',
  5: '章节规划',
  6: '世界刷新',
  7: '人物刷新',
  8: '内容生成',
  9: '情节优化',
  10: '风格一致性',
  11: '人物一致性',
  12: '润色',
  13: '最终审核',
}

const agentNamesByStep: Record<number, string> = {
  0: 'Workflow',
  1: 'OutlineAgent',
  2: 'FactionDesignAgent',
  3: 'CharacterAgent',
  4: 'VolumeOutlineAgent',
  5: 'ChapterOutlineAgent',
  6: 'WorldRefreshAgent',
  7: 'CharacterRefreshAgent',
  8: 'ContentGenerationAgent',
  9: 'PlotOptimizationAgent',
  10: 'StyleConsistencyAgent',
  11: 'CharacterConsistencyAgent',
  12: 'PolishAgent',
  13: 'FinalApprovalAgent',
}

const agentLabels: Record<string, string> = {
  Workflow: '工作流',
  OutlineAgent: '大纲生成',
  FactionDesignAgent: '阵营设计',
  CharacterAgent: '人物设计',
  VolumeOutlineAgent: '卷规划',
  ChapterOutlineAgent: '章节规划',
  WorldRefreshAgent: '世界刷新',
  CharacterRefreshAgent: '人物刷新',
  ContentGenerationAgent: '内容创作',
  PlotOptimizationAgent: '情节优化',
  StyleConsistencyAgent: '风格一致性',
  CharacterConsistencyAgent: '人物一致性',
  PolishAgent: '润色',
  FinalApprovalAgent: '最终审核',
  ReaderAgent: '读者评估',
}

export function getWorkflowStepLabel(step?: number): string {
  return workflowStepLabels[step || 0] || `步骤 ${step || 0}`
}

export function getAgentNameForStep(step: number): string {
  return agentNamesByStep[step] || `Agent-Step-${step}`
}

export function getAgentLabel(name: string): string {
  return agentLabels[name] || name
}
