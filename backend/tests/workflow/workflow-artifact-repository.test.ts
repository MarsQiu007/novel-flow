import { describe, expect, test, beforeEach } from 'bun:test'
import { Database } from 'bun:sqlite'
import { WorkflowArtifactRepository } from '../../src/workflow/WorkflowArtifactRepository'

describe('WorkflowArtifactRepository', () => {
  let db: Database
  let repo: WorkflowArtifactRepository

  beforeEach(() => {
    db = new Database(':memory:')
    db.exec(`
      CREATE TABLE IF NOT EXISTS novel_projects (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        genre TEXT NOT NULL,
        target_word_count_min INTEGER NOT NULL,
        target_word_count_max INTEGER NOT NULL,
        chapter_word_count_min INTEGER NOT NULL DEFAULT 2800,
        chapter_word_count_max INTEGER NOT NULL DEFAULT 4500,
        actual_word_count INTEGER NOT NULL,
        status TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      )
    `)
    db.exec(`
      CREATE TABLE IF NOT EXISTS outlines (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        project_id INTEGER NOT NULL,
        main_plot TEXT NOT NULL,
        world_setting TEXT NOT NULL,
        agent_type TEXT NOT NULL,
        volume_count INTEGER NOT NULL,
        total_chapters INTEGER NOT NULL,
        word_count INTEGER NOT NULL,
        quality_score INTEGER,
        generation_timestamp INTEGER NOT NULL
      )
    `)
    db.exec(`
      CREATE TABLE IF NOT EXISTS characters (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        project_id INTEGER NOT NULL,
        character_type TEXT NOT NULL,
        name TEXT NOT NULL,
        profile TEXT NOT NULL,
        relationships TEXT,
        growth_trajectory TEXT,
        quality_score INTEGER,
        generation_timestamp INTEGER NOT NULL
      )
    `)
    db.exec(`
      CREATE TABLE IF NOT EXISTS volumes (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        project_id INTEGER NOT NULL,
        volume_number INTEGER NOT NULL,
        name TEXT NOT NULL,
        target_word_count_min INTEGER NOT NULL,
        target_word_count_max INTEGER NOT NULL,
        actual_word_count INTEGER NOT NULL,
        chapter_count INTEGER NOT NULL,
        structure_opening INTEGER NOT NULL,
        structure_development INTEGER NOT NULL,
        structure_twist INTEGER NOT NULL,
        structure_climax INTEGER NOT NULL,
        status TEXT NOT NULL,
        created_at INTEGER NOT NULL
      )
    `)
    db.exec(`
      CREATE TABLE IF NOT EXISTS chapters (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        volume_id INTEGER NOT NULL,
        chapter_number INTEGER NOT NULL,
        name TEXT NOT NULL,
        summary TEXT,
        opening_style TEXT,
        key_events_json TEXT,
        target_word_count_min INTEGER NOT NULL,
        target_word_count_max INTEGER NOT NULL,
        actual_word_count INTEGER NOT NULL,
        phase TEXT NOT NULL,
        position_in_phase INTEGER NOT NULL,
        must_have_hook INTEGER NOT NULL,
        must_have_dialogue INTEGER NOT NULL,
        must_have_action INTEGER NOT NULL,
        status TEXT NOT NULL,
        created_at INTEGER NOT NULL
      )
    `)
    db.exec(`
      CREATE TABLE IF NOT EXISTS chapter_contents (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        chapter_id INTEGER NOT NULL,
        chapter_text TEXT NOT NULL,
        word_count INTEGER NOT NULL,
        agent_type TEXT NOT NULL,
        core_event TEXT,
        hook TEXT,
        has_dialogue INTEGER NOT NULL,
        iteration_count INTEGER NOT NULL,
        rollback_count INTEGER NOT NULL,
        quality_score INTEGER,
        generation_timestamp INTEGER NOT NULL
      )
    `)
    repo = new WorkflowArtifactRepository(db)
  })

  describe('upsertOutline', () => {
    test('inserts new outline', () => {
      const payload = {
        outline: '主线剧情内容',
        world_setting: '世界观设定内容',
        volume_count: 4,
        qualityScore: 85,
      }

      repo.upsertOutline(1, payload, 500000, 60)

      const row = db.prepare('SELECT * FROM outlines WHERE project_id = ?').get(1) as any
      expect(row).toBeDefined()
      expect(row.main_plot).toBe('主线剧情内容')
      expect(row.world_setting).toBe('世界观设定内容')
      expect(row.volume_count).toBe(4)
      expect(row.total_chapters).toBe(60)
    })

    test('replaces existing outline', () => {
      repo.upsertOutline(1, { outline: '旧内容', world_setting: '旧设定' }, 500000, 60)
      repo.upsertOutline(1, { outline: '新内容', world_setting: '新设定' }, 500000, 60)

      const rows = db.prepare('SELECT * FROM outlines WHERE project_id = ?').all(1) as any[]
      expect(rows.length).toBe(1)
      expect(rows[0].main_plot).toBe('新内容')
    })
  })

  describe('replaceCharacters', () => {
    test('inserts protagonists, main characters, supporting, and antagonists', () => {
      const payload = {
        protagonists: [
          { name: '林枫', profile: '主角简介' }
        ],
        main_characters: [
          { name: '师尊', profile: '导师简介', character_type: 'mentor' }
        ],
        supporting_characters: [
          { name: '小师妹', profile: '配角简介' }
        ],
        antagonists: [
          { name: '反派头目', profile: '反派简介' }
        ],
        relationships: '人物关系',
        qualityScore: 90,
      }

      repo.replaceCharacters(1, payload)

      const characters = db.prepare('SELECT * FROM characters WHERE project_id = ? ORDER BY character_type').all(1) as any[]
      expect(characters.length).toBe(4)
      
      const types = characters.map(c => c.character_type)
      expect(types).toContain('protagonist')
      expect(types).toContain('mentor')
      expect(types).toContain('supporting')
      expect(types).toContain('antagonist')
    })

    test('replaces existing characters', () => {
      repo.replaceCharacters(1, {
        protagonists: [{ name: '旧主角', profile: '旧简介' }],
        qualityScore: 80,
      })

      repo.replaceCharacters(1, {
        protagonists: [{ name: '新主角', profile: '新简介' }],
        antagonists: [{ name: '新反派', profile: '新简介' }],
        qualityScore: 85,
      })

      const characters = db.prepare('SELECT * FROM characters WHERE project_id = ?').all(1) as any[]
      expect(characters.length).toBe(2)
      expect(characters.find(c => c.character_type === 'protagonist')?.name).toBe('新主角')
    })
  })

  describe('saveChapterContent', () => {
    test('saves chapter content and updates word count', () => {
      db.exec(`INSERT INTO novel_projects (id, name, genre, target_word_count_min, target_word_count_max, chapter_word_count_min, chapter_word_count_max, actual_word_count, status, created_at, updated_at) VALUES (1, '测试项目', '玄幻', 100000, 120000, 2800, 4500, 0, 'in_progress', ${Date.now()}, ${Date.now()})`)
      db.exec(`INSERT INTO volumes (project_id, volume_number, name, target_word_count_min, target_word_count_max, actual_word_count, chapter_count, structure_opening, structure_development, structure_twist, structure_climax, status, created_at) VALUES (1, 1, '第一卷', 100000, 120000, 0, 15, 1, 1, 1, 1, 'planned', ${Date.now()})`)
      const volume = db.prepare('SELECT id FROM volumes WHERE project_id = 1').get() as any
      db.exec(`INSERT INTO chapters (volume_id, chapter_number, name, target_word_count_min, target_word_count_max, actual_word_count, phase, position_in_phase, must_have_hook, must_have_dialogue, must_have_action, status, created_at) VALUES (${volume.id}, 1, '第一章', 3000, 4000, 0, 'opening', 1, 1, 1, 0, 'planned', ${Date.now()})`)
      const chapter = db.prepare('SELECT id FROM chapters WHERE volume_id = ?').get(volume.id) as any

      const payload = {
        chapter_text: '这是第一章的正文内容，共有一百多字。',
        word_count: 18,
        qualityScore: 88,
      }

      repo.saveChapterContent(1, 1, 1, payload)

      const content = db.prepare('SELECT * FROM chapter_contents WHERE chapter_id = ?').get(chapter.id) as any
      expect(content).toBeDefined()
      expect(content.word_count).toBe(18)
      expect(content.quality_score).toBe(88)

      const updatedChapter = db.prepare('SELECT * FROM chapters WHERE id = ?').get(chapter.id) as any
      expect(updatedChapter.status).toBe('completed')
      expect(updatedChapter.actual_word_count).toBe(18)
    })
  })

  describe('replaceChapters', () => {
    test('uses project-level chapter word count range when chapter range is not explicit', () => {
      db.exec(`INSERT INTO volumes (project_id, volume_number, name, target_word_count_min, target_word_count_max, actual_word_count, chapter_count, structure_opening, structure_development, structure_twist, structure_climax, status, created_at) VALUES (1, 1, '第一卷', 100000, 120000, 0, 2, 1, 1, 1, 1, 'planned', ${Date.now()})`)

      repo.replaceChapters(1, 1, {
        total_word_count: 8000,
        chapters: [
          { chapter_number: 1, title: '第一章', word_count: 1000 },
          { chapter_number: 2, title: '第二章', word_count: 7000 },
        ],
      }, {
        min: 2800,
        max: 4500,
      })

      const chapters = db.prepare('SELECT chapter_number, target_word_count_min, target_word_count_max FROM chapters ORDER BY chapter_number ASC').all() as Array<{ chapter_number: number; target_word_count_min: number; target_word_count_max: number }>
      expect(chapters).toEqual([
        { chapter_number: 1, target_word_count_min: 2800, target_word_count_max: 4500 },
        { chapter_number: 2, target_word_count_min: 2800, target_word_count_max: 4500 },
      ])
    })

    test('persists chapter summary and key events from outline payload', () => {
      db.exec(`INSERT INTO volumes (project_id, volume_number, name, target_word_count_min, target_word_count_max, actual_word_count, chapter_count, structure_opening, structure_development, structure_twist, structure_climax, status, created_at) VALUES (1, 1, '第一卷', 100000, 120000, 0, 1, 1, 1, 1, 1, 'planned', ${Date.now()})`)

      repo.replaceChapters(1, 1, {
        total_word_count: 4000,
        chapters: [
          {
            chapter_number: 1,
            title: '第一章',
            summary: '主角第一次看到异象',
            opening_style: 'action_hook',
            key_events: ['异象出现', '主角决定追查'],
          },
        ],
      })

      const chapter = db.prepare('SELECT summary, opening_style, key_events_json FROM chapters WHERE chapter_number = 1').get() as {
        summary: string | null
        opening_style: string | null
        key_events_json: string | null
      }

      expect(chapter.summary).toBe('主角第一次看到异象')
      expect(chapter.opening_style).toBe('action_hook')
      expect(chapter.key_events_json).toBe(JSON.stringify(['异象出现', '主角决定追查']))
    })
  })
})
