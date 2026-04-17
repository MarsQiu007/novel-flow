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
