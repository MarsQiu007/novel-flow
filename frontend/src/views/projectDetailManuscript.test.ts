import { describe, expect, it } from 'vitest'
import { resolveManuscriptPresentation } from './projectDetailManuscript'

describe('resolveManuscriptPresentation', () => {
  it('在 agents 标签页返回流程驾驶舱文案', () => {
    expect(resolveManuscriptPresentation({ activeTab: 'agents' })).toEqual({
      eyebrow: '流程驾驶舱',
      title: 'Agent 状态面板',
      description: '完整流程图放在左侧主面板，右侧只保留辅助状态与操作入口。',
    })
  })

  it('在人物标签且选中人物时返回人物卡片文案', () => {
    expect(resolveManuscriptPresentation({
      activeTab: 'characters',
      selectedCharacterName: '林七',
    })).toEqual({
      eyebrow: '人物卡片',
      title: '林七',
      description: '人物详情稳定停留在左侧，右侧列表只负责切换和快速浏览。',
    })
  })

  it('在章节标签未选中章节时返回默认章节引导文案', () => {
    expect(resolveManuscriptPresentation({ activeTab: 'chapters' })).toEqual({
      eyebrow: '写作工作台',
      title: '正文阅读区',
      description: '在右侧选择章节后，左侧会展示正文或当前生成状态。',
    })
  })

  it('在大纲标签且大纲可用时返回大纲文案', () => {
    expect(resolveManuscriptPresentation({
      activeTab: 'outline',
      hasOutline: true,
    })).toEqual({
      eyebrow: '故事主稿视图',
      title: '故事大纲',
      description: '先用完整大纲稳定主视图，让章节、人物与 Agent 状态退到侧边工具栏。',
    })
  })
})
