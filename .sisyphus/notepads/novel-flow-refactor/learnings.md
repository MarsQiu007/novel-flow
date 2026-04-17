# Learnings - Novel Flow Refactor

## WorkflowOrchestrator Characterization Tests (Phase 0, Task 1)

### Test Patterns
- Helper functions (`createTestInstance`, `createTestInstanceWithCheckpoint`) must accept `orchestrator` as a parameter since it's scoped to `beforeEach`
- `WorkflowOrchestrator.runningProjectIds` is a static Set that persists across tests - must clear in `beforeEach` to avoid cross-test pollution
- `pause()`, `resume()`, `patch()` are async methods - tests must `await` them
- When testing duplicate instance rejection, need to both clear `runningProjectIds` AND set instance status to non-running to hit the correct error branch

### Key Implementation Details
- `getNextNode` routing: A→B→C→D→E→F→G→H, then H→E (chapter loop) or H→D (volume transition)
- Volume transition detected when `currentChapterNumber === 1 && totalChaptersGenerated > 0 && currentVolumeNumber > 1`
- `advanceWorkflowContext` for node H: increments `totalChaptersGenerated`, then either transitions volume or increments chapter
- When `finishedCurrentVolume=true` but `hasMoreChapters=false` (final chapter of final volume), neither branch executes - chapter number stays unchanged
- `JudgeGateway` thresholds: >=80 pass, >=70 retry, <70 rollback
- `prepareNodeInput` pulls artifacts from checkpoints: outline for C/D, volume for E, checkpoint+loopContext for E-H

### Database Fixtures
- Use `initializeDatabase(':memory:')` for isolated test databases
- Seed projects with all required columns including `chapter_word_count_min/max`
- Volumes require `project_id`, `volume_number`, `name`, word counts, `chapter_count`, structure flags
- Chapters require `volume_id`, `chapter_number`, `name`, word counts, phase flags
- Chapter contents require `chapter_id`, `chapter_text`, `word_count`

## Performance Baseline Measurement (Phase 0, Task 2)

### Benchmark Script Design
- Script location: `backend/scripts/benchmark-workflow.ts`
- Uses mock mode to avoid real LLM API calls
- Simulates node execution times based on expected complexity
- Measures: startup time, per-node time, memory usage, WebSocket messages

### Key Findings (Mock Mode)
- Workflow startup: ~1-2ms (in-memory DB)
- Node execution (simulated): 100-250ms per node
- Memory usage: ~4MB peak (minimal for test run)
- WebSocket messages: ~16 per workflow (2 per node: start + complete)

### Database Setup for Benchmarks
- Must initialize both `workflow_instances` and `novel_projects` tables
- Clear `WorkflowOrchestrator.runningProjectIds` static Set between iterations
- Use `INSERT OR REPLACE` for project seeding to avoid duplicate key errors

### Performance Notes
- Real API latency will add 1-5 seconds per node
- File-based SQLite will be slower than in-memory
- Memory scales with project size (chapter count, content length)

## QualitySupervisorAgent Hardcoded Bug Fix (Phase 1, Task 4)

### Problem
- Lines 170-192 in quality_supervisor_agent.py had hardcoded quality_score: 75
- LLM response was not parsed - all dimension scores fixed at 15×5=75
- StepExecutor.ts had fallback: qualityScore || 75 masking the issue

### Solution Pattern (Following reader_agent.py)
- Added import re at module top
- Implemented _parse_quality_response() method with regex-based extraction
- Score patterns support both Chinese and English labels:
  - 完整性/completeness, 逻辑性/logic, 语言质量/language
  - 类型符合度/genre_fit, 目标达成度/goal_achievement
  - 质量评分/总分/quality_score for total score
- Regex pattern: rf"{re.escape(label)}\s*[:：]\s*(\d{{1,3}})" handles various formats
- Implemented _parse_suggestions() method to extract improvement suggestions
- Fallback: if no total score parsed, calculate as sum of dimension scores

### TypeScript Fix
- Changed: qualityScore: output.qualityScore || 75
- To: qualityScore: output.qualityScore ?? 0
- Now uses actual parsed value or 0 (not masked as 75)

