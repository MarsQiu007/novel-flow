import { beforeEach, describe, expect, test } from 'bun:test'
import { Database } from 'bun:sqlite'
import initializeDatabase from '../../src/database'
import { WorkflowContextManager } from '../../src/workflow/WorkflowContextManager'
import { WorkflowInstanceRepository } from '../../src/workflow/WorkflowInstanceRepository'

describe('WorkflowContextManager', () => {
  let db: Database
  let contextManager: WorkflowContextManager
  let instanceRepository: WorkflowInstanceRepository

  beforeEach(() => {
    db = initializeDatabase(':memory:')
    contextManager = new WorkflowContextManager(db)
    instanceRepository = new WorkflowInstanceRepository(db)
    instanceRepository.ensureTables()
  })

  describe('getConsistentContext', () => {
    test('returns null checkpoints when none exist', () => {
      const context = contextManager.getConsistentContext('A', 1)

      expect(context.outlineCheckpoint).toBeNull()
      expect(context.characterCheckpoint).toBeNull()
      expect(context.volumeCheckpoint).toBeNull()
      expect(context.chapterCheckpoint).toBeNull()
      expect(context.latestCheckpoint).toBeNull()
      expect(context.versionConsistent).toBe(true)
      expect(context.versionIssues).toEqual([])
    })

    test('returns checkpoints for all nodes when they exist', () => {
      const instanceId = createTestInstance(db)

      createCheckpoint(db, instanceId, 'A', { outline: 'test outline' })
      createCheckpoint(db, instanceId, 'C', { characters: ['char1'] })
      createCheckpoint(db, instanceId, 'D', { volumes: [{ volume_number: 1 }] })
      createCheckpoint(db, instanceId, 'E', { chapters: [{ chapter_number: 1 }] })

      const context = contextManager.getConsistentContext('H', instanceId)

      expect(context.outlineCheckpoint).not.toBeNull()
      expect(context.outlineCheckpoint?.nodeId).toBe('A')
      expect(context.characterCheckpoint).not.toBeNull()
      expect(context.characterCheckpoint?.nodeId).toBe('C')
      expect(context.volumeCheckpoint).not.toBeNull()
      expect(context.volumeCheckpoint?.nodeId).toBe('D')
      expect(context.chapterCheckpoint).not.toBeNull()
      expect(context.chapterCheckpoint?.nodeId).toBe('E')
      expect(context.latestCheckpoint).not.toBeNull()
    })

    test('detects version inconsistency when checkpoints are far apart', () => {
      const instanceId = createTestInstance(db)

      createCheckpoint(db, instanceId, 'A', { outline: 'old outline' })
      createCheckpoint(db, instanceId, 'C', { characters: ['char1'] })
      createCheckpoint(db, instanceId, 'D', { volumes: [] })
      createCheckpoint(db, instanceId, 'E', { chapters: [] })

      // Simulate checkpoints with large time span for validation test
      const oneHourAgo = Date.now() - 60 * 60 * 1000
      const simulatedCheckpoints = [
        { id: 1, nodeId: 'A' as const, stable: true, artifact: {}, inputSnapshot: {}, contextSnapshot: {}, createdAt: oneHourAgo },
        { id: 2, nodeId: 'C' as const, stable: true, artifact: {}, inputSnapshot: {}, contextSnapshot: {}, createdAt: Date.now() },
      ]

      const result = contextManager.validateContextVersion(simulatedCheckpoints)

      expect(result.consistent).toBe(false)
      expect(result.issues.some(i => i.includes('时间跨度过大'))).toBe(true)
    })

    test('returns consistent context for node A with no dependencies', () => {
      const instanceId = createTestInstance(db)
      createCheckpoint(db, instanceId, 'A', { outline: 'test' })

      const context = contextManager.getConsistentContext('A', instanceId)

      expect(context.versionConsistent).toBe(true)
    })

    test('returns consistent context when checkpoints are close together', () => {
      const instanceId = createTestInstance(db)

      createCheckpoint(db, instanceId, 'A', { outline: 'outline' }, 1000)
      createCheckpoint(db, instanceId, 'C', { characters: [] }, 1100)
      createCheckpoint(db, instanceId, 'D', { volumes: [] }, 1200)
      createCheckpoint(db, instanceId, 'E', { chapters: [] }, 1300)

      const context = contextManager.getConsistentContext('H', instanceId)

      expect(context.versionConsistent).toBe(true)
      expect(context.versionIssues).toEqual([])
    })
  })

  describe('validateContextVersion', () => {
    test('returns consistent for empty checkpoints', () => {
      const result = contextManager.validateContextVersion([])

      expect(result.consistent).toBe(true)
      expect(result.issues).toEqual([])
    })

    test('returns consistent for single checkpoint', () => {
      const checkpoint = createCheckpointObject(1, 'A', 1000)
      const result = contextManager.validateContextVersion([checkpoint])

      expect(result.consistent).toBe(true)
      expect(result.issues).toEqual([])
    })

    test('detects large ID跨度', () => {
      const checkpoints = [
        createCheckpointObject(1, 'A', 1000),
        createCheckpointObject(50, 'C', 1100),
      ]

      const result = contextManager.validateContextVersion(checkpoints)

      expect(result.consistent).toBe(false)
      expect(result.issues.some(i => i.includes('版本跨度过大'))).toBe(true)
    })

    test('detects large time span', () => {
      const oneHourAgo = Date.now() - 60 * 60 * 1000
      const checkpoints = [
        createCheckpointObject(1, 'A', oneHourAgo),
        createCheckpointObject(2, 'C', Date.now()),
      ]

      const result = contextManager.validateContextVersion(checkpoints)

      expect(result.consistent).toBe(false)
      expect(result.issues.some(i => i.includes('时间跨度过大'))).toBe(true)
    })

    test('passes for checkpoints within acceptable range', () => {
      const now = Date.now()
      const checkpoints = [
        createCheckpointObject(1, 'A', now - 1000),
        createCheckpointObject(2, 'C', now - 500),
        createCheckpointObject(3, 'D', now),
      ]

      const result = contextManager.validateContextVersion(checkpoints)

      expect(result.consistent).toBe(true)
      expect(result.issues).toEqual([])
    })
  })
})

