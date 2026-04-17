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

## Quality Detection Nodes I-M Integration (Phase 1, Task 13)

### Implementation Summary
Added 5 quality detection nodes (I-M) to extend the workflow from 8 nodes to 13 nodes:
- **I**: PlotOptimizationAgent
- **J**: StyleConsistencyAgent
- **K**: CharacterConsistencyAgent
- **L**: PolishAgent
- **M**: FinalApprovalAgent

### Workflow Flow
```
A → B → C → D → E → F → G → H → I → J → K → L → M → (E or D)
                                              ↑
                                              └─ loops back to E (next chapter) or D (new volume)
```

### Files Modified
- `backend/src/workflow/AgentGateway.ts` - Added I-M to NODE_TO_AGENT mapping, updated getNodeDefinition to calculate rollback targets dynamically
- `backend/src/workflow/runtime.ts` - Extended WorkflowNodeId type, added I-M nodes to STANDARD_WORKFLOW_DEFINITION, updated loop definitions
- `backend/src/workflow/WorkflowOrchestrator.ts` - Updated getNextNode (H→I→J→K→L→M flow), isWorkflowCompleted (checks M), calculateProgress/calculateStep (13 nodes)
- `backend/tests/workflow/workflow-orchestrator.test.ts` - Updated tests to reflect new flow after M
- `backend/tests/workflow/workflow-orchestrator-characterization.test.ts` - Updated progress calculations (13 nodes), step numbers, completion checks

### Key Design Decisions
- **Sequential Quality Gates**: Each quality node (I-M) runs sequentially after content generation (H)
- **Cumulative Rollback**: Each node can rollback to all previous nodes (M can rollback to A-L)
- **Loop Integration**: Quality nodes are part of both chapter_loop and volume_loop
- **Completion Check**: Workflow completes only after M node with all chapters generated
- **Progress Calculation**: 13 nodes, each representing ~7.7% progress (A=8%, M=100%)

### Test Updates
- Progress percentages: A(8%), B(15%), C(23%), D(31%), E(38%), F(46%), G(54%), H(62%), I(69%), J(77%), K(85%), L(92%), M(100%)
- Step numbers: 1-13
- Loop tests updated: E→H→I→J→K→L→M→E pattern
- Completion tests: Check node M instead of H

### Verification
- `grep "I:.*PlotOptimizationAgent" backend/src/workflow/AgentGateway.ts` ✓
- `grep "id: 'I'" backend/src/workflow/runtime.ts` ✓
- `bun test backend/tests/workflow/` - 235 pass, 25 skip, 0 fail ✓

## OriginalityDetectionAgent (Phase 2, Task 14)

### Implementation Summary
Created `agents/src/agents/originality_detection_agent.py` with three detection dimensions:
1. **AI 套路检测** - 20 regex patterns for common AI-generated cliches (e.g., "命运的齿轮开始转动", "心中涌起...感动", "仿佛看到了星辰大海")
2. **模板化表达检测** - 7 template patterns + sentence structure variance analysis (e.g., "有的...有的...有的", "不仅...而且...")
3. **情节模式重复检测** - 10 web novel trope categories (退婚流, 升级流, 废柴逆袭, 系统流, etc.)

### Key Design Decisions
- **Rule-based detection** - No LLM required for core detection, uses regex pattern matching
- **Composite scoring** - Weighted: AI cliches 40%, template expressions 35%, plot tropes 25%
- **Threshold**: 80% (matches chinese-quality-metrics.md spec)
- **Density-based scoring** - Patterns per 1000 chars, not just raw count
- **Sentence structure variance** - Uses std dev of sentence lengths (CRIE-aligned, optimal 5-15)

### Files Created
- `agents/src/agents/originality_detection_agent.py` - Agent implementation
- `agents/tests/test_originality_agent.py` - 16 unit tests

### Verification
- `pytest agents/tests/test_originality_agent.py -v` - 16 pass ✓
- Covers: initialization, high originality, AI cliches, templates, plot tropes, missing content, empty content, model config, validation, fallback, direct method tests, threshold check, pattern structure

## CrossChapterHomogeneityAgent (Phase 2, Task 15)

