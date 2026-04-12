-- novel-flow 数据库表结构
-- SQLite Schema for Novel Creation System

-- 启用外键约束
PRAGMA foreign_keys = ON;

-- 1. 小说项目表
CREATE TABLE IF NOT EXISTS novel_projects (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    genre TEXT NOT NULL,
    target_word_count_min INTEGER NOT NULL,
    target_word_count_max INTEGER NOT NULL,
    target_word_count_optimal INTEGER NOT NULL,
    chapter_word_count_min INTEGER NOT NULL DEFAULT 2800,
    chapter_word_count_max INTEGER NOT NULL DEFAULT 4500,
    actual_word_count INTEGER DEFAULT 0,
    status TEXT DEFAULT 'in_progress',
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    user_input TEXT NOT NULL,
    output_directory TEXT NOT NULL DEFAULT './novels',
    CHECK (target_word_count_min <= target_word_count_max),
    CHECK (target_word_count_optimal BETWEEN target_word_count_min AND target_word_count_max),
    CHECK (chapter_word_count_min > 0),
    CHECK (chapter_word_count_max >= chapter_word_count_min),
    CHECK (actual_word_count >= 0),
    CHECK (status IN ('in_progress', 'completed', 'paused'))
);

-- 2. 卷规划表
CREATE TABLE IF NOT EXISTS volumes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    project_id INTEGER NOT NULL,
    volume_number INTEGER NOT NULL,
    name TEXT NOT NULL,
    target_word_count_min INTEGER NOT NULL,
    target_word_count_max INTEGER NOT NULL,
    actual_word_count INTEGER DEFAULT 0,
    chapter_count INTEGER NOT NULL,
    structure_opening INTEGER NOT NULL DEFAULT 0,
    structure_development INTEGER NOT NULL DEFAULT 0,
    structure_twist INTEGER NOT NULL DEFAULT 0,
    structure_climax INTEGER NOT NULL DEFAULT 0,
    status TEXT DEFAULT 'planned',
    created_at INTEGER NOT NULL,
    FOREIGN KEY (project_id) REFERENCES novel_projects(id) ON DELETE CASCADE,
    CHECK (volume_number > 0),
    CHECK (chapter_count > 0),
    UNIQUE(project_id, volume_number)
);

-- 3. 章节规划表
CREATE TABLE IF NOT EXISTS chapters (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    volume_id INTEGER NOT NULL,
    chapter_number INTEGER NOT NULL,
    name TEXT NOT NULL,
    summary TEXT,
    opening_style TEXT,
    key_events_json TEXT,
    state_summary TEXT,
    state_key_events_json TEXT,
    target_word_count_min INTEGER NOT NULL,
    target_word_count_max INTEGER NOT NULL,
    actual_word_count INTEGER DEFAULT 0,
    phase TEXT NOT NULL DEFAULT 'development',
    position_in_phase INTEGER NOT NULL DEFAULT 0,
    must_have_hook BOOLEAN NOT NULL DEFAULT 0,
    must_have_dialogue BOOLEAN NOT NULL DEFAULT 1,
    must_have_action BOOLEAN NOT NULL DEFAULT 0,
    status TEXT DEFAULT 'planned',
    created_at INTEGER NOT NULL,
    FOREIGN KEY (volume_id) REFERENCES volumes(id) ON DELETE CASCADE,
    CHECK (chapter_number > 0),
    CHECK (phase IN ('opening', 'development', 'twist', 'climax')),
    UNIQUE(volume_id, chapter_number)
);

-- 4. 大纲表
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
    generation_timestamp INTEGER NOT NULL,
    FOREIGN KEY (project_id) REFERENCES novel_projects(id) ON DELETE CASCADE
);

-- 5. 人物表
CREATE TABLE IF NOT EXISTS characters (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    project_id INTEGER NOT NULL,
    character_type TEXT NOT NULL,
    name TEXT NOT NULL,
    profile TEXT NOT NULL,
    relationships TEXT,
    growth_trajectory TEXT,
    quality_score INTEGER,
    generation_timestamp INTEGER NOT NULL,
    FOREIGN KEY (project_id) REFERENCES novel_projects(id) ON DELETE CASCADE
);

