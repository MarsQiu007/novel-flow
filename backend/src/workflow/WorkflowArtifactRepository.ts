import type { Database } from 'bun:sqlite'
import type { ChapterWordCountRange } from './chapterWordCount.js'
import { normalizeChapterRecords } from './chapterNormalization.js'

export class WorkflowArtifactRepository {
  constructor(private readonly db: Database) {}

  upsertOutline(projectId: number, payload: Record<string, any>, targetWordCount: number, totalChapters: number): void {
    const now = Date.now()
    this.db.prepare('DELETE FROM outlines WHERE project_id = ?').run(projectId)
    this.db.prepare(`
      INSERT INTO outlines (
        project_id, main_plot, world_setting, agent_type, volume_count,
        total_chapters, word_count, quality_score, generation_timestamp
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      projectId,
      String(payload.outline || ''),
      String(payload.world_setting || ''),
      'OutlineAgent',
      Number(payload.volume_count || payload.volumeCount || 0) || 0,
      totalChapters,
      targetWordCount,
      this.toNullableNumber(payload.quality_score ?? payload.qualityScore),
      now,
    )
  }

  replaceCharacters(projectId: number, payload: Record<string, any>): void {
    const now = Date.now()
    this.db.prepare('DELETE FROM characters WHERE project_id = ?').run(projectId)

    const insert = this.db.prepare(`
      INSERT INTO characters (
        project_id, character_type, name, profile, relationships,
        growth_trajectory, quality_score, generation_timestamp
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `)

    const relationships = typeof payload.relationships === 'string'
      ? payload.relationships
      : JSON.stringify(payload.relationships ?? [])

    const protagonists = Array.isArray(payload.protagonists) ? payload.protagonists : []
    const mainCharacters = Array.isArray(payload.main_characters) ? payload.main_characters : []
    const supportingCharacters = Array.isArray(payload.supporting_characters) ? payload.supporting_characters : []
    const antagonists = Array.isArray(payload.antagonists) ? payload.antagonists : []

    for (const character of protagonists) {
      const record = this.asRecord(character)
      insert.run(
        projectId,
        'protagonist',
        String(record?.name || '未命名主角'),
        String(record?.profile || JSON.stringify(record || {}, null, 2)),
        relationships,
        this.toNullableText(record?.growth_trajectory || record?.growthTrajectory),
        this.toNullableNumber(payload.quality_score ?? payload.qualityScore),
        now,
      )
    }

    for (const character of mainCharacters) {
      const record = this.asRecord(character)
      const charType = String(record?.character_type || 'main')
      insert.run(
        projectId,
        charType,
        String(record?.name || '未命名角色'),
        String(record?.profile || JSON.stringify(record || {}, null, 2)),
        relationships,
        this.toNullableText(record?.growth_trajectory || record?.growthTrajectory),
        this.toNullableNumber(payload.quality_score ?? payload.qualityScore),
        now,
      )
    }

    for (const character of supportingCharacters) {
      const record = this.asRecord(character)
      insert.run(
        projectId,
        'supporting',
        String(record?.name || '未命名配角'),
        String(record?.profile || JSON.stringify(record || {}, null, 2)),
        relationships,
        this.toNullableText(record?.growth_trajectory || record?.growthTrajectory),
        this.toNullableNumber(payload.quality_score ?? payload.qualityScore),
        now,
      )
    }

    for (const character of antagonists) {
      const record = this.asRecord(character)
      insert.run(
        projectId,
        'antagonist',
        String(record?.name || '未命名反派'),
        String(record?.profile || JSON.stringify(record || {}, null, 2)),
        relationships,
        this.toNullableText(record?.growth_trajectory || record?.growthTrajectory),
        this.toNullableNumber(payload.quality_score ?? payload.qualityScore),
        now,
      )
    }
  }

  replaceVolumes(projectId: number, payload: Record<string, any>): void {
    const now = Date.now()
    this.db.prepare('DELETE FROM chapters WHERE volume_id IN (SELECT id FROM volumes WHERE project_id = ?)').run(projectId)
    this.db.prepare('DELETE FROM volume_contents WHERE volume_id IN (SELECT id FROM volumes WHERE project_id = ?)').run(projectId)
    this.db.prepare('DELETE FROM volumes WHERE project_id = ?').run(projectId)

    const insert = this.db.prepare(`
      INSERT INTO volumes (
        project_id, volume_number, name, target_word_count_min, target_word_count_max,
        actual_word_count, chapter_count, structure_opening, structure_development,
        structure_twist, structure_climax, status, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)

    const volumes = Array.isArray(payload.volumes) ? payload.volumes : []
    const volumeCount = Math.max(1, volumes.length)
    const totalWordCount = Number(payload.total_word_count || payload.totalWordCount || 0) || 0
    const wordsPerVolume = volumeCount > 0 ? Math.max(1, Math.floor(totalWordCount / volumeCount)) : totalWordCount

    for (const volume of volumes) {
      const record = this.asRecord(volume)
      const volumeNumber = Number(record?.volume_number || record?.volumeNumber || 0) || 1
      const wordCount = Number(record?.word_count || record?.wordCount || wordsPerVolume) || wordsPerVolume
      const minWordCount = Math.max(1, Math.floor(wordCount * 0.9))
      const maxWordCount = Math.max(minWordCount, Math.ceil(wordCount * 1.1))
      const chapterCount = Number(record?.chapter_count || record?.chapterCount || 12) || 12

      insert.run(
        projectId,
        volumeNumber,
        String(record?.title || record?.name || `第${volumeNumber}卷`),
        minWordCount,
        maxWordCount,
        0,
        chapterCount,
        1,
        1,
        1,
        1,
        'planned',
        now,
      )
    }
  }

  replaceChapters(projectId: number, currentVolumeNumber: number, payload: Record<string, any>, chapterWordCountRange?: ChapterWordCountRange): void {
    const volumeRow = this.db.prepare(`
      SELECT id FROM volumes WHERE project_id = ? AND volume_number = ? LIMIT 1
    `).get(projectId, currentVolumeNumber) as { id: number } | undefined

    if (!volumeRow) {
      return
    }

    const now = Date.now()
    const existingChapters = this.db.prepare(`
      SELECT id, chapter_number, actual_word_count, status
      FROM chapters
      WHERE volume_id = ?
    `).all(volumeRow.id) as Array<{
      id: number
      chapter_number: number
      actual_word_count: number
      status: string
    }>
    const existingByNumber = new Map(existingChapters.map((chapter) => [chapter.chapter_number, chapter]))

    const insert = this.db.prepare(`
      INSERT INTO chapters (
        volume_id, chapter_number, name, summary, opening_style, key_events_json, target_word_count_min, target_word_count_max,
        actual_word_count, phase, position_in_phase, must_have_hook, must_have_dialogue,
        must_have_action, status, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)
    const update = this.db.prepare(`
      UPDATE chapters
      SET name = ?, summary = ?, opening_style = ?, key_events_json = ?, target_word_count_min = ?, target_word_count_max = ?,
          phase = ?, position_in_phase = ?, must_have_hook = ?, must_have_dialogue = ?,
          must_have_action = ?
      WHERE id = ?
    `)

    const chapters = normalizeChapterRecords(payload.chapters)
    const chapterCount = Math.max(1, chapters.length)
    const totalWordCount = Number(payload.total_word_count || payload.totalWordCount || 0) || 0
    const defaultWordCount = chapterCount > 0 ? Math.max(1, Math.floor(totalWordCount / chapterCount)) : totalWordCount
    const seenChapterNumbers = new Set<number>()

    for (const chapter of chapters) {
      const record = this.asRecord(chapter)
      const chapterNumber = Number(record?.chapter_number || record?.chapterNumber || 0) || 1
      const wordCount = Number(record?.word_count || record?.wordCount || defaultWordCount) || defaultWordCount
      const explicitMinWordCount = this.toNullableNumber(record?.chapter_word_count_min ?? record?.chapterWordCountMin)
      const explicitMaxWordCount = this.toNullableNumber(record?.chapter_word_count_max ?? record?.chapterWordCountMax)
      const summary = this.toNullableText(record?.summary)
      const openingStyle = this.toNullableText(record?.opening_style ?? record?.openingStyle)
      const keyEventsJson = this.serializeKeyEvents(record?.key_events ?? record?.keyEvents)
      const minWordCount = explicitMinWordCount
        ?? chapterWordCountRange?.min
        ?? Math.max(1, Math.floor(wordCount * 0.9))
      const maxWordCount = explicitMaxWordCount
        ?? chapterWordCountRange?.max
        ?? Math.max(minWordCount, Math.ceil(wordCount * 1.1))
      const existingChapter = existingByNumber.get(chapterNumber)

      seenChapterNumbers.add(chapterNumber)

      if (existingChapter) {
        update.run(
          String(record?.title || record?.name || `第${chapterNumber}章`),
          summary,
          openingStyle,
          keyEventsJson,
          minWordCount,
          maxWordCount,
          this.inferChapterPhase(chapterNumber, chapterCount),
          chapterNumber,
          1,
          1,
          0,
          existingChapter.id,
        )
        continue
      }

      insert.run(
        volumeRow.id,
        chapterNumber,
        String(record?.title || record?.name || `第${chapterNumber}章`),
        summary,
        openingStyle,
        keyEventsJson,
        minWordCount,
        maxWordCount,
        0,
        this.inferChapterPhase(chapterNumber, chapterCount),
        chapterNumber,
        1,
        1,
        0,
        'planned',
        now,
      )
    }

    for (const existingChapter of existingChapters) {
      if (seenChapterNumbers.has(existingChapter.chapter_number)) {
        continue
      }

      const hasGeneratedContent = existingChapter.actual_word_count > 0 || existingChapter.status === 'completed'
      if (hasGeneratedContent) {
        continue
      }

      this.db.prepare('DELETE FROM chapter_contents WHERE chapter_id = ?').run(existingChapter.id)
      this.db.prepare('DELETE FROM chapters WHERE id = ?').run(existingChapter.id)
    }

    this.db.prepare('UPDATE volumes SET chapter_count = ? WHERE id = ?').run(chapterCount, volumeRow.id)
  }

  saveChapterContent(projectId: number, volumeNumber: number, chapterNumber: number, payload: Record<string, any>): void {
    const volumeRow = this.db.prepare(`
      SELECT id FROM volumes WHERE project_id = ? AND volume_number = ? LIMIT 1
    `).get(projectId, volumeNumber) as { id: number } | undefined

    if (!volumeRow) {
      return
    }

    const chapterRow = this.db.prepare(`
      SELECT id FROM chapters WHERE volume_id = ? AND chapter_number = ? LIMIT 1
    `).get(volumeRow.id, chapterNumber) as { id: number } | undefined

    if (!chapterRow) {
      return
    }

    const chapterText = String(payload.chapter_text || payload.chapterText || '')
    const actualWordCount = Number(payload.word_count || payload.wordCount || chapterText.length) || chapterText.length
    const now = Date.now()

    this.db.prepare('DELETE FROM chapter_contents WHERE chapter_id = ?').run(chapterRow.id)
    this.db.prepare(`
      INSERT INTO chapter_contents (
        chapter_id, chapter_text, word_count, agent_type, core_event, hook,
        has_dialogue, iteration_count, rollback_count, quality_score, generation_timestamp
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      chapterRow.id,
      chapterText,
      actualWordCount,
      'ContentGenerationAgent',
      this.toNullableText(payload.plot_structure ? JSON.stringify(payload.plot_structure) : null),
      this.toNullableText(this.extractHook(chapterText)),
      chapterText.includes('“') || chapterText.includes('"') ? 1 : 0,
      0,
      0,
      this.toNullableNumber(payload.quality_score ?? payload.qualityScore),
      now,
    )

    this.db.prepare('UPDATE chapters SET actual_word_count = ?, status = ? WHERE id = ?').run(actualWordCount, 'completed', chapterRow.id)
    this.db.prepare(`
      UPDATE volumes
      SET actual_word_count = COALESCE((SELECT SUM(actual_word_count) FROM chapters WHERE volume_id = ?), 0)
      WHERE id = ?
    `).run(volumeRow.id, volumeRow.id)

    this.db.prepare(`
      UPDATE novel_projects
      SET actual_word_count = COALESCE((
        SELECT SUM(c.actual_word_count)
        FROM chapters c
        JOIN volumes v ON v.id = c.volume_id
        WHERE v.project_id = ?
      ), 0), updated_at = ?
      WHERE id = ?
    `).run(projectId, now, projectId)
  }

  saveChapterState(projectId: number, volumeNumber: number, chapterNumber: number, payload: Record<string, any>): void {
    const volumeRow = this.db.prepare(`
      SELECT id FROM volumes WHERE project_id = ? AND volume_number = ? LIMIT 1
    `).get(projectId, volumeNumber) as { id: number } | undefined

    if (!volumeRow) {
      return
    }

    const chapterRow = this.db.prepare(`
      SELECT id FROM chapters WHERE volume_id = ? AND chapter_number = ? LIMIT 1
    `).get(volumeRow.id, chapterNumber) as { id: number } | undefined

    if (!chapterRow) {
      return
    }

    const state = this.asRecord(payload.chapter_state ?? payload.chapterState)
    if (!state) {
      return
    }

    this.db.prepare(`
      UPDATE chapters
      SET state_summary = ?, state_key_events_json = ?
      WHERE id = ?
    `).run(
      this.toNullableText(state.summary),
      this.serializeKeyEvents(state.key_events ?? state.keyEvents),
      chapterRow.id,
    )
  }

  private inferChapterPhase(chapterNumber: number, totalChapters: number): string {
    if (chapterNumber <= Math.max(1, Math.floor(totalChapters * 0.2))) return 'opening'
    if (chapterNumber >= Math.max(1, Math.ceil(totalChapters * 0.85))) return 'climax'
    if (chapterNumber >= Math.max(1, Math.ceil(totalChapters * 0.65))) return 'twist'
    return 'development'
  }

  private extractHook(chapterText: string): string | null {
    const normalized = chapterText.trim()
    if (!normalized) return null
    return normalized.slice(-120)
  }

  private asRecord(value: unknown): Record<string, any> | null {
    return value && typeof value === 'object' && !Array.isArray(value)
      ? value as Record<string, any>
      : null
  }

  private toNullableText(value: unknown): string | null {
    if (value === null || value === undefined) return null
    const text = String(value)
    return text.length > 0 ? text : null
  }

  private toNullableNumber(value: unknown): number | null {
    const num = Number(value)
    return Number.isFinite(num) ? num : null
  }

  private serializeKeyEvents(value: unknown): string | null {
    if (!Array.isArray(value)) {
      return null
    }

    const normalized = value
      .map((item) => String(item ?? '').trim())
      .filter((item) => item.length > 0)

    return normalized.length > 0 ? JSON.stringify(normalized) : null
  }
}