### Implementation Summary
Created `agents/src/agents/cross_chapter_homogeneity_agent.py` with three detection dimensions for cross-chapter homogeneity across the ENTIRE book (not just adjacent chapters):
1. **情节重复检测** - Text similarity via Jaccard shingles across ALL chapter pairs, conflict pattern repetition, plot progression pattern repetition
2. **人物设定重复** - Character behavior pattern repetition, character description similarity, shared character detection
3. **世界观设定重复** - World setting pattern repetition (等级体系, 地理设定, etc.), scene description template repetition, setting text similarity

### Key Design Decisions
- **Full book range detection** - Uses `itertools.combinations` to compare ALL chapter pairs, not just adjacent ones
- **Rule-based detection** - No LLM required, uses keyword matching and shingle-based text similarity
- **Composite scoring** - Weighted: plot repetition 40%, character repetition 35%, setting repetition 25%
- **Threshold**: 65 (homogeneity_score < 65 passes, meaning low homogeneity is good)
- **Scoring direction**: homogeneity_score 0-100, higher = MORE homogeneous (more repetitive = worse)
- **quality_score** = 100 - homogeneity_score (inverse relationship)

### Detection Patterns
- **Conflict patterns**: 战斗冲突, 谈判冲突, 智斗冲突, 情感冲突, 权力冲突
- **Plot progression**: 升级突破, 发现秘密, 遭遇危机, 获得机缘, 关系变化
- **World settings**: 等级体系, 地理设定, 组织势力, 力量体系, 规则说明
- **Scene descriptions**: 5 regex patterns for common scene description templates
- **Character behaviors**: 冷笑, 震惊, 愤怒, 沉思, 微笑

### Files Created
- `agents/src/agents/cross_chapter_homogeneity_agent.py` - Agent implementation
- `agents/tests/test_cross_chapter_homogeneity_agent.py` - 28 unit tests

### Gotchas
- **Windows encoding issue**: The Write tool corrupts Chinese characters on Windows. Must use Python scripts with explicit `encoding='utf-8'` to write files with Chinese content.
- **Threshold logic**: `passes_threshold` is True when homogeneity_score < 65 (low homogeneity = good), NOT >= 65
- **Escape sequences**: Avoid `\.` in string literals; use raw strings or escape properly to prevent SyntaxWarning

### Verification
- `pytest agents/tests/test_cross_chapter_homogeneity_agent.py -v` - 28 pass ✓
- Covers: initialization, low/high homogeneity, missing/empty chapters, single chapter, model config, conflict/setting/behavior pattern detection, validation (7 cases), fallback, jaccard similarity, shingles, normalize text, score calculation, threshold check, repeated elements structure, full book range detection, quality score inverse, chapter pairs count, custom threshold

## DepthEvaluationAgent (Phase 2, Task 16)

### Implementation Summary
Created `agents/src/agents/depth_evaluation_agent.py` with three evaluation dimensions per chinese-quality-metrics.md spec:
1. **主题深度 (Theme Depth)** - Philosophical terms (30+), social reality terms (25+), multi-theme signals detection. Determines theme level (单主题/多主题/主题群) and exploration depth (表面/中等/深入/哲学).
2. **情感层次 (Emotional Layers)** - 10 emotion categories (喜怒哀惧惊爱恨思惭傲), mixed emotion signals (18 patterns), emotion progress signals (16 patterns), emotion climax signals (12 patterns). Determines complexity level (单一/基本完整/多样转变/复杂混合).
3. **思想内涵 (Ideological Depth)** - Value expression terms, human nature terms, social reflection terms, cultural heritage terms. Determines ideological level (模糊浅显/正确表达/独立思考/深刻启发).

### Key Design Decisions
- **Rule-based detection** - No LLM required, uses keyword/pattern matching (consistent with OriginalityDetectionAgent pattern)
- **Composite scoring** - Weighted: 主题深度 40%, 情感层次 35%, 思想内涵 25% (per spec)
- **Threshold**: 80 (优秀线), matching chinese-quality-metrics.md
- **Quality levels**: 优秀 >= 80, 良好 65-79, 合格 50-64, 不合格 < 50

### Files Created
- `agents/src/agents/depth_evaluation_agent.py` - Agent implementation
- `agents/tests/test_depth_evaluation_agent.py` - 19 unit tests

