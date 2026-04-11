import { describe, expect, it } from 'bun:test'
import { buildRevisionPlan, detectRevisionRequest } from '../../src/workflow/revisionPlanner.js'

describe('revisionPlanner', () => {
  it('能识别修订类对话请求', () => {
    expect(detectRevisionRequest('请修改主角的人设和故事走向')).toBe(true)
    expect(detectRevisionRequest('今天天气怎么样')).toBe(false)
  })

  it('能把人物修订请求路由到人物节点', () => {
    const plan = buildRevisionPlan({
      message: '把林风的性格改得更克制一些，并调整他的动机',
      project: { name: '测试小说', genre: '玄幻' },
      characters: [{ name: '林风', character_type: 'protagonist' }],
      chapters: [
        { chapter_number: 1, volume_number: 1, name: '开篇' },
        { chapter_number: 2, volume_number: 1, name: '冲突' },
      ],
    })

    expect(plan).not.toBeNull()
    expect(plan?.changeType).toBe('character')
    expect(plan?.targetNodeId).toBe('C')
    expect(plan?.impact.affectedCharacterNames).toEqual(['林风'])
  })

  it('能把章节重写请求收敛到正文节点', () => {
    const plan = buildRevisionPlan({
      message: '重写第3章的对白，让情绪更克制',
      project: { name: '测试小说' },
      chapters: [
        { chapter_number: 3, volume_number: 1, name: '第三章' },
        { chapter_number: 4, volume_number: 1, name: '第四章' },
      ],
    })

    expect(plan).not.toBeNull()
    expect(plan?.changeType).toBe('chapter')
    expect(plan?.targetNodeId).toBe('H')
    expect(plan?.impact.affectedChapterNumbers).toEqual([3])
  })

  it('能把全局世界观修改路由到大纲节点', () => {
    const plan = buildRevisionPlan({
      message: '调整整个故事的世界观设定，把修炼规则改成更清晰的等级体系',
      project: { name: '测试小说' },
      chapters: [
        { chapter_number: 1, volume_number: 1, name: '第一章' },
        { chapter_number: 2, volume_number: 1, name: '第二章' },
      ],
    })

    expect(plan).not.toBeNull()
    expect(plan?.changeType).toBe('world')
    expect(plan?.targetNodeId).toBe('A')
    expect(plan?.scope).toBe('project')
    expect(plan?.impact.affectsOutline).toBe(true)
  })
})
