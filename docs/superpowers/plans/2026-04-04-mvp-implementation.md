# Novel-Flow MVP Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 构建一个最小可行的网络小说创作系统，实现大纲生成、人物设计、章节内容生成三个核心功能

**Architecture:** 四层架构 - SQLite数据持久层 + Node.js API层 + Python Agent协作层 + Vue3 WebUI层

**Tech Stack:** SQLite, Node.js 18+, Express.js, Socket.io, Python 3.10+, CrewAI, Vue 3.4+, Vite 5+, TypeScript 5+, Pinia, 阿里百炼Coding Plan API

---

## File Structure Map

```
novel-flow/
├── backend/                    # Node.js后端
│   ├── src/
│   │   ├── database/          # 数据库层
│   │   │   ├── schema.sql     # 数据库表结构
│   │   │   ├── index.ts       # 数据库初始化
│   │   │   └── migrations/    # 迁移脚本
│   │   ├── models/            # 数据模型
│   │   │   ├── Project.ts
│   │   │   ├── Agent.ts
│   │   │   └── Chapter.ts
│   │   ├── services/          # 业务逻辑
│   │   │   ├── WorkflowEngine.ts
│   │   │   ├── ModelSelector.ts
│   │   │   └── ContextManager.ts
│   │   ├── routes/            # API路由
│   │   │   ├── projects.ts
│   │   │   ├── agents.ts
│   │   │   └── chapters.ts
│   │   └── websocket/         # WebSocket
│   │       └── handler.ts
│   ├── tests/                 # 测试
│   ├── package.json
│   └── tsconfig.json
│
├── agents/                    # Python Agent层
│   ├── src/
│   │   ├── agents/
│   │   │   ├── base_agent.py
│   │   │   ├── outline_agent.py
│   │   │   ├── character_agent.py
│   │   │   └── content_agent.py
│   │   ├── memory/
│   │   │   └── memory_system.py
│   │   ├── crew/
│   │   │   └── novel_crew.py
│   │   └── main.py
│   ├── tests/
│   ├── requirements.txt
│   └── pyproject.toml
│
├── frontend/                  # Vue3前端
│   ├── src/
│   │   ├── views/
│   │   ├── components/
│   │   ├── stores/
│   │   ├── services/
│   │   └── main.ts
│   ├── package.json
│   └── vite.config.ts
│
├── config/                    # 配置文件
│   ├── model-providers.yaml
│   └── .env.example
│
└── docs/                      # 文档
    └── superpowers/
        ├── specs/             # 设计文档
        └── plans/             # 实施计划
```

---

## Phase 1: 项目初始化与数据库层

### Task 1: 初始化项目结构

**Files:**
- Create: `package.json` (monorepo root)
- Create: `.env.example`
- Create: `.gitignore` (update)

- [ ] **Step 1: 创建monorepo根package.json**

```json
{
  "name": "novel-flow",
  "version": "0.1.0",
  "private": true,
  "workspaces": [
    "backend",
    "frontend"
  ],
  "scripts": {
    "dev": "concurrently \"npm run dev:backend\" \"npm run dev:frontend\"",
    "dev:backend": "npm run dev --workspace=backend",
    "dev:frontend": "npm run dev --workspace=frontend",
    "build": "npm run build --workspaces",
    "test": "npm run test --workspaces"
  },
  "devDependencies": {
    "concurrently": "^8.2.2",
    "typescript": "^5.3.3"
  }
}
```

- [ ] **Step 2: 更新.gitignore**

```gitignore
# Dependencies
node_modules/
__pycache__/
*.pyc
venv/
.venv/

# Environment
.env
.env.local

# Database
*.db
*.sqlite
data/

# Logs
logs/
*.log

# Build
dist/
build/

# IDE
.vscode/
.idea/
*.swp
```

- [ ] **Step 3: 创建.env.example**

```bash
# 阿里百炼 Coding Plan API
ALIBABA_BAILIAN_API_KEY=your-api-key-here
ALIBABA_BAILIAN_OPENAI_ENDPOINT=https://coding.dashscope.aliyuncs.com/v1

# Database
DATABASE_PATH=./data/novel-flow.db

# WebSocket
WEBSOCKET_PORT=8080

# Cost Control
COST_ALERT_THRESHOLD=50.0
COST_HARD_LIMIT=100.0
```

- [ ] **Step 4: 创建配置目录**

```bash
mkdir -p config data logs
touch config/.gitkeep data/.gitkeep logs/.gitkeep
```