### Verification
- `pytest agents/tests/test_depth_evaluation_agent.py -v` - 19 pass ✓
- Covers: initialization, high/shallow/emotional/philosophical/cultural content, missing/empty content, model config, validation (7 cases), fallback, direct method tests (3), score calculation, quality levels, threshold check, dimensions structure, quality level in output

## JudgeGateway 6-Dimension Integration (Phase 2, Task 18)

### Implementation Summary
Integrated 4 new quality dimensions to JudgeGateway for comprehensive quality evaluation:
- **originality**: 原创性检测（已有，权重 20%）
- **homogeneity**: 跨章节同质性检测（新增，权重 10%，反向指标 - 越低越好）
- **depth**: 深度评估（新增，权重 10%）
- **diversity**: 表达多样性（新增，权重 10%）

### Weight Configuration
```
quality: 30%
consistency: 20%
originality: 20%
homogeneity: 10%
depth: 10%
diversity: 10%
```

### Pass Threshold
- **综合评分 >= 85**: pass
- **70 <= 综合评分 < 85**: retry
- **综合评分 < 70**: rollback

### Files Modified
- `backend/src/workflow/JudgeGateway.ts` - Updated interfaces, weights, evaluation logic
- `backend/tests/workflow/judge-gateway.test.ts` - Updated tests for 6-dimension scoring

### Key Design Decisions
- **Backward compatibility**: Legacy qualityScore field still supported
- **Default scores**: All dimensions default to 80 if not provided
- **Homogeneity as reverse metric**: High homogeneity = more repetitive = worse quality
- **Revision notes**: Each dimension has specific Chinese revision guidance

### Verification
- `bun test backend/tests/workflow/judge-gateway.test.ts` - 23 pass ✓
- `grep "originality.*0.2" backend/src/workflow/JudgeGateway.ts` - found ✓
## Similarity Threshold Update (Phase 2, Task 19)

### Change Summary
- Modified `CHAPTER_TEXT_SIMILARITY_THRESHOLD` from 0.58 to 0.15 in `WorkflowOrchestrator.ts`
- Added JSDoc comment explaining the threshold rationale based on JPlag/Turnitin practices
- Threshold range: 0.10 (too strict) to 0.20 (too loose), 0.15 is the sweet spot

### Rationale
- Previous threshold 0.58 was too lenient, allowing homogenized content to pass
- New threshold 0.15 aligns with chinese-quality-metrics.md specification (Section 8.3)
- Based on industry-standard plagiarism detection tools (JPlag/Turnitin)

### Files Modified
- `backend/src/workflow/WorkflowOrchestrator.ts` - Line 46

### Verification
- `grep "SIMILARITY_THRESHOLD.*0.15" backend/src/workflow/WorkflowOrchestrator.ts` - found ✓
- `bun test backend/tests/workflow/` - 239 pass, 25 skip, 0 fail ✓

## WorkflowOrchestrator Split (Phase 3, Task 20)

### Implementation Summary
Split `backend/src/workflow/WorkflowOrchestrator.ts` (51KB, 1224 lines) into 7 modules, all under 15KB:

| Module | Size | Responsibility |
|--------|------|----------------|
| WorkflowOrchestrator.ts | 10KB | Main facade, start/pause/resume/patch/runInstance |
| WorkflowOrchestratorCore.ts | 4KB | Base class, constructor, properties, shared utilities |
| WorkflowNodeExecutor.ts | 13KB | prepareNodeInput, extractChapterState, persist* methods |
| WorkflowContextBuilder.ts | 8.5KB | Context management (advance/restore/buildContextSnapshot) |
| WorkflowDecisionRouter.ts | 12KB | routeDecision, evaluateNodeDecision, evaluateChapterWordCountDecision |
| WorkflowLoopManager.ts | 2.3KB | getNextNode, isWorkflowCompleted, calculateProgress/Step |
| WorkflowNodeHelpers.ts | 10KB | Pure utility functions for node execution helpers |

### Inheritance Chain
```
WorkflowOrchestrator → WorkflowLoopManager → WorkflowDecisionRouter → WorkflowNodeExecutor → WorkflowContextBuilder → WorkflowOrchestratorBase
```

