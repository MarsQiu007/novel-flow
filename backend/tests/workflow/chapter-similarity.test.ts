import { describe, expect, test } from 'bun:test'
import { calculateTextSimilarity, evaluateRecentChapterSimilarity } from '../../src/workflow/chapterSimilarity'

describe('chapterSimilarity', () => {
  test('returns higher similarity for near-duplicate texts', () => {
    const similar = calculateTextSimilarity(
      '林玄推开石门，冷风灌入大殿，火把同时摇晃。',
      '林玄推开石门，冷风灌入大殿，四周火把同时摇晃。',
    )
    const different = calculateTextSimilarity(
      '林玄推开石门，冷风灌入大殿，火把同时摇晃。',
      '清晨的集市热闹非凡，阿宁在街口与旧友重逢。',
    )

    expect(similar).toBeGreaterThan(different)
    expect(similar).toBeGreaterThan(0.4)
  })

  test('finds the closest reference chapter', () => {
    const result = evaluateRecentChapterSimilarity('甲乙丙丁戊己庚辛壬癸', ['山川湖海风月', '甲乙丙丁戊己庚辛壬癸甲'])
    expect(result.closestReferenceIndex).toBe(1)
    expect(result.maxSimilarity).toBeGreaterThan(0.5)
  })

  test('detects similar openings from truncated chapter intros', () => {
    const openingA = '林玄推开石门，冷风灌入大殿，四周火把同时摇晃，墙上的影子像活物一样游走。'
    const openingB = '林玄推开石门，冷风灌入大殿，火把同时摇晃，墙上影子像活物般游走。'
    const openingC = '黎明的河埠头飘着薄雾，阿宁踩着湿木板听见远处渔歌。'

    const similar = evaluateRecentChapterSimilarity(openingA.slice(0, 60), [openingB.slice(0, 60)])
    const different = evaluateRecentChapterSimilarity(openingA.slice(0, 60), [openingC.slice(0, 60)])

    expect(similar.maxSimilarity).toBeGreaterThan(different.maxSimilarity)
    expect(similar.maxSimilarity).toBeGreaterThan(0.4)
  })
})