- [ ] **Step 5: 提交初始化**

```bash
git add package.json .gitignore .env.example config/ data/ logs/
git commit -m "chore: 初始化项目结构

- 创建monorepo结构
- 添加环境变量模板
- 创建必要的目录结构"
```

---

### Task 2: 创建SQLite数据库Schema

**Files:**
- Create: `backend/src/database/schema.sql`

- [ ] **Step 1: 创建数据库表结构SQL**

```sql
-- backend/src/database/schema.sql

-- 小说项目表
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

-- 卷规划表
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
  FOREIGN KEY (project_id) REFERENCES novel_projects(id)
);

-- 章节规划表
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
  FOREIGN KEY (volume_id) REFERENCES volumes(id)
);

-- 大纲表
CREATE TABLE IF NOT EXISTS outlines (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL,
  main_plot TEXT NOT NULL,
  world_setting TEXT NOT NULL,
  quality_score INTEGER,
  generation_timestamp INTEGER NOT NULL,
  FOREIGN KEY (project_id) REFERENCES novel_projects(id)
);

-- 人物表
CREATE TABLE IF NOT EXISTS characters (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL,
  character_type TEXT NOT NULL,
  name TEXT NOT NULL,
  profile TEXT NOT NULL,
  quality_score INTEGER,
  generation_timestamp INTEGER NOT NULL,
  FOREIGN KEY (project_id) REFERENCES novel_projects(id)
);

-- 章节内容表
CREATE TABLE IF NOT EXISTS chapter_contents (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  chapter_id INTEGER NOT NULL,
  chapter_text TEXT NOT NULL,
  word_count INTEGER NOT NULL,
  quality_score INTEGER,
  generation_timestamp INTEGER NOT NULL,
  FOREIGN KEY (chapter_id) REFERENCES chapters(id)
);

-- Agent输出历史表
CREATE TABLE IF NOT EXISTS agent_outputs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL,
  agent_type TEXT NOT NULL,
  output_data TEXT NOT NULL,
  quality_score INTEGER,
  selected_model TEXT NOT NULL,
  token_usage INTEGER NOT NULL,
  generation_timestamp INTEGER NOT NULL,
  FOREIGN KEY (project_id) REFERENCES novel_projects(id)
);

-- Token使用统计表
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
  FOREIGN KEY (project_id) REFERENCES novel_projects(id)
);
```

- [ ] **Step 2: 提交数据库Schema**

```bash
git add backend/src/database/schema.sql
git commit -m "feat: 添加数据库表结构

- 创建核心表：项目、卷、章节
- 创建内容表：大纲、人物、章节内容
- 创建统计表：Agent输出、Token使用"
```

---

### Task 3: 实现数据库初始化模块

**Files:**
- Create: `backend/package.json`
- Create: `backend/tsconfig.json`
- Create: `backend/src/database/index.ts`
- Create: `backend/tests/database.test.ts`

- [ ] **Step 1: 创建backend的package.json**

```json
{
  "name": "backend",
  "version": "0.1.0",
  "main": "dist/index.js",
  "scripts": {
    "dev": "tsx watch src/index.ts",
    "build": "tsc",
    "test": "vitest",
    "test:coverage": "vitest --coverage"
  },
  "dependencies": {
    "better-sqlite3": "^9.4.3",
    "dotenv": "^16.4.1",
    "express": "^4.18.2",
    "socket.io": "^4.7.4",
    "yaml": "^2.3.4"
  },
  "devDependencies": {
    "@types/better-sqlite3": "^7.6.8",
    "@types/express": "^4.17.21",
    "@types/node": "^20.11.16",
    "tsx": "^4.7.0",
    "typescript": "^5.3.3",
    "vitest": "^1.2.2"
  }
}
```

- [ ] **Step 2: 创建tsconfig.json**

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "NodeNext",
    "moduleResolution": "NodeNext",
    "lib": ["ES2022"],
    "outDir": "./dist",
    "rootDir": "./src",
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "forceConsistentCasingInFileNames": true,
    "resolveJsonModule": true,
    "declaration": true,
    "declarationMap": true,
    "sourceMap": true
  },
  "include": ["src/**/*"],
  "exclude": ["node_modules", "dist", "tests"]
}
```

- [ ] **Step 3: 编写数据库初始化测试**

```typescript
// backend/tests/database.test.ts
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import Database from 'better-sqlite3';
import { initializeDatabase } from '../src/database/index.js';
import fs from 'fs';
import path from 'path';

