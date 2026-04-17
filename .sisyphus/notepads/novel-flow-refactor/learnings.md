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
