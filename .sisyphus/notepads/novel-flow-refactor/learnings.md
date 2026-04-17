## WorkflowEngine Test Deprecation (Phase 1, Task 10)

### Test File Status
- `backend/tests/workflow/workflow-engine.test.ts` - Marked as LEGACY/SKIPPED
- 23 tests in this file now skipped via `describe.skip()`
- File preserved for historical reference only

### Deprecation Pattern
- Added `⚠️ LEGACY TEST - DEPRECATED` comment at file top
- Commented out WorkflowEngine import with LEGACY note
- Changed `describe('WorkflowEngine'` to `describe.skip('WorkflowEngine - LEGACY (DEPRECATED)'`
- Preserved all test code for future reference

### Verification
- `grep "skip" backend/tests/workflow/workflow-engine.test.ts` shows line 17 with describe.skip ✓
- `bun test backend/tests/workflow/` shows 25 skip (includes our 23 LEGACY tests + 2 others) ✓
- All non-LEGACY tests continue to run (209 pass) ✓

### Notes
- WorkflowEngine.ts was deleted in Task 8
- Test file references the deleted class, would fail if executed
- Marking as skip preserves test history without breaking test suite
- 2 pre-existing test failures in other files unrelated to this task

## WorkflowContextManager (Phase 1, Task 11)

### Implementation Summary
- Created `backend/src/workflow/WorkflowContextManager.ts`
- Implements `getConsistentContext(nodeId, instanceId)` - returns version-consistent context
- Implements `validateContextVersion(checkpoints)` - validates checkpoint version consistency
- Integrated into `WorkflowOrchestrator.ts` replacing independent checkpoint fetching in `prepareNodeInput`

### Key Design Decisions
- **Checkpoint Dependencies**: Defined static `CHECKPOINT_DEPENDENCIES` map showing which nodes depend on which checkpoints
  - Node A: [] (no dependencies)
  - Node B: ['A']
  - Node C: ['A']
  - Node D: ['A', 'B', 'C']
  - Node E: ['A', 'C', 'D']
  - Node F/G/H: ['A', 'C', 'D', 'E']
- **Version Validation Rules**:
  - ID跨度 > 10: warns about potential inconsistency
  - Time span > 30 minutes: warns about stale context
  - Duplicate node versions: warns about multiple checkpoint versions
- **Warning System**: Logs warnings to console when version inconsistency detected, but doesn't block execution

### Gotchas
- `WorkflowInstanceRepository.createCheckpoint` ignores `createdAt` parameter and always uses `Date.now()` - tests must use `validateContextVersion` directly with simulated checkpoints for time-based tests
- Variable name in `prepareNodeInput` is `nodeId`, not `currentNodeId` - easy typo to make

### Verification
- `bun test backend/tests/workflow/context-manager.test.ts` - 10 pass ✓
- `bun test backend/tests/workflow/workflow-orchestrator.test.ts` - 12 pass ✓
- `grep "WorkflowContextManager" backend/src/workflow/WorkflowOrchestrator.ts` - 4 matches ✓