### Key Design Decisions
- **Inheritance over composition**: Used class inheritance chain to ensure all methods remain accessible on the orchestrator instance (required by tests accessing private methods via `(orchestrator as any)`)
- **Pure utility extraction**: Moved stateless helper functions to `WorkflowNodeHelpers.ts` as pure functions, reducing coupling and enabling reuse
- **Static constants on base**: All static constants (thresholds, limits) defined on `WorkflowOrchestratorBase` and re-exported on `WorkflowOrchestrator` for backward compatibility
- **Forward declarations**: `WorkflowDecisionRouter` uses `protected declare` for methods defined in sibling/child classes in the inheritance chain

### Verification
- `bun test backend/tests/workflow/` - 239 pass, 25 skip, 0 fail ✓
- All 7 modules under 15KB ✓
- Public API unchanged ✓


## ProjectDetailView.vue Split (Phase 3, Task 21)

### Implementation Summary
Split `frontend/src/views/ProjectDetailView.vue` (104KB, 3662 lines) into 7 sub-components, all under 20KB:

| Component | Size | Responsibility |
|-----------|------|----------------|
| ProjectDetailView.vue | 43KB | Main orchestrator, imports sub-components, remaining styles |
| ProjectHeader.vue | 3KB | Header section (project info, workflow actions) |
| ProjectWorkflowProgress.vue | 8KB | Sidebar workflow summary, timeline, alerts |
| ProjectAgentMainPanel.vue | 12KB | Agent dashboard, running nodes, cycle card |
| ProjectWorkflowBoard.vue | 12KB | Workflow board visualization (stages, nodes) |
| ProjectChapterViewer.vue | 6KB | Chapter dialog/inline viewer |
| ProjectSidebarTabs.vue | 15KB | Tabs + all tab contents (agents, outline, characters, chapters) |
| ProjectChatPanel.vue | 6KB | Chat dialog with revision plan |

### Key Design Decisions
- **Component extraction pattern**: Each sub-component receives props from parent, emits events back
- **Types file**: Created `types.ts` for shared types (RevisionPlan, WorkflowOverview)
- **Index file**: Created `index.ts` for clean imports
- **Further extraction**: ProjectWorkflowBoard.vue extracted from ProjectAgentMainPanel.vue to keep sizes under 20KB

### Files Created
- `frontend/src/views/projectDetail/ProjectHeader.vue`
- `frontend/src/views/projectDetail/ProjectWorkflowProgress.vue`
- `frontend/src/views/projectDetail/ProjectAgentMainPanel.vue`
- `frontend/src/views/projectDetail/ProjectWorkflowBoard.vue`
- `frontend/src/views/projectDetail/ProjectChapterViewer.vue`
- `frontend/src/views/projectDetail/ProjectSidebarTabs.vue`
- `frontend/src/views/projectDetail/ProjectChatPanel.vue`
- `frontend/src/views/projectDetail/index.ts`
- `frontend/src/views/projectDetail/types.ts`

### Verification
- `bun run test -- src/views/*.test.ts` - 50 pass ✓
- All 7 sub-components under 20KB ✓
- Main component reduced from 104KB to 43KB (60% reduction) ✓
- LSP diagnostics clean ✓

## Backend Service Layer Enhancement (Phase 3, Task 22)

### Implementation Summary
Created 4 service classes to extract business logic from route handlers:

| Service | Responsibility |
|---------|----------------|
| ProjectService.ts | Project CRUD, word count calculation, workflow enrichment, volume queries |
| NovelService.ts | Novel creation workflow, workflow status queries |
| ChapterService.ts | Chapter retrieval with key event parsing |
| OutlineService.ts | Outline and character retrieval |

### Key Design Decisions
- **Validation ordering**: Input validation happens BEFORE environment/runtime checks. The `validateEnvironment` callback in `ProjectService.createProject()` runs after input validation but before DB operations, matching the original route behavior.
- **Custom error classes**: `ValidationError`, `RuntimeError`, `ConflictError`, `NotFoundError` for precise HTTP status mapping in routes.
- **DTOs exported**: Each service exports its DTO types (VolumeDto, ChapterDto, OutlineDto, CharacterDto, WorkflowStatusDto) for type safety.
- **Shared utilities**: `calculateWordCountRange()` and `workflowProgressByNode()` exported from ProjectService for reuse.
- **Callback pattern**: `onStartWorkflow` callback allows routes to inject orchestrator dependency without coupling service to workflow layer.

