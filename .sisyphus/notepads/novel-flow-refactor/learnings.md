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

## Context Version Control (Phase 1, Task 12)

### Implementation Summary
- Added `version: number` field to `WorkflowCheckpoint` interface in `runtime.ts`
- Updated `workflow_checkpoints` table schema with `version INTEGER NOT NULL DEFAULT 1` column
- Modified `createCheckpoint()` to auto-increment version based on `MAX(version)` per instance
- Added `validateVersionConsistency(instanceId, checkpointIds)` method to check version consistency across checkpoints
- Updated all checkpoint retrieval methods (`getLatestStableCheckpoint`, `getLatestStableCheckpointForNode`, `getCheckpointById`) to include version field
- Updated `WorkflowContextManager.ts` private methods to include version in returned checkpoints

### Key Design Decisions
- **Version Scope**: Version counter is per-instance, not global. Each workflow instance starts at version 1.
- **Auto-increment Logic**: Uses `SELECT COALESCE(MAX(version), 0)` to determine next version, ensuring correctness even with deletions.
- **Validation Logic**: `validateVersionConsistency` checks if all specified checkpoints have the same version. Different versions indicate potential branch execution.
- **Backward Compatibility**: Default version of 1 for existing rows (via `DEFAULT 1` in schema).

### Files Modified
- `backend/src/workflow/runtime.ts` - Added `version` to `WorkflowCheckpoint`
- `backend/src/workflow/WorkflowInstanceRepository.ts` - Schema, createCheckpoint, retrieval methods, validateVersionConsistency
- `backend/src/workflow/WorkflowContextManager.ts` - Updated private methods to include version

### Files Created
- `backend/tests/workflow/version-control.test.ts` - 14 tests covering version auto-increment, retrieval, consistency validation, and instance isolation

### Verification
- `bun test backend/tests/workflow/version-control.test.ts` - 14 pass ✓
- `bun test backend/tests/workflow/context-manager.test.ts` - 10 pass ✓
- `bun test backend/tests/workflow/` - 235 pass, 25 skip, 0 fail ✓
