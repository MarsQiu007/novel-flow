export type ProjectDetailActiveTab = 'agents' | 'outline' | 'characters' | 'chapters'

export interface ManuscriptPresentationInput {
  activeTab: ProjectDetailActiveTab
  selectedCharacterName?: string | null
  selectedChapterName?: string | null
  hasOutline?: boolean
}

export interface ManuscriptPresentation {
  eyebrow: string
  title: string
  description: string
}

export function resolveManuscriptPresentation(input: ManuscriptPresentationInput): ManuscriptPresentation {
  if (input.activeTab === 'agents') {
    return {
      eyebrow: '流程驾驶舱',
      title: 'Agent 状态面板',
      description: '完整流程图放在左侧主面板，右侧只保留辅助状态与操作入口。',
    }
  }

  if (input.activeTab === 'characters' && input.selectedCharacterName) {
    return {
      eyebrow: '人物卡片',
      title: input.selectedCharacterName,
      description: '人物详情稳定停留在左侧，右侧列表只负责切换和快速浏览。',
    }
  }

  if (input.activeTab === 'chapters' && input.selectedChapterName) {
    return {
      eyebrow: '当前章节正文',
      title: input.selectedChapterName,
      description: '章节正文在左侧持续展开，阅读与切换章节不再被弹窗打断。',
    }
  }

  if (input.activeTab === 'outline' && input.hasOutline) {
    return {
      eyebrow: '故事主稿视图',
      title: '故事大纲',
      description: '先用完整大纲稳定主视图，让章节、人物与 Agent 状态退到侧边工具栏。',
    }
  }

  if (input.activeTab === 'chapters') {
    return {
      eyebrow: '写作工作台',
      title: '正文阅读区',
      description: '在右侧选择章节后，左侧会展示正文或当前生成状态。',
    }
  }

  if (input.activeTab === 'characters') {
    return {
      eyebrow: '写作工作台',
      title: '正文阅读区',
      description: '在右侧选择人物后，左侧会展示完整人物卡片。',
    }
  }

  if (input.activeTab === 'outline') {
    return {
      eyebrow: '写作工作台',
      title: '正文阅读区',
      description: '右侧显示导航摘要，左侧保留完整大纲正文。',
    }
  }

  return {
    eyebrow: '写作工作台',
    title: '正文阅读区',
    description: '右侧区域负责导航和切换，左侧主面板始终承载当前标签页的核心内容。',
  }
}