### Files Created
- `backend/src/services/ProjectService.ts`
- `backend/src/services/NovelService.ts`
- `backend/src/services/ChapterService.ts`
- `backend/src/services/OutlineService.ts`

### Files Modified
- `backend/src/routes/projects.ts` - Now delegates to ProjectService, OutlineService, ChapterService
- `backend/src/routes/novels.ts` - Now delegates to NovelService

### Verification
- `bun test backend/tests/routes/` - 23 pass, 8 fail (same 8 pre-existing failures as original code)
- TypeScript transpilation clean for all new and modified files
- API endpoints unchanged - same request/response contracts

## Chapter Outline Agent Optimization (Phase 3, Task 23)

### Implementation Summary
Enhanced `agents/src/agents/chapter_outline_agent.py` with four quality improvements:

1. **Differentiation Constraints**: Added `_compute_summary_differentiation()` that compares each chapter's summary against the previous 3 chapters using Jaccard shingle similarity (threshold 0.35). Aligns with backend's `chapterSimilarity.ts` approach.

2. **Key Event Repetition Detection**: Added `_detect_event_repetition()` that tracks event uniqueness across all chapters. Flags chapters where < 50% of events are new.

3. **Stricter Opening Rotation**: Changed `OPENING_STYLE_RECENT_AVOIDANCE` from 2 to 3, enforcing no style repeats within the last 3 chapters.

4. **Dynamic Quality Score**: Replaced hardcoded `quality_score=85` with computed score based on:
   - Summary differentiation (40% weight)
   - Event uniqueness (35% weight)
   - Opening variety (25% weight)

### New Constants
- `SUMMARY_SIMILARITY_THRESHOLD = 0.35`
- `SUMMARY_RECENT_COMPARISON_COUNT = 3`
- `EVENT_REPETITION_THRESHOLD = 0.5`
- `QUALITY_WEIGHT_DIFFERENTIATION = 0.40`
- `QUALITY_WEIGHT_EVENT_UNIQUENESS = 0.35`
- `QUALITY_WEIGHT_OPENING_VARIETY = 0.25`

### New Methods
- `_build_shingles(text, size)` - Character-level shingle generation
- `_jaccard_similarity(left, right)` - Jaccard index computation
- `_compute_summary_differentiation(chapters)` - Summary similarity analysis
- `_detect_event_repetition(chapters)` - Event uniqueness tracking
- `_compute_opening_variety(chapters)` - Opening style variety evaluation
- `_compute_quality_score(chapters)` - Composite quality scoring

### Files Modified
- `agents/src/agents/chapter_outline_agent.py` - Added 6 new methods, updated system prompt, execute, _generate_chapters
- `agents/tests/test_chapter_outline_agent.py` - Added 13 new tests (22 total)

### Verification
- `pytest agents/tests/test_chapter_outline_agent.py -v` - 22 pass ✓
- Python syntax check clean ✓

## Content Generation Agent Optimization (Phase 3, Task 24)

### Implementation Summary
Enhanced `agents/src/agents/content_generation_agent.py` with four quality improvements:

1. **Stricter Opening Similarity Constraint (0.15 threshold)**: Added `_check_opening_similarity()` that compares generated text's first 100 chars against recent openings using Jaccard shingle similarity (character-level trigrams). Threshold set to 0.15, aligned with backend `CHAPTER_TEXT_SIMILARITY_THRESHOLD`. Pre-computes similarity warnings between recent openings themselves in `_build_opening_style_block()`.

2. **Structured PreviousContext Handoff**: Enhanced `_build_previous_state_block()` to accept and render additional structured fields:
   - `character_states` / `characterStates` - Current character situations
   - `unresolved_conflicts` / `unresolvedConflicts` - Pending conflicts
   - `clue_progress` / `clueProgress` - Clue tracking
   - `location` / `currentLocation` - Current position
   - `emotional_tone` / `emotionalTone` - Emotional baseline
   Both snake_case and camelCase keys supported for backend compatibility.

3. **Dynamic Quality Scoring**: Replaced hardcoded `quality_score=80` with computed score based on:
   - Word count compliance (30% weight)
   - Opening uniqueness (30% weight)
   - Plot structure completeness (25% weight)
   - Text richness (15% weight)
   Output includes `quality_dimensions` breakdown in metadata.