### Test Coverage
- Added 5 new test cases verifying parsing with variable scores
- Tests verify quality_score != 75 (not hardcoded)
- Tests cover Chinese labels, English labels, mixed formats
- Tests verify fallback to calculated score when total not provided

### Verification
- grep "quality_score = 75" returns no matches ✓
- grep "qualityScore || 75" returns no matches ✓
- Python syntax validation passed ✓

## JudgeGateway Multi-Dimensional Evaluation (Phase 1, Task 7)

### Implementation Pattern
- Added 4 dimensions: quality_score, consistency_score, originality_score, readability_score
- Default weights: quality: 40%, consistency: 30%, originality: 20%, readability: 10%
- Composite score formula: `quality*0.4 + consistency*0.3 + originality*0.2 + readability*0.1`
- Pass threshold: composite >= 85 (upgraded from single dimension >= 80)
- Retry threshold: composite >= 70
- Rollback: composite < 70

### Backward Compatibility
- Legacy `qualityScore` field still supported
- Auto-detects when multi-dimensional scores not provided
- Falls back to legacy evaluation mode for single-score payloads
- Multi-dimensional scores take priority when both present

### Type Exports
- `DimensionWeights`: Interface for weight configuration
- `MultiDimensionalScores`: Interface for score structure
- `evaluate()` method accepts optional `weights` parameter for customization

### Test Coverage (19 tests)
- Weighted composite score calculation
- Pass/retry/rollback thresholds
- Weak dimension identification
- Revision notes generation
- Custom weights support
- Legacy qualityScore compatibility
- Edge cases (null payload, missing scores, rollback targets)
- Score extraction with invalid values

### Verification
- `bun test backend/tests/workflow/judge-gateway.test.ts` - 19 pass ✓
- `grep "PASS_THRESHOLD" backend/src/workflow/JudgeGateway.ts` shows `= 85` ✓

## WorkflowEngine LEGACY Deletion (Phase 1, Task 8)

### Files Deleted
- `backend/src/workflow/WorkflowEngine.ts` (232 lines) - LEGACY architecture, not used in production

### Files Modified
- None required - StepExecutor.ts had no WorkflowEngine imports

### Verification
- `ls backend/src/workflow/WorkflowEngine.ts` - File does not exist ✓
- `grep -r "WorkflowEngine" backend/src/routes/` - No matches ✓
- `grep -r "import.*WorkflowEngine" backend/src/workflow/` - No imports found ✓
- WorkflowBroadcaster.ts retained (used by WorkflowOrchestrator) ✓

### Notes
- WorkflowEngine was only referenced in its own file
- No production code depended on WorkflowEngine
- Test file references (workflow-engine.test.ts) handled in Task 10
- One pre-existing test failure in step-executor.test.ts unrelated to this deletion

## Database Backup Script for LEGACY Tables (Phase 1, Task 9)

### Script Location
- `backend/scripts/backup-legacy-tables.ts`

### Implementation Pattern
- Uses `bun:sqlite` Database with readonly mode for safe backup
- Checks table existence via `sqlite_master` before attempting export
- Exports data as SQL INSERT statements for easy restoration
- Generates timestamped backup files: `backups/legacy-tables-{timestamp}.sql`
- Handles missing database gracefully with informative error message

### Key Functions
- `tableExists(db, tableName)`: Check if table exists in database
- `exportTableToSQL(db, tableName)`: Convert table rows to INSERT statements
- `backupLegacyTables()`: Main backup orchestration function

### Database Path Resolution
1. `DATABASE_PATH` environment variable (if set)
2. Default: `./data/novel-flow.db` relative to project root

### Backup Log
- Location: `.sisyphus/drafts/backup-log.md`
- Records backup history with timestamps, file paths, and row counts

### Usage
```bash
bun run backend/scripts/backup-legacy-tables.ts
```

### Verification
- Script runs successfully ✓
- Backup file created in `backups/` directory ✓
- Backup log updated in `.sisyphus/drafts/backup-log.md` ✓