function createTestInstance(db: Database): number {
  const instanceRepository = new WorkflowInstanceRepository(db)
  const instance = instanceRepository.createInstance(
    1,
    'test-definition',
    1,
    'A',
    {
      initialInput: {
        projectId: 1,
        userInput: 'test',
        genre: 'fantasy',
        targetWordCount: 100000,
        chapterCount: 10,
      },
      totalVolumes: 1,
      chaptersPerVolume: 10,
      totalChaptersTarget: 10,
      totalChaptersGenerated: 0,
      currentVolumeNumber: 1,
      currentChapterNumber: 1,
      currentVolumeChapterTarget: 10,
    }
  )
  return instance.id
}

function createCheckpoint(
  db: Database,
  instanceId: number,
  nodeId: 'A' | 'C' | 'D' | 'E',
  artifact: Record<string, unknown>,
  createdAt?: number,
) {
  const instanceRepository = new WorkflowInstanceRepository(db)
  return instanceRepository.createCheckpoint(instanceId, {
    nodeId,
    stable: true,
    artifact,
    inputSnapshot: {},
    contextSnapshot: {},
    createdAt: createdAt ?? Date.now(),
  })
}

function createCheckpointObject(
  id: number,
  nodeId: 'A' | 'C' | 'D' | 'E',
  createdAt: number,
) {
  return {
    id,
    nodeId,
    stable: true,
    artifact: {},
    inputSnapshot: {},
    contextSnapshot: {},
    createdAt,
  }
}
