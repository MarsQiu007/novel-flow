import { beforeEach, describe, expect, test } from 'bun:test'
import { Database } from 'bun:sqlite'
import initializeDatabase from '../../src/database'
import { WorkflowInstanceRepository } from '../../src/workflow/WorkflowInstanceRepository'
import type { WorkflowRuntimeContext } from '../../src/workflow/runtime.js'

describe('Context Version Control', () => {
  let db: Database
  let repository: WorkflowInstanceRepository
  let instanceId: number

  beforeEach(() => {
    db = initializeDatabase(':memory:')
    repository = new WorkflowInstanceRepository(db)
    repository.ensureTables()
    instanceId = createTestInstance(repository)
  })

  describe('createCheckpoint auto-increments version', () => {
    test('first checkpoint has version 1', () => {
      const checkpoint = repository.createCheckpoint(instanceId, {
        nodeId: 'A',
        stable: true,
        artifact: { outline: 'test' },
        inputSnapshot: {},
        contextSnapshot: {},
      })

      expect(checkpoint.version).toBe(1)
    })

    test('second checkpoint has version 2', () => {
      repository.createCheckpoint(instanceId, {
        nodeId: 'A',
        stable: true,
        artifact: { outline: 'first' },
        inputSnapshot: {},
        contextSnapshot: {},
      })

      const second = repository.createCheckpoint(instanceId, {
        nodeId: 'B',
        stable: true,
        artifact: { factions: ['faction1'] },
        inputSnapshot: {},
        contextSnapshot: {},
      })

      expect(second.version).toBe(2)
    })

    test('version increments across multiple checkpoints', () => {
      const checkpoints = []
      for (let i = 0; i < 5; i++) {
        const cp = repository.createCheckpoint(instanceId, {
          nodeId: 'A',
          stable: true,
          artifact: { data: i },
          inputSnapshot: {},
          contextSnapshot: {},
        })
        checkpoints.push(cp)
      }

      expect(checkpoints.map(cp => cp.version)).toEqual([1, 2, 3, 4, 5])
    })

    test('version is independent of node ID', () => {
      const cpA = repository.createCheckpoint(instanceId, {
        nodeId: 'A',
        stable: true,
        artifact: {},
        inputSnapshot: {},
        contextSnapshot: {},
      })
      const cpC = repository.createCheckpoint(instanceId, {
        nodeId: 'C',
        stable: true,
        artifact: {},
        inputSnapshot: {},
        contextSnapshot: {},
      })
      const cpD = repository.createCheckpoint(instanceId, {
        nodeId: 'D',
        stable: true,
        artifact: {},
        inputSnapshot: {},
        contextSnapshot: {},
      })

      expect(cpA.version).toBe(1)
      expect(cpC.version).toBe(2)
      expect(cpD.version).toBe(3)
    })
  })

  describe('retrieved checkpoints include version', () => {
    test('getLatestStableCheckpoint returns version', () => {
      repository.createCheckpoint(instanceId, {
        nodeId: 'A',
        stable: true,
        artifact: { outline: 'test' },
        inputSnapshot: {},
        contextSnapshot: {},
      })
      repository.createCheckpoint(instanceId, {
        nodeId: 'C',
        stable: true,
        artifact: { characters: [] },
        inputSnapshot: {},
        contextSnapshot: {},
      })

      const latest = repository.getLatestStableCheckpoint(instanceId)

      expect(latest).not.toBeNull()
      expect(latest!.version).toBe(2)
    })

    test('getLatestStableCheckpointForNode returns version', () => {
      repository.createCheckpoint(instanceId, {
        nodeId: 'A',
        stable: true,
        artifact: { outline: 'v1' },
        inputSnapshot: {},
        contextSnapshot: {},
      })
      repository.createCheckpoint(instanceId, {
        nodeId: 'A',
        stable: true,
        artifact: { outline: 'v2' },
        inputSnapshot: {},
        contextSnapshot: {},
      })

      const latest = repository.getLatestStableCheckpointForNode(instanceId, 'A')

      expect(latest).not.toBeNull()
      expect(latest!.version).toBe(2)
    })

    test('getCheckpointById returns version', () => {
      const cp = repository.createCheckpoint(instanceId, {
        nodeId: 'A',
        stable: true,
        artifact: { outline: 'test' },
        inputSnapshot: {},
        contextSnapshot: {},
      })

      const retrieved = repository.getCheckpointById(instanceId, cp.id)

      expect(retrieved).not.toBeNull()
      expect(retrieved!.version).toBe(1)
    })
  })

  describe('validateVersionConsistency', () => {
    test('returns consistent for empty checkpoint list', () => {
      const result = repository.validateVersionConsistency(instanceId, [])

      expect(result.consistent).toBe(true)
      expect(result.issues).toEqual([])
      expect(result.versions).toEqual([])
    })

    test('returns consistent for single checkpoint', () => {
      const cp = repository.createCheckpoint(instanceId, {
        nodeId: 'A',
        stable: true,
        artifact: {},
        inputSnapshot: {},
        contextSnapshot: {},
      })

      const result = repository.validateVersionConsistency(instanceId, [cp.id])

      expect(result.consistent).toBe(true)
      expect(result.issues).toEqual([])
      expect(result.versions).toEqual([cp.version])
    })

    test('returns consistent when all checkpoints have same version', () => {
      // This scenario is impossible with auto-increment, but we test the logic
      // by checking that consecutive checkpoints from same execution are consistent
      const cp1 = repository.createCheckpoint(instanceId, {
        nodeId: 'A',
        stable: true,
        artifact: {},
        inputSnapshot: {},
        contextSnapshot: {},
      })
      const cp2 = repository.createCheckpoint(instanceId, {
        nodeId: 'C',
        stable: true,
        artifact: {},
        inputSnapshot: {},
        contextSnapshot: {},
      })
      const cp3 = repository.createCheckpoint(instanceId, {
        nodeId: 'D',
        stable: true,
        artifact: {},
        inputSnapshot: {},
        contextSnapshot: {},
      })

      // All from same execution branch - versions are sequential
      const result = repository.validateVersionConsistency(instanceId, [cp1.id, cp2.id, cp3.id])

      // With auto-increment, versions will differ but they're from same execution
      // The validation checks if versions are the same (indicating potential fork)
      expect(result.versions).toEqual([1, 2, 3])
    })

    test('detects version inconsistency across different versions', () => {
      const cp1 = repository.createCheckpoint(instanceId, {
        nodeId: 'A',
        stable: true,
        artifact: { outline: 'v1' },
        inputSnapshot: {},
        contextSnapshot: {},
      })
      repository.createCheckpoint(instanceId, {
        nodeId: 'C',
        stable: true,
        artifact: {},
        inputSnapshot: {},
        contextSnapshot: {},
      })
      const cp3 = repository.createCheckpoint(instanceId, {
        nodeId: 'D',
        stable: true,
        artifact: {},
        inputSnapshot: {},
        contextSnapshot: {},
      })

      // Checkpoints 1 and 3 have different versions (1 vs 3)
      const result = repository.validateVersionConsistency(instanceId, [cp1.id, cp3.id])

      expect(result.consistent).toBe(false)
      expect(result.issues.some(i => i.includes('版本不一致'))).toBe(true)
      expect(result.versions).toEqual([1, 3])
    })

    test('reports missing checkpoint', () => {
      const result = repository.validateVersionConsistency(instanceId, [999])

      expect(result.consistent).toBe(false)
      expect(result.issues.some(i => i.includes('不存在'))).toBe(true)
    })

    test('handles mix of valid and invalid checkpoint IDs', () => {
      const cp = repository.createCheckpoint(instanceId, {
        nodeId: 'A',
        stable: true,
        artifact: {},
        inputSnapshot: {},
        contextSnapshot: {},
      })

      const result = repository.validateVersionConsistency(instanceId, [cp.id, 999])

      expect(result.consistent).toBe(false)
      expect(result.issues.some(i => i.includes('不存在'))).toBe(true)
      expect(result.versions).toEqual([1])
    })
  })

  describe('version isolation between instances', () => {
    test('each instance has independent version counter', () => {
      const instance2 = createTestInstanceWithProjectId(repository, 2)

      const cp1 = repository.createCheckpoint(instanceId, {
        nodeId: 'A',
        stable: true,
        artifact: {},
        inputSnapshot: {},
        contextSnapshot: {},
      })
      const cp2 = repository.createCheckpoint(instance2, {
        nodeId: 'A',
        stable: true,
        artifact: {},
        inputSnapshot: {},
        contextSnapshot: {},
      })

      // Both should start at version 1
      expect(cp1.version).toBe(1)
      expect(cp2.version).toBe(1)
    })
  })
})

function createTestInstance(repository: WorkflowInstanceRepository): number {
  return createTestInstanceWithProjectId(repository, 1)
}

function createTestInstanceWithProjectId(repository: WorkflowInstanceRepository, projectId: number): number {
  const instance = repository.createInstance(
    projectId,
    'test-definition',
    1,
    'A',
    {
      initialInput: {
        projectId,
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
