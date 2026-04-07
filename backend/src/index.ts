import 'dotenv/config';
import { createServer } from 'http';
import { createApp } from './app.js';
import { initializeDatabase } from './database/index.js';
import { setupWebSocket } from './websocket/handler.js';
import { createNovelsRouter } from './routes/novels.js';
import { createChaptersRouter } from './routes/chapters.js';
import { createOutlinesRouter } from './routes/outlines.js';
import { createCharactersRouter } from './routes/characters.js';
import { createSettingsRouter } from './routes/settings.js';
import { createModelsRouter } from './routes/models.js';
import { createFilesystemRouter } from './routes/filesystem.js';
import { createProjectsRouter } from './routes/projects.js';
import { createAgentTestRouter } from './routes/agentTest.js';
import { createChatRouter } from './routes/chat.js';

const PORT = process.env.PORT || 3000;
const HOST = process.env.HOST || '0.0.0.0'; // 默认支持局域网访问
const DATABASE_PATH = process.env.DATABASE_PATH || './data/novel-flow.db';
const CORS_ORIGIN = process.env.CORS_ORIGIN || '*'; // 默认允许所有来源（开发环境）

// 初始化数据库
const db = initializeDatabase(DATABASE_PATH);

// 创建Express应用 (先创建基础app，后续会添加WebSocket相关路由)
const app = createApp(db);
const httpServer = createServer(app);

// 设置WebSocket服务器
const io = setupWebSocket(httpServer, CORS_ORIGIN);

// 创建并挂载novels路由 (需要WebSocket支持)
if (db && io) {
  const novelsRouter = createNovelsRouter(db, io);
  app.use('/api/novels', novelsRouter);

  // Projects路由也需要WebSocket启动工作流
  const projectsRouter = createProjectsRouter(db, io);
  app.use('/api/projects', projectsRouter);
}

// 挂载其他API路由
if (db) {
  const chaptersRouter = createChaptersRouter(db);
  const outlinesRouter = createOutlinesRouter(db);
  const charactersRouter = createCharactersRouter(db);
  const settingsRouter = createSettingsRouter(db);
  const modelsRouter = createModelsRouter(db);

  app.use('/api/chapters', chaptersRouter);
  app.use('/api/outlines', outlinesRouter);
  app.use('/api/characters', charactersRouter);
  app.use('/api/settings', settingsRouter);
  app.use('/api/models', modelsRouter);
}

// Filesystem router doesn't need database
app.use('/api/filesystem', createFilesystemRouter());

// Agent test router (for isolated agent testing)
if (db && io) {
  const agentTestRouter = createAgentTestRouter(db, io);
  app.use('/api/agent-test', agentTestRouter);

  // Chat router for agent dialogue
  const chatRouter = createChatRouter(db, io);
  app.use('/api/projects', chatRouter);
}

// 404处理 - 必须在所有路由之后
app.use((req: any, res: any) => {
  res.status(404).json({ error: 'Not Found' });
});

// 启动服务器
httpServer.listen(Number(PORT), HOST, () => {
  console.log(`🚀 Server running on http://${HOST}:${PORT}`);
  console.log(`📚 Database: ${DATABASE_PATH}`);
  console.log(`🔌 WebSocket enabled`);
  console.log(`🌐 Accessible from network: ${HOST === '0.0.0.0' ? 'Yes' : 'No (localhost only)'}`);
});

// 优雅关闭
process.on('SIGTERM', () => {
  console.log('SIGTERM received, closing server...');
  httpServer.close(() => {
    io.close(() => {
      db.close();
      console.log('Server closed');
    });
  });
});

export { app, httpServer, db, io };