4. **Enhanced Prompt Constraints**: Updated system and user prompts to explicitly reference the 0.15 similarity threshold and emphasize structured context over text summary reuse.

### New Constants
- `OPENING_SIMILARITY_THRESHOLD = 0.15`
- `SHINGLE_SIZE = 3` (character-level trigrams)
- `OPENING_RECENT_COMPARISON_COUNT = 3`

### New Methods
- `_build_shingles(text, size)` - Character-level shingle generation
- `_jaccard_similarity(set_a, set_b)` - Jaccard index computation
- `_check_opening_similarity(generated_text, recent_openings)` - Opening similarity detection
- `_compute_generation_quality(...)` - Composite quality scoring
- `_score_word_count_compliance(...)` - Word count dimension scoring
- `_score_opening_uniqueness(...)` - Opening uniqueness dimension scoring
- `_score_structure_completeness(...)` - Plot structure dimension scoring

### Files Modified
- `agents/src/agents/content_generation_agent.py` - Added 7 new methods, updated system/user prompts, execute, _generate_content, _build_previous_state_block, _build_opening_style_block
- `agents/tests/test_content_generation_agent.py` - Added 35 new tests (42 total)

### Verification
- `pytest agents/tests/test_content_generation_agent.py -v` - 42 pass ✓
- Python syntax check clean ✓

## Structured PreviousContext Transmission (Phase 3, Task 25)

### Implementation Summary
Enhanced `previousContext` transmission from text summary to structured JSON storage, ensuring complete information transfer between chapters while maintaining backward compatibility.

### Key Changes

1. **New Interface**: Added `StructuredPreviousContext` interface in `chapterNormalization.ts`:
   ```typescript
   interface StructuredPreviousContext {
     summary: string              // Brief summary
     key_events: string[]         // 3-5 key events
     character_states: string[]   // Current character situations
     world_updates: string[]      // World setting updates
     unresolved_conflicts?: string[]  // Pending conflicts
     clue_progress?: string[]     // Clue tracking
     location?: string            // Current location
     emotional_tone?: string      // Emotional baseline
   }
   ```

2. **New Function**: `buildStructuredPreviousContext(chapterText, chapterState)`:
   - Extracts structured data from `chapter_state` if available
   - Falls back to text summary extraction for legacy compatibility
   - Supports both snake_case and camelCase field names
   - Returns complete structured context object

3. **Updated WorkflowNodeExecutor.ts**:
   - Node H now uses `buildStructuredPreviousContext()` instead of `summarizePreviousChapterText()`
   - Sets `base.previousContext` to structured JSON object
   - Keeps `base.previousContextText` for backward compatibility (text summary)
   - Keeps `base.previousChapterState` for direct access
   - Updated revision context logic to handle both structured (object) and legacy (string) formats

### Files Modified
- `backend/src/workflow/chapterNormalization.ts` - Added `StructuredPreviousContext` interface and `buildStructuredPreviousContext()` function
- `backend/src/workflow/WorkflowNodeExecutor.ts` - Updated Node H input preparation to use structured context
- `backend/tests/workflow/chapter-normalization.test.ts` - Added 6 new tests for structured context

### Key Design Decisions
- **Backward Compatibility**: Text summary still provided as `previousContextText` field
- **Dual Field Support**: Accepts both `key_events` and `keyEvents` (snake_case and camelCase)
- **Safe Defaults**: Missing optional fields default to empty arrays, not undefined
- **Fallback Strategy**: If no structured state available, extracts key events from text summary
- **Revision Handling**: Revision prompts are appended to `summary` field in structured context

### Benefits
- **Complete Information Transfer**: All critical chapter state preserved (events, characters, world, conflicts, clues)
- **Structured Data**: Easier for LLM to parse and utilize specific fields
- **Better Context Continuity**: Characters, locations, and conflicts explicitly tracked across chapters
- **Future-Proof**: Extensible schema for additional context fields

### Verification
- `bun test backend/tests/workflow/chapter-normalization.test.ts` - 7 pass ✓
- `bun test backend/tests/workflow/` - 243 pass, 25 skip, 0 fail ✓
- `bun run build` - Success ✓