-- 6. 章节内容表
CREATE TABLE IF NOT EXISTS chapter_contents (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    chapter_id INTEGER NOT NULL,
    chapter_text TEXT NOT NULL,
    word_count INTEGER NOT NULL,
    agent_type TEXT NOT NULL,
    core_event TEXT,
    hook TEXT,
    has_dialogue BOOLEAN NOT NULL DEFAULT 1,
    iteration_count INTEGER NOT NULL DEFAULT 0,
    rollback_count INTEGER NOT NULL DEFAULT 0,
    quality_score INTEGER,
    generation_timestamp INTEGER NOT NULL,
    FOREIGN KEY (chapter_id) REFERENCES chapters(id) ON DELETE CASCADE
);

-- 7. Agent输出历史表
CREATE TABLE IF NOT EXISTS agent_outputs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    project_id INTEGER NOT NULL,
    agent_type TEXT NOT NULL,
    output_type TEXT NOT NULL,
    output_data TEXT NOT NULL,
    validation_result TEXT,
    retry_count INTEGER NOT NULL DEFAULT 0,
    quality_score INTEGER,
    selected_model TEXT NOT NULL,
    token_usage INTEGER NOT NULL,
    generation_timestamp INTEGER NOT NULL,
    FOREIGN KEY (project_id) REFERENCES novel_projects(id) ON DELETE CASCADE
);

-- 8. Token使用统计表
CREATE TABLE IF NOT EXISTS token_usage_stats (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    project_id INTEGER NOT NULL,
    model_name TEXT NOT NULL,
    input_tokens INTEGER NOT NULL,
    output_tokens INTEGER NOT NULL,
    total_tokens INTEGER NOT NULL,
    cost REAL NOT NULL,
    usage_timestamp INTEGER NOT NULL,
    agent_type TEXT NOT NULL,
    FOREIGN KEY (project_id) REFERENCES novel_projects(id) ON DELETE CASCADE
);

-- 9. 卷内容表
CREATE TABLE IF NOT EXISTS volume_contents (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    volume_id INTEGER NOT NULL,
    agent_type TEXT NOT NULL,
    core_plot TEXT NOT NULL,
    turning_point TEXT,
    climax_point TEXT,
    phase_opening TEXT,
    phase_development TEXT,
    phase_twist TEXT,
    phase_climax TEXT,
    word_count INTEGER NOT NULL,
    quality_score INTEGER,
    generation_timestamp INTEGER NOT NULL,
    iteration_count INTEGER NOT NULL DEFAULT 0,
    FOREIGN KEY (volume_id) REFERENCES volumes(id) ON DELETE CASCADE
);

-- 10. 迭代历史表
CREATE TABLE IF NOT EXISTS iteration_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    project_id INTEGER NOT NULL,
    chapter_id INTEGER,
    agent_type TEXT NOT NULL,
    iteration_number INTEGER NOT NULL,
    input_context TEXT,
    output_data TEXT NOT NULL,
    quality_score INTEGER NOT NULL,
    feedback TEXT,
    improvement_hint TEXT,
    duration INTEGER NOT NULL,
    timestamp INTEGER NOT NULL,
    FOREIGN KEY (project_id) REFERENCES novel_projects(id) ON DELETE CASCADE,
    FOREIGN KEY (chapter_id) REFERENCES chapters(id) ON DELETE CASCADE
);

-- 11. Agent成功案例表
CREATE TABLE IF NOT EXISTS agent_success_cases (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    agent_type TEXT NOT NULL,
    task_description TEXT NOT NULL,
    input_context TEXT NOT NULL,
    output_data TEXT NOT NULL,
    generation_strategy TEXT NOT NULL,
    quality_score INTEGER NOT NULL,
    reader_score INTEGER,
    success_timestamp INTEGER NOT NULL
);

-- 12. Agent失败案例表
CREATE TABLE IF NOT EXISTS agent_failed_cases (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    agent_type TEXT NOT NULL,
    task_description TEXT NOT NULL,
    input_context TEXT NOT NULL,
    output_data TEXT NOT NULL,
    feedback TEXT NOT NULL,
    failure_reason TEXT NOT NULL,
    failure_timestamp INTEGER NOT NULL
);

