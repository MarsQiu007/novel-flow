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
    actual_word_count INTEGER DEFAULT 0,
    status TEXT DEFAULT 'in_progress',
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    user_input TEXT NOT NULL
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
    status TEXT DEFAULT 'planned',
    created_at INTEGER NOT NULL,
    FOREIGN KEY (project_id) REFERENCES novel_projects(id) ON DELETE CASCADE
);

-- 3. 章节规划表
CREATE TABLE IF NOT EXISTS chapters (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    volume_id INTEGER NOT NULL,
    chapter_number INTEGER NOT NULL,
    name TEXT NOT NULL,
    target_word_count_min INTEGER NOT NULL,
    target_word_count_max INTEGER NOT NULL,
    actual_word_count INTEGER DEFAULT 0,
    status TEXT DEFAULT 'planned',
    created_at INTEGER NOT NULL,
    FOREIGN KEY (volume_id) REFERENCES volumes(id) ON DELETE CASCADE
);

-- 4. 大纲表
CREATE TABLE IF NOT EXISTS outlines (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    project_id INTEGER NOT NULL,
    main_plot TEXT NOT NULL,
    world_setting TEXT NOT NULL,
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
    quality_score INTEGER,
    generation_timestamp INTEGER NOT NULL,
    FOREIGN KEY (chapter_id) REFERENCES chapters(id) ON DELETE CASCADE
);

-- 7. Agent输出历史表
CREATE TABLE IF NOT EXISTS agent_outputs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    project_id INTEGER NOT NULL,
    agent_type TEXT NOT NULL,
    output_data TEXT NOT NULL,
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