describe('Database Initialization', () => {
  const testDbPath = './data/test-novel-flow.db';

  beforeAll(() => {
    // 确保测试目录存在
    const dataDir = path.dirname(testDbPath);
    if (!fs.existsSync(dataDir)) {
      fs.mkdirSync(dataDir, { recursive: true });
    }
  });

  afterAll(() => {
    // 清理测试数据库
    if (fs.existsSync(testDbPath)) {
      fs.unlinkSync(testDbPath);
    }
  });

  it('should initialize database with all tables', () => {
    const db = initializeDatabase(testDbPath);

    // 检查所有表是否创建
    const tables = db.prepare(`
      SELECT name FROM sqlite_master
      WHERE type='table'
      ORDER BY name
    `).all() as Array<{ name: string }>;

    const tableNames = tables.map(t => t.name);

    expect(tableNames).toContain('novel_projects');
    expect(tableNames).toContain('volumes');
    expect(tableNames).toContain('chapters');
    expect(tableNames).toContain('outlines');
    expect(tableNames).toContain('characters');
    expect(tableNames).toContain('chapter_contents');
    expect(tableNames).toContain('agent_outputs');
    expect(tableNames).toContain('token_usage_stats');

    db.close();
  });

  it('should create a novel project', () => {
    const db = initializeDatabase(testDbPath);

    const stmt = db.prepare(`
      INSERT INTO novel_projects (
        name, genre, target_word_count_min, target_word_count_max,
        target_word_count_optimal, user_input, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const now = Date.now();
    const result = stmt.run(
      '测试小说',
      '都市异能',
      1000000,
      1500000,
      1200000,
      '主角觉醒超能力',
      now,
      now
    );

    expect(result.lastInsertRowid).toBeGreaterThan(0);

    // 查询验证
    const project = db.prepare('SELECT * FROM novel_projects WHERE id = ?').get(result.lastInsertRowid) as any;

    expect(project.name).toBe('测试小说');
    expect(project.genre).toBe('都市异能');

    db.close();
  });
});
```

- [ ] **Step 4: 运行测试确认失败**

```bash
cd backend
npm install
npm test
```

Expected: FAIL with "Cannot find module '../src/database/index.js'"

- [ ] **Step 5: 实现数据库初始化函数**

```typescript
// backend/src/database/index.ts
import Database from 'better-sqlite3';
import fs from 'fs';
import path from 'path';

export function initializeDatabase(dbPath: string): Database.Database {
  // 确保目录存在
  const dbDir = path.dirname(dbPath);
  if (!fs.existsSync(dbDir)) {
    fs.mkdirSync(dbDir, { recursive: true });
  }

  // 创建或连接数据库
  const db = new Database(dbPath);

  // 启用外键约束
  db.pragma('foreign_keys = ON');

  // 读取并执行schema
  const schemaPath = path.join(__dirname, 'schema.sql');
  const schema = fs.readFileSync(schemaPath, 'utf8');

  db.exec(schema);

  console.log(`Database initialized at ${dbPath}`);

  return db;
}

export default initializeDatabase;
```

- [ ] **Step 6: 运行测试确认通过**

```bash
cd backend
npm test
```

Expected: PASS all tests

- [ ] **Step 7: 提交数据库初始化模块**

```bash
git add backend/
git commit -m "feat: 实现数据库初始化模块

- 添加better-sqlite3依赖
- 实现initializeDatabase函数
- 添加单元测试
- 支持自动创建目录和表结构"
```

---

## Phase 2: 后端API核心层

### Task 4: 创建Express服务器基础

**Files:**
- Create: `backend/src/index.ts`
- Create: `backend/src/app.ts`
- Create: `backend/tests/app.test.ts`

- [ ] **Step 1: 编写Express应用测试**

```typescript
// backend/tests/app.test.ts
import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';

describe('Express App', () => {
  it('should return 200 on health check', async () => {
    const app = createApp();
    const response = await request(app).get('/health');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: 'ok' });
  });

  it('should return 404 on unknown route', async () => {
    const app = createApp();
    const response = await request(app).get('/unknown');

    expect(response.status).toBe(404);
  });
});
```

- [ ] **Step 2: 添加测试依赖到package.json**

```json
{
  "devDependencies": {
    "@types/supertest": "^6.0.2",
    "supertest": "^6.3.4"
  }
}
```

- [ ] **Step 3: 运行测试确认失败**

```bash
cd backend
npm install
npm test
```

Expected: FAIL with "Cannot find module '../src/app.js'"

- [ ] **Step 4: 实现Express应用工厂函数**

```typescript
// backend/src/app.ts
import express, { Application, Request, Response } from 'express';

export function createApp(): Application {
  const app = express();

  // 中间件
  app.use(express.json());
  app.use(express.urlencoded({ extended: true }));

  // 健康检查路由
  app.get('/health', (req: Request, res: Response) => {
    res.json({ status: 'ok' });
  });

  // API路由（稍后添加）
  // app.use('/api/projects', projectsRouter);
  // app.use('/api/agents', agentsRouter);
  // app.use('/api/chapters', chaptersRouter);

  // 404处理
  app.use((req: Request, res: Response) => {
    res.status(404).json({ error: 'Not Found' });
  });

  return app;
}
```

- [ ] **Step 5: 运行测试确认通过**

```bash
cd backend
npm test
```

Expected: PASS all tests

- [ ] **Step 6: 创建服务器入口**

```typescript
// backend/src/index.ts
import 'dotenv/config';
import { createServer } from 'http';
import { createApp } from './app.js';
import { initializeDatabase } from './database/index.js';

const PORT = process.env.PORT || 3000;
const DATABASE_PATH = process.env.DATABASE_PATH || './data/novel-flow.db';

// 初始化数据库
const db = initializeDatabase(DATABASE_PATH);

// 创建Express应用
const app = createApp();
const server = createServer(app);

// 启动服务器
server.listen(PORT, () => {
  console.log(`🚀 Server running on port ${PORT}`);
  console.log(`📚 Database: ${DATABASE_PATH}`);
});

// 优雅关闭
process.on('SIGTERM', () => {
  console.log('SIGTERM received, closing server...');
  server.close(() => {
    db.close();
    console.log('Server closed');
  });
});

export { app, server, db };
```

- [ ] **Step 7: 提交Express服务器**

```bash
git add backend/src/app.ts backend/src/index.ts backend/tests/app.test.ts backend/package.json
git commit -m "feat: 创建Express服务器基础

- 实现createApp工厂函数
- 添加健康检查路由
- 添加单元测试
- 创建服务器入口"
```

---

### Task 5: 实现项目API路由

**Files:**
- Create: `backend/src/routes/projects.ts`
- Create: `backend/src/models/Project.ts`
- Create: `backend/tests/routes/projects.test.ts`

- [ ] **Step 1: 定义Project类型**

```typescript
// backend/src/models/Project.ts
export interface Project {
  id: number;
  name: string;
  genre: string;
  targetWordCountMin: number;
  targetWordCountMax: number;
  targetWordCountOptimal: number;
  actualWordCount: number;
  status: 'in_progress' | 'completed' | 'paused';
  createdAt: number;
  updatedAt: number;
  userInput: string;
}

export interface CreateProjectInput {
  name: string;
  genre: string;
  targetWordCount: number;
  userInput: string;
}
```

- [ ] **Step 2: 编写项目路由测试**

```typescript
// backend/tests/routes/projects.test.ts
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import Database from 'better-sqlite3';
import { initializeDatabase } from '../../src/database/index.js';
import fs from 'fs';

describe('Projects API', () => {
  let db: Database.Database;
  let app: ReturnType<typeof createApp>;

  beforeEach(() => {
    // 使用内存数据库
    db = initializeDatabase(':memory:');
    app = createApp(db);
  });

  afterEach(() => {
    db.close();
  });

  describe('POST /api/projects', () => {
    it('should create a new project', async () => {
      const response = await request(app)
        .post('/api/projects')
        .send({
          name: '测试小说',
          genre: '都市异能',
          targetWordCount: 1200000,
          userInput: '主角觉醒超能力'
        });

      expect(response.status).toBe(201);
      expect(response.body).toHaveProperty('id');
      expect(response.body.name).toBe('测试小说');
    });

    it('should return 400 for invalid input', async () => {
      const response = await request(app)
        .post('/api/projects')
        .send({
          name: '测试小说'
          // 缺少必要字段
        });

      expect(response.status).toBe(400);
    });
  });

  describe('GET /api/projects/:id', () => {
    it('should return a project', async () => {
      // 先创建项目
      const createResponse = await request(app)
        .post('/api/projects')
        .send({
          name: '测试小说',
          genre: '都市异能',
          targetWordCount: 1200000,
          userInput: '主角觉醒超能力'
        });

      const projectId = createResponse.body.id;

      // 查询项目
      const response = await request(app)
        .get(`/api/projects/${projectId}`);

      expect(response.status).toBe(200);
      expect(response.body.name).toBe('测试小说');
    });

    it('should return 404 for non-existent project', async () => {
      const response = await request(app)
        .get('/api/projects/9999');

      expect(response.status).toBe(404);
    });
  });
});
```

- [ ] **Step 3: 运行测试确认失败**

```bash
cd backend
npm test
```

Expected: FAIL with "app is not a function" (需要修改app.ts支持db参数)

- [ ] **Step 4: 更新app.ts支持db参数并添加路由**

```typescript
// backend/src/app.ts
import express, { Application, Request, Response } from 'express';
import Database from 'better-sqlite3';
import { createProjectsRouter } from './routes/projects.js';

export function createApp(db?: Database.Database): Application {
  const app = express();

  // 中间件
  app.use(express.json());
  app.use(express.urlencoded({ extended: true }));

  // 健康检查路由
  app.get('/health', (req: Request, res: Response) => {
    res.json({ status: 'ok' });
  });

  // API路由
  if (db) {
    app.use('/api/projects', createProjectsRouter(db));
  }

  // 404处理
  app.use((req: Request, res: Response) => {
    res.status(404).json({ error: 'Not Found' });
  });

  return app;
}
```

- [ ] **Step 5: 实现项目路由**

```typescript
// backend/src/routes/projects.ts
import { Router, Request, Response } from 'express';
import Database from 'better-sqlite3';
import { Project, CreateProjectInput } from '../models/Project.js';

export function createProjectsRouter(db: Database.Database): Router {
  const router = Router();

  // POST /api/projects - 创建项目
  router.post('/', (req: Request, res: Response) => {
    try {
      const input = req.body as CreateProjectInput;

      // 验证输入
      if (!input.name || !input.genre || !input.targetWordCount || !input.userInput) {
        return res.status(400).json({
          error: 'Missing required fields: name, genre, targetWordCount, userInput'
        });
      }

      // 计算字数区间
      const wordCountRange = calculateWordCountRange(input.targetWordCount);

      const now = Date.now();
      const stmt = db.prepare(`
        INSERT INTO novel_projects (
          name, genre, target_word_count_min, target_word_count_max,
          target_word_count_optimal, user_input, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `);

      const result = stmt.run(
        input.name,
        input.genre,
        wordCountRange.min,
        wordCountRange.max,
        input.targetWordCount,
        input.userInput,
        now,
        now
      );

      const project = db.prepare('SELECT * FROM novel_projects WHERE id = ?').get(result.lastInsertRowid) as Project;

      res.status(201).json(formatProject(project));
    } catch (error) {
      console.error('Error creating project:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  // GET /api/projects/:id - 获取项目
  router.get('/:id', (req: Request, res: Response) => {
    try {
      const id = parseInt(req.params.id);

      if (isNaN(id)) {
        return res.status(400).json({ error: 'Invalid project ID' });
      }

      const project = db.prepare('SELECT * FROM novel_projects WHERE id = ?').get(id) as Project | undefined;

      if (!project) {
        return res.status(404).json({ error: 'Project not found' });
      }

      res.json(formatProject(project));
    } catch (error) {
      console.error('Error fetching project:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  return router;
}

// 辅助函数：计算字数区间
function calculateWordCountRange(target: number): { min: number; max: number } {
  return {
    min: Math.floor(target * 0.85),
    max: Math.floor(target * 1.15)
  };
}

// 辅助函数：格式化项目输出
function formatProject(row: any): Project {
  return {
    id: row.id,
    name: row.name,
    genre: row.genre,
    targetWordCountMin: row.target_word_count_min,
    targetWordCountMax: row.target_word_count_max,
    targetWordCountOptimal: row.target_word_count_optimal,
    actualWordCount: row.actual_word_count,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    userInput: row.user_input
  };
}
```

- [ ] **Step 6: 运行测试确认通过**

```bash
cd backend
npm test
```

Expected: PASS all tests

- [ ] **Step 7: 提交项目API**

```bash
git add backend/src/routes/projects.ts backend/src/models/Project.ts backend/tests/routes/ backend/src/app.ts
git commit -m "feat: 实现项目API路由

- 添加Project类型定义
- 实现POST /api/projects创建项目
- 实现GET /api/projects/:id查询项目
- 添加输入验证
- 添加单元测试"
```

---

由于计划内容很长，我将继续在下一个文件中完成剩余的任务...

**计划文档已保存第一部分。让我继续完成剩余部分...**