-- 13. 技能演化历史表
CREATE TABLE IF NOT EXISTS skill_evolution_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    agent_type TEXT NOT NULL,
    skill_name TEXT NOT NULL,
    skill_description TEXT NOT NULL,
    skill_logic TEXT NOT NULL,
    evolution_source TEXT NOT NULL,
    source_cases TEXT,
    success_rate REAL NOT NULL,
    confidence REAL NOT NULL,
    evolution_timestamp INTEGER NOT NULL
);

-- 14. 提示词模板表
CREATE TABLE IF NOT EXISTS prompt_templates (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    agent_type TEXT NOT NULL,
    version INTEGER NOT NULL,
    prompt_content TEXT NOT NULL,
    optimization_reason TEXT,
    optimization_timestamp INTEGER NOT NULL,
    effectiveness_score REAL
);

-- 15. 上下文构建历史表
CREATE TABLE IF NOT EXISTS context_building_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    project_id INTEGER NOT NULL,
    agent_type TEXT NOT NULL,
    selected_model TEXT NOT NULL,
    budget_total INTEGER NOT NULL,
    budget_utilized INTEGER NOT NULL,
    compression_log TEXT NOT NULL,
    final_tokens INTEGER NOT NULL,
    effectiveness_quality_score INTEGER,
    effectiveness_task_success BOOLEAN,
    building_timestamp INTEGER NOT NULL,
    FOREIGN KEY (project_id) REFERENCES novel_projects(id) ON DELETE CASCADE
);

-- 16. 人工干预表
CREATE TABLE IF NOT EXISTS human_interventions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    project_id INTEGER NOT NULL,
    chapter_id INTEGER,
    agent_type TEXT NOT NULL,
    intervention_type TEXT NOT NULL,
    intervention_content TEXT NOT NULL,
    intervention_reason TEXT,
    intervention_timestamp INTEGER NOT NULL,
    applied BOOLEAN NOT NULL DEFAULT 0,
    FOREIGN KEY (project_id) REFERENCES novel_projects(id) ON DELETE CASCADE,
    FOREIGN KEY (chapter_id) REFERENCES chapters(id) ON DELETE CASCADE
);

-- 17. Agent配置表
CREATE TABLE IF NOT EXISTS agent_configs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    project_id INTEGER,
    agent_type TEXT NOT NULL,
    selected_model TEXT NOT NULL,
    selected_skills TEXT NOT NULL,
    generation_params TEXT NOT NULL,
    config_timestamp INTEGER NOT NULL,
    is_global BOOLEAN NOT NULL DEFAULT 0,
    FOREIGN KEY (project_id) REFERENCES novel_projects(id) ON DELETE CASCADE
);

-- 18. 可用模型表
CREATE TABLE IF NOT EXISTS available_models (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    model_name TEXT NOT NULL UNIQUE,
    model_provider TEXT NOT NULL,
    api_endpoint TEXT NOT NULL,
    api_key_ref TEXT NOT NULL,
    max_context_tokens INTEGER NOT NULL,
    cost_per_1k_tokens REAL NOT NULL,
    status TEXT NOT NULL DEFAULT 'available',
    last_used_timestamp INTEGER,
    usage_count INTEGER NOT NULL DEFAULT 0
);

-- 19. 演化报告表
CREATE TABLE IF NOT EXISTS evolution_reports (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    agent_type TEXT NOT NULL,
    task_count INTEGER NOT NULL,
    success_rate REAL NOT NULL,
    average_quality_score REAL NOT NULL,
    evolved_skills TEXT NOT NULL,
    prompt_optimizations TEXT,
    improvement_directions TEXT,
    report_timestamp INTEGER NOT NULL
);

-- 索引优化性能
CREATE INDEX IF NOT EXISTS idx_volumes_project ON volumes(project_id);
CREATE INDEX IF NOT EXISTS idx_chapters_volume ON chapters(volume_id);
CREATE INDEX IF NOT EXISTS idx_chapters_status ON chapters(status);
CREATE INDEX IF NOT EXISTS idx_agent_outputs_project ON agent_outputs(project_id);
CREATE INDEX IF NOT EXISTS idx_agent_outputs_type ON agent_outputs(agent_type);
CREATE INDEX IF NOT EXISTS idx_token_usage_project ON token_usage_stats(project_id);
CREATE INDEX IF NOT EXISTS idx_token_usage_model ON token_usage_stats(model_name);
CREATE INDEX IF NOT EXISTS idx_iteration_project ON iteration_history(project_id);

-- Additional performance indexes for frequently queried columns
CREATE INDEX IF NOT EXISTS idx_novel_projects_status ON novel_projects(status);
CREATE INDEX IF NOT EXISTS idx_novel_projects_created_at ON novel_projects(created_at);
CREATE INDEX IF NOT EXISTS idx_volumes_status ON volumes(status);
CREATE INDEX IF NOT EXISTS idx_volumes_volume_number ON volumes(volume_number);
CREATE INDEX IF NOT EXISTS idx_chapters_phase ON chapters(phase);
CREATE INDEX IF NOT EXISTS idx_chapters_chapter_number ON chapters(chapter_number);
CREATE INDEX IF NOT EXISTS idx_chapter_contents_chapter_id ON chapter_contents(chapter_id);
CREATE INDEX IF NOT EXISTS idx_characters_project_id ON characters(project_id);
CREATE INDEX IF NOT EXISTS idx_outlines_project_id ON outlines(project_id);
CREATE INDEX IF NOT EXISTS idx_agent_outputs_timestamp ON agent_outputs(generation_timestamp);
CREATE INDEX IF NOT EXISTS idx_iteration_chapter_id ON iteration_history(chapter_id);
CREATE INDEX IF NOT EXISTS idx_iteration_agent_type ON iteration_history(agent_type);

-- Workflow步骤追踪表
CREATE TABLE IF NOT EXISTS workflow_steps (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL,
  step_number INTEGER NOT NULL,
  step_name TEXT NOT NULL,
  status TEXT DEFAULT 'pending',
  agent_type TEXT NOT NULL,
  iteration_count INTEGER DEFAULT 0,
  quality_score INTEGER,
  output_data TEXT,
  started_at INTEGER,
  completed_at INTEGER,
  created_at INTEGER NOT NULL,
  FOREIGN KEY (project_id) REFERENCES novel_projects(id) ON DELETE CASCADE,
  CHECK (status IN ('pending', 'running', 'completed', 'failed', 'rollback', 'paused'))
);

-- 验证结果表
CREATE TABLE IF NOT EXISTS validation_results (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  step_id INTEGER NOT NULL,
  passed INTEGER NOT NULL CHECK (passed IN (0, 1)),
  issues TEXT,
  quality_score INTEGER NOT NULL,
  validated_at INTEGER NOT NULL,
  FOREIGN KEY (step_id) REFERENCES workflow_steps(id) ON DELETE CASCADE
);

-- 回退历史表
CREATE TABLE IF NOT EXISTS rollback_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL,
  from_step INTEGER NOT NULL,
  to_step INTEGER NOT NULL,
  reason TEXT NOT NULL,
  rollback_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  FOREIGN KEY (project_id) REFERENCES novel_projects(id) ON DELETE CASCADE
);

-- 添加索引
CREATE INDEX IF NOT EXISTS idx_workflow_steps_project ON workflow_steps(project_id);
CREATE INDEX IF NOT EXISTS idx_workflow_steps_status ON workflow_steps(status);
CREATE INDEX IF NOT EXISTS idx_validation_results_step ON validation_results(step_id);
CREATE INDEX IF NOT EXISTS idx_rollback_history_project ON rollback_history(project_id);

-- Additional indexes for workflow optimization
CREATE INDEX IF NOT EXISTS idx_workflow_steps_step_number ON workflow_steps(step_number);
CREATE INDEX IF NOT EXISTS idx_workflow_steps_agent_type ON workflow_steps(agent_type);

-- Global settings table
CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS agent_memories (
  project_id INTEGER NOT NULL,
  agent_type TEXT NOT NULL,
  output_data TEXT NOT NULL,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (project_id, agent_type),
  FOREIGN KEY (project_id) REFERENCES novel_projects(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_agent_memories_project ON agent_memories(project_id);
